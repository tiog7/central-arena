/**
 * Motor da piscina da Arena em pixel art isométrica (desenho original, feito em código).
 *
 * Como funciona:
 *  - A cena tem W x H pixels de verdade e é ampliada sem suavizar, em zoom inteiro.
 *  - Paredes, piso, móveis, água e luz são desenhados uma vez (ver cenario.ts); por quadro só muda o que se move.
 *  - Os personagens vêm de um atlas único (sprites.ts), gerado uma vez por pessoa.
 *  - Os nomes ficam numa segunda camada na resolução da tela, com balões que não se sobrepõem.
 *  - Roda a 30 quadros por segundo, para quando a aba está escondida ou fora da tela e respeita "reduzir movimento".
 *  - Nada é alocado por quadro: partículas, rótulos e a fila de desenho são reaproveitados.
 */
import { Atlas, aparenciaDe, direcao, type Aparencia, type Dir, type Pose } from "./sprites";
import { desenharCeu, desenharCeuLiso, montarCenario, montarLuz, periodoDe, type Cenario, type Periodo, type Prop } from "./cenario";
import { BORDA_FRENTE_Y, CORREDOR_FRENTE_Y, CORREDOR_X, FUNDO, H, LARG_RAIA, POOL, PORTA, RAIAS, W, iso } from "./geo";
import { ctx2d, hash, novaTela } from "./pixel";

export { W, H, POOL, iso };

// ---------- Dados que a cena recebe ----------

export interface PessoaCena { nome: string; chegada?: string; turma?: string }
export interface DadosCena {
  /** Alunos na água; "hidro" faz a turma imitar o professor, "nado" faz nadar nas raias. */
  naAgua: (PessoaCena & { modo: "nado" | "hidro" })[];
  /** Quem chegou antes da própria aula: senta nas cadeiras ou espera na borda. */
  esperando: PessoaCena[];
  professor: string | null;
  /** Hora local (São Paulo), 0 a 23, para o céu e a luz. */
  hora: number;
}

/** O que aparece no cartão quando se passa o mouse ou toca numa pessoa. */
export interface InfoPessoa { nome: string; chegada?: string; turma?: string; papel: Papel; x: number; y: number }

type Papel = "agua" | "espera" | "professor";
type Estado = "andar" | "sentado" | "parado" | "pulo" | "nado" | "hidro" | "exercicio" | "sair";

interface Ator {
  ehAtor: true;
  nome: string;
  chegada?: string;
  turma?: string;
  papel: Papel;
  modo: "nado" | "hidro";
  ap: Aparencia;
  linha: number;
  x: number; y: number;
  dir: Dir;
  estado: Estado;
  depois: Estado;
  /** Rota em pares (x, y) no piso, reaproveitada. */
  rota: number[];
  ri: number;
  t: number;
  fase: number;
  vel: number;
  estilo: "crawl" | "costas";
  alvoX: number; alvoY: number;
  sentido: 1 | -1;
  esteira: number;
  bolha: number;
  puloDe: number; puloAte: number;
  vivo: boolean;
  chave: number;
  sx: number; sy: number;
}

type Desenhavel = (Prop & { ehAtor?: false }) | Ator;

const enum TipoP { Gota, Anel, Bolha, Esteira }
interface Particula { vivo: boolean; tipo: TipoP; x: number; y: number; vx: number; vy: number; vida: number; max: number }
interface Rotulo { ax: number; ay: number; x: number; y: number; w: number; h: number; texto: string; sub: string; forte: boolean }

const MAX_PART = 220;
const MAX_ROT = 64;
const PASSO = 1 / 30;
const ANDAR = 2.3; // ladrilhos por segundo
const FONTE_NOME = "600 12px 'Inter Variable', system-ui, sans-serif";
const FONTE_NOME_P = "600 11px 'Inter Variable', system-ui, sans-serif";
const FONTE_SUB = "500 10px 'Inter Variable', system-ui, sans-serif";
const SP = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hour12: false });

const chaveDe = (n: string) => n.trim().toLowerCase();
const TITULOS = /^(dona|seu|sr\.?|sra\.?|dr\.?|dra\.?|prof\.?|profa\.?)$/i;
/** Nome curto para o balão: "Carla M.", "Dona Marta", "Seu João". */
export const nomeCurto = (n: string) => {
  const p = n.trim().split(/\s+/);
  if (p.length < 2) return p[0] ?? n;
  if (TITULOS.test(p[0])) return `${p[0]} ${p[1]}`;
  return `${p[0]} ${p[1][0].toUpperCase()}.`;
};
export const horaCurta = (quando?: string) => {
  if (!quando) return "";
  const d = new Date(quando);
  return Number.isNaN(d.getTime()) ? "" : SP.format(d);
};

/** Separa rótulos que se sobrepõem empurrando os mais altos para cima. Exportado para teste. */
export function separarRotulos<T extends { x: number; y: number; w: number; h: number }>(rs: T[], folga = 2, limiteTopo = -Infinity): T[] {
  rs.sort((a, b) => b.y - a.y);
  for (let i = 0; i < rs.length; i++) {
    const r = rs[i];
    for (let volta = 0; volta < 40; volta++) {
      let mexeu = false;
      for (let j = 0; j < i; j++) {
        const o = rs[j];
        if (r.x < o.x + o.w + folga && r.x + r.w + folga > o.x && r.y < o.y + o.h + folga && r.y + r.h + folga > o.y) {
          r.y = o.y - r.h - folga;
          mexeu = true;
        }
      }
      if (!mexeu) break;
    }
  }
  // Se algum saiu por cima da tela, refaz de cima para baixo: os de cima ficam no topo e os outros descem.
  if (rs.some((r) => r.y < limiteTopo)) {
    rs.sort((a, b) => a.y - b.y);
    for (let i = 0; i < rs.length; i++) {
      const r = rs[i];
      if (r.y < limiteTopo) r.y = limiteTopo;
      for (let volta = 0; volta < 40; volta++) {
        let mexeu = false;
        for (let j = 0; j < i; j++) {
          const o = rs[j];
          if (r.x < o.x + o.w + folga && r.x + r.w + folga > o.x && r.y < o.y + o.h + folga && r.y + r.h + folga > o.y) {
            r.y = o.y + o.h + folga;
            mexeu = true;
          }
        }
        if (!mexeu) break;
      }
    }
  }
  return rs;
}

/** Arte 3D da piscina (arte/piscina.py): fundo, quadros da água e colunas, em K vezes a resolução do canvas. */
/** Imagens de um período (dia ou noite), já no tamanho em que vão ser desenhadas. */
export interface ConjuntoArte { fundo: CanvasImageSource; agua: CanvasImageSource[]; frente?: CanvasImageSource; colunas: CanvasImageSource[] }
/** Arte 3D da piscina: o mesmo salão da maquete do mapa, de dia e de noite (a noite pode chegar depois). */
export interface Arte3D { k: number; aguaBox: { x: number; y: number; w: number; h: number }; colunas: Prop[]; dia?: ConjuntoArte; noite?: ConjuntoArte }

export class Cena {
  private ctx: CanvasRenderingContext2D;
  private rot: CanvasRenderingContext2D | null;
  private rotTela: HTMLCanvasElement | null;
  private atlas = new Atlas();
  private cen: Cenario;
  private arte: Arte3D | null = null;
  private k = 1;
  private ceus = new Map<Periodo, HTMLCanvasElement>();
  private luzes = new Map<Periodo, ReturnType<typeof montarLuz>>();
  private periodo: Periodo = "tarde";
  private atores = new Map<string, Ator>();
  private lista: Ator[] = [];
  private fila: Desenhavel[] = [];
  private parts: Particula[] = [];
  private rotulos: Rotulo[] = [];
  private rotVisiveis: Rotulo[] = [];
  private t = 0;
  private acum = 0;
  private ultimo = 0;
  private raf = 0;
  private rodando = false;
  private porta = 0;
  private relogioTxt = "";
  private relogioH = 0;
  private relogioM = 0;
  private relogioSeg = -1;
  private primeira = true;
  private tempos = new Float32Array(60);
  private ti = 0;
  /** Movimento reduzido: anima a 2 quadros por segundo, sem respingos. */
  reduzir = false;
  /** Câmera: escala em pixels de tela por pixel da cena, e deslocamento em pixels de tela. */
  camera = { escala: 1, x: 0, y: 0 };
  debug = false;
  /** Só para prints e testes: fixa a hora do céu e da luz. */
  horaFixa: number | null = null;
  /** Nomes de quem está na água: só com zoom (sem zoom eles aparecem ao passar o mouse ou tocar). */
  nomesNaAgua = false;

  constructor(tela: HTMLCanvasElement, rotulos: HTMLCanvasElement | null, cenario?: Cenario, arte?: Arte3D) {
    this.arte = arte ?? null;
    // com a arte 3D, a resolução segue a tela (no celular fica 2x, não 4x) e as imagens já vão no tamanho certo:
    // cada quadro só copia pixels, sem redimensionar (é o que deixa a página leve).
    this.k = arte?.k ?? 1;
    tela.width = W * this.k;
    tela.height = H * this.k;
    // tudo na memória comum (sem placa de vídeo): no celular, ligar a aceleração na primeira pintura travava a página por ~0,4 s
    this.ctx = ctx2d(tela);
    this.rotTela = rotulos;
    this.rot = rotulos ? ctx2d(rotulos) : null;
    this.cen = cenario ?? montarCenario();
    for (let i = 0; i < MAX_PART; i++) this.parts.push({ vivo: false, tipo: TipoP.Gota, x: 0, y: 0, vx: 0, vy: 0, vida: 0, max: 1 });
    for (let i = 0; i < MAX_ROT; i++) this.rotulos.push({ ax: 0, ay: 0, x: 0, y: 0, w: 0, h: 0, texto: "", sub: "", forte: false });
    for (const p of this.arte ? this.arte.colunas : this.cen.props) this.fila.push(p as Desenhavel);
    const mq = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    this.reduzir = !!mq?.matches;
    this.periodo = periodoDe(Number(SP.format(new Date()).slice(0, 2)));
  }

  // ---------- Ciclo ----------

  /** Trabalhos pesados do primeiro quadro (fundo com luz e camada de luz), para rodar um de cada vez antes de animar. */
  aquecimento(): (() => void)[] {
    return [() => void this.ceu(), () => void this.luz()];
  }

  private custo = 0;

  iniciar() {
    if (this.rodando || typeof requestAnimationFrame === "undefined") return;
    this.rodando = true;
    this.ultimo = performance.now();
    const passo = (agora: number) => {
      if (!this.rodando) return;
      this.acum += Math.min(0.25, (agora - this.ultimo) / 1000);
      this.ultimo = agora;
      // Em aparelho lento o quadro demora mais: a cena espera mais entre um quadro e outro
      // (no máximo 1/4 do tempo desenhando), para a página continuar leve ao toque.
      if (this.acum >= Math.max(this.reduzir ? 0.5 : PASSO - 0.002, this.custo * 4 / 1000)) {
        const t0 = performance.now();
        this.quadro(this.acum);
        this.acum = 0;
        const gasto = performance.now() - t0;
        this.custo = this.custo * 0.7 + gasto * 0.3;
        this.tempos[this.ti++ % this.tempos.length] = gasto;
      }
      this.raf = requestAnimationFrame(passo);
    };
    this.raf = requestAnimationFrame(passo);
  }

  parar() {
    this.rodando = false;
    if (typeof cancelAnimationFrame !== "undefined") cancelAnimationFrame(this.raf);
  }

  /** Tempo médio de um quadro, em ms (aparece com ?debug=1). */
  tempoMedio() {
    const n = Math.min(this.ti, this.tempos.length);
    if (!n) return 0;
    let s = 0;
    for (let i = 0; i < n; i++) s += this.tempos[i];
    return s / n;
  }

  private ceu() {
    let c = this.ceus.get(this.periodo);
    if (!c) {
      c = this.arte ? this.fundoComLuz() : desenharCeu(this.periodo);
      // sem a noite ainda baixada, não guarda: quando ela chegar, o fundo certo aparece
      if (!this.arte || this.periodo !== "noite" || this.arte.noite) this.ceus.set(this.periodo, c);
    }
    return c;
  }
  /** Céu liso + fundo 3D + luz do período (multiplica e soma), na resolução da tela, feito uma vez por período. */
  /** As imagens do período: à noite as da noite, de dia as do dia (a que tiver chegado, se faltar uma). */
  private conjunto(): ConjuntoArte {
    const a = this.arte!;
    const c = (this.periodo === "noite" ? a.noite ?? a.dia : a.dia ?? a.noite)!;
    for (let i = 0; i < a.colunas.length; i++) if (c.colunas[i]) a.colunas[i].img = c.colunas[i];
    return c;
  }
  /** Céu liso + fundo 3D do período (dia ou noite, como a maquete do mapa), feito uma vez. */
  private fundoComLuz() {
    const k = this.k, conj = this.conjunto();
    const c = novaTela(W * k, H * k);
    const x = ctx2d(c);
    x.imageSmoothingEnabled = true;
    x.drawImage(desenharCeuLiso(this.periodo), 0, 0, W * k, H * k);
    x.drawImage(conj.fundo, 0, 0);
    return c;
  }
  private luz() {
    let l = this.luzes.get(this.periodo);
    if (!l) { l = montarLuz(this.periodo); this.luzes.set(this.periodo, l); }
    return l;
  }

  // ---------- Dados ----------

  atualizar(d: DadosCena) {
    this.periodo = periodoDe(this.horaFixa ?? d.hora);
    const agora = Date.now();
    const recente = (c?: string) => !!c && agora - new Date(c).getTime() < 3 * 60_000;
    const hidro = d.naAgua.some((p) => p.modo === "hidro");
    const vistos = new Set<string>();
    const mudados: [Ator, boolean, boolean][] = [];

    const entrar = (p: PessoaCena, papel: Papel, modo: "nado" | "hidro") => {
      const chave = chaveDe(p.nome);
      if (!chave || vistos.has(chave)) return;
      vistos.add(chave);
      let a = this.atores.get(chave);
      const novo = !a;
      if (!a) {
        const ap = aparenciaDe(p.nome, papel === "professor");
        const h = hash(chave);
        a = {
          ehAtor: true, nome: p.nome, papel, modo, ap, linha: this.atlas.reservar(ap),
          x: PORTA.x, y: PORTA.y, dir: "SE", estado: "parado", depois: "parado", rota: [], ri: 0, t: 0,
          fase: (h % 1000) / 1000, vel: 0.85 + ((h >>> 10) % 40) / 100, estilo: (h >>> 3) % 3 === 0 ? "costas" : "crawl",
          alvoX: 0, alvoY: 0, sentido: 1, esteira: 0, bolha: 0, puloDe: 0, puloAte: 0, vivo: true, chave: 0, sx: 0, sy: 0,
        };
        this.atores.set(chave, a);
        this.lista.push(a);
        this.fila.push(a);
      }
      if (p.chegada) a.chegada = p.chegada;
      if (p.turma) a.turma = p.turma;
      const mudou = !novo && (a.papel !== papel || a.modo !== modo || a.estado === "sair");
      a.papel = papel;
      a.modo = modo;
      // Na primeira leitura todo mundo já está no lugar; depois, quem chega entra pela porta.
      if (novo) mudados.push([a, this.primeira ? recente(p.chegada) : true, false]);
      else if (mudou) mudados.push([a, false, true]);
    };

    if (d.professor) entrar({ nome: d.professor, turma: d.naAgua.find((p) => p.turma)?.turma }, "professor", hidro ? "hidro" : "nado");
    for (const p of d.naAgua) entrar(p, "agua", p.modo);
    for (const p of d.esperando) entrar(p, "espera", "nado");

    for (const a of this.lista) if (!vistos.has(chaveDe(a.nome)) && a.estado !== "sair") this.mandarEmbora(a);
    this.distribuir();
    for (const [a, andando, mudou] of mudados) this.planejar(a, andando, mudou);
    if (d.naAgua.length || d.esperando.length || d.professor) this.primeira = false;
  }

  /** Lugar de cada um: cadeiras para quem espera, raias ou grade para quem está na água. */
  private distribuir() {
    const ativos = this.lista.filter((a) => a.estado !== "sair");
    const assentos = this.cen.assentos;
    const esperando = ativos.filter((a) => a.papel === "espera");
    esperando.forEach((a, i) => {
      const [x, y, depois]: [number, number, Estado] = i < assentos.length
        ? [assentos[i].x, assentos[i].y, "sentado"]
        : [4.2 - ((i - assentos.length) % 3) * 1.1, 11.2 - Math.floor((i - assentos.length) / 3) * 1.4, "parado"];
      const mudou = Math.abs(a.alvoX - x) > 0.01 || Math.abs(a.alvoY - y) > 0.01;
      a.alvoX = x; a.alvoY = y; a.depois = depois;
      if (mudou && (a.estado === "sentado" || a.estado === "parado")) this.rotaAte(a, x, y, depois);
    });
    const hidro = ativos.filter((a) => a.papel === "agua" && a.modo === "hidro");
    const cols = Math.max(3, Math.min(5, Math.ceil(Math.sqrt(hidro.length * 1.4))));
    hidro.forEach((a, i) => {
      const c = i % cols, r = Math.floor(i / cols);
      a.alvoX = 13.4 + r * 1.6 + (c % 2) * 0.4;
      a.alvoY = POOL.y0 + 1.0 + c * ((POOL.y1 - POOL.y0 - 2) / Math.max(1, cols - 1));
      if (a.estado === "hidro" && Math.hypot(a.alvoX - a.x, a.alvoY - a.y) > 0.05) { a.estado = "nado"; a.depois = "hidro"; }
    });
    const nado = ativos.filter((a) => a.papel === "agua" && a.modo === "nado");
    nado.forEach((a, i) => {
      const raia = i % RAIAS, volta = Math.floor(i / RAIAS);
      a.alvoY = POOL.y0 + (raia + 0.5) * LARG_RAIA + (volta % 2 ? 0.22 : -0.12);
      if (a.estado !== "nado") a.sentido = (raia + volta) % 2 ? 1 : -1;
    });
  }

  /** Rota a pé de onde a pessoa está até (x, y), pelos corredores. */
  private rotaAte(a: Ator, x: number, y: number, depois: Estado) {
    const r = a.rota;
    r.length = 0;
    a.ri = 0;
    const fundoDe = (yy: number) => yy < 3;
    if (fundoDe(a.y) && fundoDe(y)) r.push(a.x, 2.35, x, 2.35);
    else if (fundoDe(y)) r.push(a.x, CORREDOR_FRENTE_Y, CORREDOR_X, CORREDOR_FRENTE_Y, CORREDOR_X, 2.35, x, 2.35);
    else if (fundoDe(a.y)) r.push(a.x, 2.35, CORREDOR_X, 2.35, CORREDOR_X, CORREDOR_FRENTE_Y, x, CORREDOR_FRENTE_Y);
    else r.push(a.x, CORREDOR_FRENTE_Y, x, CORREDOR_FRENTE_Y);
    r.push(x, y);
    a.estado = "andar";
    a.depois = depois;
  }

  private planejar(a: Ator, andando: boolean, mudou: boolean) {
    const naAgua = a.estado === "nado" || a.estado === "hidro" || a.estado === "pulo";
    if (andando && !mudou) { a.x = PORTA.x; a.y = PORTA.y; a.rota.length = 0; }

    if (a.papel === "espera") {
      if (!andando && !mudou) { a.x = a.alvoX; a.y = a.alvoY; a.estado = a.depois; a.dir = "SW"; return; }
      if (naAgua) this.subirDaAgua(a);
      this.rotaAte(a, a.alvoX, a.alvoY, a.depois);
      return;
    }

    if (a.papel === "professor") {
      const ph = a.modo === "hidro";
      const px = ph ? 16.6 : 12.5, py = ph ? 3.0 : 11.95;
      const fim: Estado = ph ? "exercicio" : "parado";
      if (!andando && !mudou) { a.x = px; a.y = py; a.estado = fim; a.dir = ph ? "SW" : "NE"; return; }
      this.rotaAte(a, px, py, fim);
      return;
    }

    // aluno
    if (!andando && !mudou) {
      a.x = a.modo === "hidro" ? a.alvoX : POOL.x0 + 1 + ((hash(a.nome) >>> 4) % 140) / 10;
      a.y = a.alvoY;
      a.estado = a.modo === "hidro" ? "hidro" : "nado";
      a.depois = a.estado;
      a.dir = a.modo === "hidro" ? "NE" : a.sentido > 0 ? "SE" : "NW";
      return;
    }
    if (naAgua) { a.estado = "nado"; a.depois = a.modo === "hidro" ? "hidro" : "nado"; return; }
    const entradaX = a.modo === "hidro" ? Math.min(POOL.x1 - 1, a.alvoX) : POOL.x0 + 1.4 + (hash(a.nome) % 9) * 1.4;
    this.rotaAte(a, entradaX, BORDA_FRENTE_Y, "pulo");
  }

  private subirDaAgua(a: Ator) {
    this.respingo(a.x, POOL.y1 - 0.4, 6);
    a.x = Math.max(POOL.x0 + 0.5, Math.min(POOL.x1 - 0.5, a.x));
    a.y = BORDA_FRENTE_Y;
    a.estado = "parado";
  }

  private mandarEmbora(a: Ator) {
    if (a.estado === "nado" || a.estado === "hidro" || a.estado === "pulo") this.subirDaAgua(a);
    this.rotaAte(a, CORREDOR_X, PORTA.y, "parado");
    a.rota.push(PORTA.x, PORTA.y);
    a.estado = "sair";
  }

  // ---------- Simulação ----------

  /** Avança a simulação dt segundos e desenha um quadro. */
  quadro(dt = PASSO) {
    this.t += dt;
    for (let i = this.lista.length - 1; i >= 0; i--) {
      const a = this.lista[i];
      this.mover(a, dt);
      if (!a.vivo) this.remover(i);
    }
    this.moverParticulas(dt);
    let perto = false;
    for (const a of this.lista) if (a.x < 2.2 && Math.abs(a.y - PORTA.y) < 1.6) { perto = true; break; }
    this.porta = Math.max(0, Math.min(1, this.porta + (perto ? 1 : -1) * dt * 4));
    this.desenhar();
  }

  private remover(i: number) {
    const a = this.lista[i];
    this.atlas.liberar(a.ap);
    this.atores.delete(chaveDe(a.nome));
    this.lista.splice(i, 1);
    const j = this.fila.indexOf(a);
    if (j >= 0) this.fila.splice(j, 1);
  }

  private andarRota(a: Ator, dt: number): boolean {
    let resta = ANDAR * dt;
    while (resta > 0 && a.ri < a.rota.length) {
      const dx = a.rota[a.ri] - a.x, dy = a.rota[a.ri + 1] - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 1e-3) { a.ri += 2; continue; }
      a.dir = direcao(dx, dy, a.dir);
      const p = Math.min(dist, resta);
      a.x += (dx / dist) * p;
      a.y += (dy / dist) * p;
      resta -= p;
      if (p >= dist) a.ri += 2;
    }
    return a.ri >= a.rota.length;
  }

  private mover(a: Ator, dt: number) {
    a.t += dt;
    switch (a.estado) {
      case "andar":
        if (this.andarRota(a, dt)) {
          a.t = 0;
          if (a.depois === "pulo") { a.estado = "pulo"; a.puloDe = a.y; a.puloAte = POOL.y1 - 0.8; a.dir = "NE"; }
          else {
            a.estado = a.depois;
            a.dir = a.depois === "sentado" ? "SW" : a.depois === "exercicio" ? "SW" : "NE";
          }
        }
        break;
      case "sair":
        if (this.andarRota(a, dt)) a.vivo = false;
        break;
      case "pulo": {
        const k = Math.min(1, a.t / 0.6);
        a.y = a.puloDe + (a.puloAte - a.puloDe) * k;
        if (k >= 1) {
          this.respingo(a.x, a.y, 10);
          a.estado = "nado";
          a.depois = a.modo === "hidro" ? "hidro" : "nado";
          a.sentido = a.x > (POOL.x0 + POOL.x1) / 2 ? -1 : 1;
          a.t = 0;
        }
        break;
      }
      case "nado":
        if (a.depois === "hidro") {
          const dx = a.alvoX - a.x, dy = a.alvoY - a.y, d = Math.hypot(dx, dy);
          if (d < 0.05) { a.x = a.alvoX; a.y = a.alvoY; a.estado = "hidro"; a.dir = "NE"; break; }
          const p = Math.min(d, 1.2 * dt);
          a.x += (dx / d) * p; a.y += (dy / d) * p;
          a.dir = direcao(dx, dy, a.dir);
        } else {
          const dy = a.alvoY - a.y;
          a.y += Math.sign(dy) * Math.min(Math.abs(dy), 0.6 * dt);
          a.x += a.sentido * a.vel * (a.estilo === "costas" ? 0.75 : 1) * dt;
          if (a.x > POOL.x1 - 0.8) { a.x = POOL.x1 - 0.8; a.sentido = -1; }
          if (a.x < POOL.x0 + 0.8) { a.x = POOL.x0 + 0.8; a.sentido = 1; }
          a.dir = a.sentido > 0 ? "SE" : "NW";
        }
        a.esteira -= dt;
        if (a.esteira <= 0) {
          a.esteira = 0.12;
          const atras = a.depois === "hidro" ? 0 : a.sentido * 0.5;
          this.emitir(TipoP.Esteira, a.x - atras, a.y, 0, 0, 0.9);
        }
        break;
      case "hidro":
        a.bolha -= dt;
        if (a.bolha <= 0) { a.bolha = 0.7 + a.fase; this.emitir(TipoP.Bolha, a.x + (a.fase - 0.5) * 0.4, a.y + 0.1, 0, -4, 1.1); }
        break;
      default:
        break;
    }
  }

  // ---------- Partículas ----------

  private emitir(tipo: TipoP, x: number, y: number, vx: number, vy: number, vida: number) {
    if (this.reduzir) return;
    for (const p of this.parts) {
      if (p.vivo) continue;
      p.vivo = true; p.tipo = tipo; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.vida = vida; p.max = vida;
      return;
    }
  }

  private respingo(x: number, y: number, n: number) {
    this.emitir(TipoP.Anel, x, y, 0, 0, 1.1);
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + this.t;
      this.emitir(TipoP.Gota, x, y, Math.cos(ang) * 12, -26 - (i % 3) * 8, 0.75);
    }
  }

  private moverParticulas(dt: number) {
    for (const p of this.parts) {
      if (!p.vivo) continue;
      p.vida -= dt;
      if (p.vida <= 0) p.vivo = false;
    }
  }

  // ---------- Desenho ----------

  private poseDe(a: Ator): Pose {
    switch (a.estado) {
      case "andar": case "sair": return "andar";
      case "sentado": return "sentado";
      case "pulo": return "pulo";
      case "nado": return a.depois === "hidro" ? "crawl" : a.estilo;
      case "hidro": return "hidro";
      case "exercicio": return "exercicio";
      default: return a.papel === "espera" && Math.sin(this.t * 0.7 + a.fase * 9) > 0.93 ? "acenar" : "parado";
    }
  }

  private quadroDe(a: Ator, pose: Pose, t: number) {
    switch (pose) {
      case "andar": return Math.floor(t * 8 + a.fase * 4);
      case "crawl": case "costas": return Math.floor(t * 6 * a.vel + a.fase * 4);
      // a turma repete o movimento do professor com um pequeno atraso
      case "hidro": return Math.floor((t - 0.25 - a.fase * 0.12) * 2.5);
      case "exercicio": return Math.floor(t * 2.5);
      case "pulo": return Math.min(2, Math.floor(a.t / 0.2));
      case "acenar": return Math.floor(t * 4);
      default: return Math.floor(t * 1.5 + a.fase * 2);
    }
  }

  private desenhar() {
    const c = this.ctx;
    const cen = this.cen;
    const t = this.t;
    const k = this.k, arte = this.arte;
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
    if (!arte) { c.setTransform(k, 0, 0, k, 0, 0); c.drawImage(this.ceu(), 0, 0); }
    if (arte) {
      // arte 3D: céu, fundo e a luz do período já juntos numa imagem; a água troca devagar entre os quadros
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(this.ceu(), 0, 0);
      const agua = this.conjunto().agua;
      const n = agua.length, f = this.reduzir ? 0 : t * 0.6, i = Math.floor(f) % n, a = f - Math.floor(f);
      const ab = arte.aguaBox;
      c.drawImage(agua[i], Math.round(ab.x * k), Math.round(ab.y * k));
      if (a > 0) { c.globalAlpha = a; c.drawImage(agua[(i + 1) % n], Math.round(ab.x * k), Math.round(ab.y * k)); c.globalAlpha = 1; }
      c.setTransform(k, 0, 0, k, 0, 0);
      c.imageSmoothingEnabled = false;
      this.desenharPorta(c);
      this.desenharRelogio(c);
    } else {
    const b = cen.aguaBox;
    c.drawImage(cen.aguaBase, b.x, b.y);
    c.drawImage(cen.causticas[Math.floor(t * 8) % cen.causticas.length], b.x, b.y);
    c.globalAlpha = 0.65 + Math.sin(t * 1.3) * 0.25;
    c.drawImage(cen.reflexo, b.x + (Math.sin(t * 0.8) > 0 ? 1 : 0), b.y);
    c.globalAlpha = 1;

    c.drawImage(cen.fundo, 0, 0);
    this.desenharPorta(c);
    this.desenharRelogio(c);
    this.desenharCordas(c, t);
    }

    for (const a of this.lista) {
      a.chave = a.x + a.y + (a.estado === "sentado" ? 0.05 : 0);
      const p = iso(a.x, a.y);
      a.sx = p.x;
      a.sy = p.y;
    }
    this.fila.sort(ordem);
    for (const d of this.fila) {
      if (d.ehAtor) this.desenharAtor(c, d, t);
      else if (d.w && d.h) { c.imageSmoothingEnabled = true; c.drawImage(d.img, d.dx, d.dy, d.w, d.h); c.imageSmoothingEnabled = false; }
      else c.drawImage(d.img, d.dx, d.dy);
    }

    this.desenharParticulas(c);
    if (!arte) c.drawImage(cen.frente, 0, 0);
    else { const fr = this.conjunto().frente; if (fr) { c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(fr, 0, 0); c.setTransform(k, 0, 0, k, 0, 0); } }

    const luz = this.luz();
    if (!arte && luz.multiplicar) { c.globalCompositeOperation = "multiply"; c.drawImage(luz.multiplicar, 0, 0); }
    if (!arte && luz.somar) { c.globalCompositeOperation = "lighter"; c.drawImage(luz.somar, 0, 0); }
    c.globalCompositeOperation = "source-over";
    c.imageSmoothingEnabled = false;
    this.desenharRotulos();
  }

  private desenharAtor(c: CanvasRenderingContext2D, a: Ator, t: number) {
    const pose = this.poseDe(a);
    const x = a.sx;
    let y = a.sy;
    if (pose === "crawl" || pose === "costas" || pose === "hidro") {
      y += FUNDO + Math.round(Math.sin(t * 2.2 + a.fase * 6) * 0.6);
    } else {
      c.fillStyle = "rgba(20,30,50,0.28)"; // sombra no chão
      c.fillRect(Math.round(x) - 4, Math.round(y) - 1, 8, 2);
    }
    if (pose === "pulo") {
      const k = Math.min(1, a.t / 0.6);
      y += -Math.sin(k * Math.PI) * 9 + k * FUNDO;
    }
    if (pose === "sentado") y -= 3;
    this.atlas.desenhar(c, a.linha, pose, a.dir, this.quadroDe(a, pose, t), x, y);
    if (a.papel === "professor") {
      // apito no pescoço, com brilho
      c.fillStyle = Math.sin(t * 3) > 0.7 ? "#fff3c4" : "#f3b546";
      c.fillRect(Math.round(x) - 1, Math.round(y) - 14, 2, 1);
    }
  }

  private desenharCordas(c: CanvasRenderingContext2D, t: number) {
    const pts = this.cen.cordas;
    const por = this.cen.cordasPorRaia;
    for (let i = 0, k = 0; i < pts.length; i += 2, k++) {
      const j = k % por;
      const dy = Math.round(Math.sin(t * 2 + j * 0.55 + Math.floor(k / por)) * 0.7);
      c.fillStyle = j < 3 || j > por - 4 ? "#e8573c" : j % 2 ? "#f4f7fb" : "#2f6fae";
      c.fillRect(pts[i] - 1, pts[i + 1] + dy, 2, 1);
      c.fillStyle = "rgba(10,40,80,0.25)";
      c.fillRect(pts[i] - 1, pts[i + 1] + dy + 1, 2, 1);
    }
  }

  private desenharPorta(c: CanvasRenderingContext2D) {
    const p = this.cen.porta;
    const larg = Math.max(1, Math.round(12 * (1 - this.porta * 0.85)));
    const k = this.k;
    c.setTransform(k, -0.5 * k, 0, k, Math.round(p.x) * k, Math.round(p.y - 31) * k);
    if (this.porta > 0) { c.fillStyle = "#f2d9a6"; c.fillRect(1, 4, 12, 27); } // luz da recepção
    c.fillStyle = "#c9d3de"; c.fillRect(1, 1, larg, 30);
    c.fillStyle = "#e6ecf2"; c.fillRect(1, 1, larg, 1);
    c.fillStyle = "#8fa0b2"; c.fillRect(larg, 1, 1, 30);
    if (larg > 6) { c.fillStyle = "#4a8fd0"; c.fillRect(larg - 3, 16, 2, 1); c.fillStyle = "#9fd2f5"; c.fillRect(3, 4, larg - 5, 8); }
    c.setTransform(k, 0, 0, k, 0, 0);
  }

  private desenharRelogio(c: CanvasRenderingContext2D) {
    const seg = Math.floor(Date.now() / 1000);
    if (seg !== this.relogioSeg) {
      this.relogioSeg = seg;
      const s = SP.format(new Date());
      if (s !== this.relogioTxt) {
        this.relogioTxt = s;
        this.relogioH = Number(s.slice(0, 2)) % 12;
        this.relogioM = Number(s.slice(3, 5));
      }
    }
    const { x, y } = this.cen.relogio;
    this.ponteiro(c, x, y, ((this.relogioH + this.relogioM / 60) / 12) * Math.PI * 2, 2, "#16233a");
    this.ponteiro(c, x, y, (this.relogioM / 60) * Math.PI * 2, 3, "#2f6fae");
  }

  private ponteiro(c: CanvasRenderingContext2D, x: number, y: number, ang: number, comp: number, cor: string) {
    c.fillStyle = cor;
    const sx = Math.sin(ang), cy = Math.cos(ang);
    // o relógio está na parede B, inclinada: o eixo horizontal desce meio pixel por pixel
    for (let i = 1; i <= comp; i++) c.fillRect(Math.round(x + sx * i), Math.round(y - cy * i - sx * i * 0.5), 1, 1);
  }

  private desenharParticulas(c: CanvasRenderingContext2D) {
    for (const p of this.parts) {
      if (!p.vivo) continue;
      const q = iso(p.x, p.y);
      const k = p.vida / p.max;
      const idade = p.max - p.vida;
      const sx = Math.round(q.x), sy = Math.round(q.y + FUNDO);
      c.fillStyle = "#e6f7ff";
      switch (p.tipo) {
        case TipoP.Gota:
          c.fillRect(Math.round(sx + p.vx * idade), Math.round(sy + p.vy * idade + 45 * idade * idade), 1, 1);
          break;
        case TipoP.Anel: {
          const r = 2 + (1 - k) * 9;
          c.globalAlpha = k * 0.8;
          c.fillRect(Math.round(sx - r), sy, 1, 1);
          c.fillRect(Math.round(sx + r), sy, 1, 1);
          c.fillRect(Math.round(sx - r * 0.7), Math.round(sy - r * 0.35), Math.round(r * 1.4), 1);
          c.fillRect(Math.round(sx - r * 0.7), Math.round(sy + r * 0.35), Math.round(r * 1.4), 1);
          break;
        }
        case TipoP.Bolha:
          c.globalAlpha = k;
          c.fillRect(sx + (Math.sin(idade * 6) > 0 ? 1 : 0), Math.round(sy - 1 + p.vy * idade), 1, 1);
          break;
        case TipoP.Esteira:
          c.globalAlpha = k * 0.6;
          c.fillRect(sx - 1, sy, 3, 1);
          break;
      }
      c.globalAlpha = 1;
    }
  }

  // ---------- Rótulos (camada na resolução da tela) ----------

  private desenharRotulos() {
    const r = this.rot, tela = this.rotTela;
    if (!r || !tela) return;
    const dpr = tela.width / Math.max(1, tela.clientWidth || tela.width);
    const { escala, x: cx, y: cy } = this.camera;
    r.setTransform(1, 0, 0, 1, 0, 0);
    r.clearRect(0, 0, tela.width, tela.height);
    r.setTransform(dpr, 0, 0, dpr, 0, 0);

    const nomesNaAgua = this.nomesNaAgua;
    const vis = this.rotVisiveis;
    vis.length = 0;
    for (const a of this.lista) {
      if (a.estado === "sair" || vis.length >= MAX_ROT) continue;
      if (a.papel === "agua" && !nomesNaAgua) continue;
      const rt = this.rotulos[vis.length];
      rt.forte = a.papel === "espera";
      rt.texto = a.papel === "professor" ? `${nomeCurto(a.nome).split(" ")[0]} · professor` : nomeCurto(a.nome);
      rt.sub = rt.forte && a.chegada ? `chegou ${horaCurta(a.chegada)}` : "";
      r.font = rt.forte ? FONTE_NOME : FONTE_NOME_P;
      let w = r.measureText(rt.texto).width;
      if (rt.sub) { r.font = FONTE_SUB; w = Math.max(w, r.measureText(rt.sub).width); }
      rt.w = Math.ceil(w) + 14;
      rt.h = rt.sub ? 31 : 19;
      const alto = a.estado === "sentado" ? 27 : a.estado === "nado" || a.estado === "hidro" ? 6 : 27;
      rt.ax = a.sx * escala - cx;
      rt.ay = (a.sy - alto) * escala - cy;
      rt.x = Math.round(rt.ax - rt.w / 2);
      rt.y = Math.round(rt.ay - rt.h - 6);
      vis.push(rt);
    }
    separarRotulos(vis, 3, this.debug ? 30 : 4);

    for (const rt of vis) {
      const fundo = rt.forte ? "#2f6fae" : "rgba(14,28,48,0.8)";
      r.strokeStyle = fundo;
      r.lineWidth = 1.5;
      r.beginPath();
      r.moveTo(rt.ax, rt.ay);
      r.lineTo(Math.max(rt.x + 8, Math.min(rt.x + rt.w - 8, rt.ax)), rt.y + rt.h);
      r.stroke();
      r.fillStyle = fundo;
      caixa(r, rt.x, rt.y, rt.w, rt.h, 9);
      r.fill();
      r.textBaseline = "top";
      r.fillStyle = "#ffffff";
      r.font = rt.forte ? FONTE_NOME : FONTE_NOME_P;
      r.fillText(rt.texto, rt.x + 7, rt.y + 3.5);
      if (rt.sub) {
        r.fillStyle = "#d6ecfc";
        r.font = FONTE_SUB;
        r.fillText(rt.sub, rt.x + 7, rt.y + 17.5);
      }
    }

    if (this.debug) {
      r.fillStyle = "rgba(0,0,0,0.72)";
      r.fillRect(6, 6, 210, 20);
      r.fillStyle = "#9fffa8";
      r.font = "12px ui-monospace, monospace";
      r.textBaseline = "top";
      r.fillText(`quadro ${this.tempoMedio().toFixed(2)} ms · ${this.lista.length} pessoas`, 10, 10);
    }
  }

  /** Rótulos desenhados no último quadro (para teste). */
  rotulosAtuais() {
    return this.rotVisiveis.map((r) => ({ x: r.x, y: r.y, w: r.w, h: r.h, texto: r.texto }));
  }

  /** Pessoa sob um ponto da cena (em pixels da cena), para o cartão de detalhes. */
  pegar(px: number, py: number): InfoPessoa | null {
    let melhor: Ator | null = null;
    for (const a of this.lista) {
      if (a.estado === "sair") continue;
      const agua = a.estado === "nado" || a.estado === "hidro";
      const topo = a.sy - (agua ? 12 : 26);
      const base = a.sy + (agua ? FUNDO + 4 : 2);
      if (px >= a.sx - 8 && px <= a.sx + 8 && py >= topo && py <= base && (!melhor || a.chave > melhor.chave)) melhor = a;
    }
    if (!melhor) return null;
    return { nome: melhor.nome, chegada: melhor.chegada, turma: melhor.turma, papel: melhor.papel, x: melhor.sx, y: melhor.sy - 26 };
  }

  /** Quem está na cena agora (para teste). */
  pessoas() {
    return this.lista.map((a) => ({ nome: a.nome, papel: a.papel, estado: a.estado, x: a.x, y: a.y }));
  }
}

function ordem(a: Desenhavel, b: Desenhavel) {
  return a.chave - b.chave;
}

function caixa(r: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, raio: number) {
  r.beginPath();
  r.moveTo(x + raio, y);
  r.arcTo(x + w, y, x + w, y + h, raio);
  r.arcTo(x + w, y + h, x, y + h, raio);
  r.arcTo(x, y + h, x, y, raio);
  r.arcTo(x, y, x + w, y, raio);
  r.closePath();
}

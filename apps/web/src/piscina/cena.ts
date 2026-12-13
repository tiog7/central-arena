/**
 * Piscina da Arena em pixel art isométrica (desenho original, feito à mão em código).
 *
 * Como funciona:
 *  - A cena tem 320 x 200 "pixels de verdade", ampliados sem suavizar (fica com cara de pixel art em qualquer tela).
 *  - Paredes e piso são desenhados uma vez só numa camada guardada; a cada quadro só a água e as pessoas mudam.
 *  - Os nomes ficam numa segunda camada na resolução da tela, para serem legíveis.
 *  - Roda a 15 quadros por segundo, para quando a aba fica escondida e respeita "reduzir movimento".
 */

export const W = 288;
export const H = 190;
const FX = 22; // piso: comprimento (tiles)
const FY = 13; // piso: largura (tiles)
const OX = 112;
const OY = 48;
const ALTURA_PAREDE = 46;
const FUNDO = 5; // a água fica 5 px abaixo da borda
export const POOL = { x0: 3, x1: 19, y0: 3, y1: 10 };
const RAIAS = 5;
const PORTA = { x: 0.2, y: 9.6 };
const CORREDOR_Y = 11.7;
const BORDA_FRENTE_Y = 10.7;

const COR = {
  azul: "#4a8fd0",
  azulEscuro: "#2f6fae",
  azulClaro: "#8ccff5",
  cinza: "#6b7a8c",
  agua: "#3d8fd8",
  aguaFunda: "#2d78c2",
  brilho: "#bfe8ff",
  paredePiscina: "#2a6aa8",
  pisoA: "#eef3f8",
  pisoB: "#e1eaf3",
  borda: "#ffffff",
  paredeEsq: "#e4edf6",
  paredeDir: "#cfdcea",
  rodape: "#4a8fd0",
  topo: "#8ccff5",
  porta: "#30465e",
  sombra: "rgba(10,30,60,.22)",
};

const PELES = ["#f2c9a5", "#e0ac84", "#c68a62", "#9c6644", "#7a4b2e", "#f5d7bd"];
const ROUPAS = ["#4a8fd0", "#2f6fae", "#e8573c", "#2bb3a3", "#7a5cc9", "#f0a830", "#1d3d5e", "#d94f8a"];
const CABELOS = ["#2b1d14", "#5a3a22", "#8b5a2b", "#d9b26a", "#1a1a1a", "#b8b8b8"];
const TOUCAS = ["#ffffff", "#4a8fd0", "#8ccff5", "#e8573c", "#f0a830", "#1d3d5e", "#2bb3a3"];

export const iso = (x: number, y: number) => ({ x: OX + (x - y) * 8, y: OY + (x + y) * 4 });

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const pick = <T,>(xs: T[], h: number, sal = 0) => xs[(h >>> sal) % xs.length];

// ---------- Dados que a cena recebe ----------

export interface PessoaCena { nome: string; chegada?: string }
export interface DadosCena {
  /** Alunos na água; modo "hidro" faz todos se exercitarem juntos, "nado" faz nadar nas raias. */
  naAgua: (PessoaCena & { modo: "nado" | "hidro" })[];
  esperando: PessoaCena[];
  professor: string | null;
  /** Hora local (0 a 23) para a luz das janelas. */
  hora: number;
}

// ---------- Personagens ----------

type Papel = "agua" | "espera" | "prof";
interface Ator {
  chave: string;
  nome: string;
  papel: Papel;
  modo: "nado" | "hidro";
  rotulo: string;
  x: number; y: number;
  rota: { x: number; y: number }[];
  naAgua: boolean;
  saindo: boolean;
  alvo: { x: number; y: number };
  raia: number;
  dir: 1 | -1;
  vel: number;
  fase: number;
  pele: string; roupa: string; cabelo: string; touca: string;
  mergulho: number; // segundos desde que pulou (efeito de respingo)
  linha: number;    // fileira do rótulo (evita nomes encavalados)
}

const primeiroNome = (n: string) => {
  const partes = n.trim().split(/\s+/);
  return /^(dona|seu|sr\.?|sra\.?|prof\.?)$/i.test(partes[0]) && partes[1] ? `${partes[0]} ${partes[1]}` : partes[0];
};
const hhmm = (iso?: string) => (iso ? new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)) : "");

function rotaAte(destino: { x: number; y: number }, entrarNaAgua: boolean) {
  const r = [{ x: 1.5, y: PORTA.y }, { x: 1.5, y: CORREDOR_Y }];
  const destX = Math.min(Math.max(destino.x, 1.5), 20.8);
  if (destino.x > 20) r.push({ x: 20.8, y: CORREDOR_Y });
  else r.push({ x: destX, y: CORREDOR_Y });
  r.push(entrarNaAgua ? { x: Math.min(Math.max(destino.x, POOL.x0 + 0.6), POOL.x1 - 0.6), y: BORDA_FRENTE_Y } : destino);
  return r;
}

export class Cena {
  private ctx: CanvasRenderingContext2D;
  private rot: CanvasRenderingContext2D | null;
  private fundo: HTMLCanvasElement | null = null;
  private atores = new Map<string, Ator>();
  private primeira = true;
  private t = 0;
  private ultimo = 0;
  private acumulado = 0;
  private raf = 0;
  private rodando = false;
  private hora = 12;
  private reduzir = false;

  constructor(private tela: HTMLCanvasElement, private rotulos: HTMLCanvasElement | null) {
    tela.width = W;
    tela.height = H;
    const ctx = tela.getContext("2d");
    if (!ctx) throw new Error("Canvas indisponível");
    this.ctx = ctx;
    this.ctx.imageSmoothingEnabled = false;
    this.rot = rotulos?.getContext("2d") ?? null;
    this.reduzir = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  // ---------- Ciclo ----------

  iniciar() {
    if (this.rodando) return;
    this.rodando = true;
    this.ultimo = performance.now();
    const passo = (agora: number) => {
      if (!this.rodando) return;
      const dt = Math.min(0.25, (agora - this.ultimo) / 1000);
      this.ultimo = agora;
      this.acumulado += dt;
      const quadro = this.reduzir ? 0.5 : 1 / 15;
      if (this.acumulado >= quadro) {
        this.avancar(this.acumulado);
        this.desenhar();
        this.acumulado = 0;
      }
      this.raf = requestAnimationFrame(passo);
    };
    this.raf = requestAnimationFrame(passo);
  }

  parar() { this.rodando = false; cancelAnimationFrame(this.raf); }

  /** Desenha um quadro já com o tempo avançado (usado em testes e prints). */
  quadro(segundos = 0) { this.avancar(segundos); this.desenhar(); }

  // ---------- Dados ----------

  atualizar(d: DadosCena) {
    if (d.hora !== this.hora) { this.hora = d.hora; this.fundo = null; }
    const quer = new Map<string, { papel: Papel; nome: string; modo: "nado" | "hidro"; rotulo: string; chegada?: string }>();
    for (const p of d.naAgua) quer.set(p.nome, { papel: "agua", nome: p.nome, modo: p.modo, rotulo: primeiroNome(p.nome), chegada: p.chegada });
    for (const p of d.esperando) if (!quer.has(p.nome)) quer.set(p.nome, { papel: "espera", nome: p.nome, modo: "nado", rotulo: `${primeiroNome(p.nome)} ${hhmm(p.chegada)}`, chegada: p.chegada });
    if (d.professor && !quer.has(d.professor)) quer.set(d.professor, { papel: "prof", nome: d.professor, modo: "nado", rotulo: `Prof. ${primeiroNome(d.professor.replace(/^prof(\.|essor|essora)?\s+/i, ""))}` });

    // Quem saiu da lista volta pela porta.
    for (const a of this.atores.values()) {
      if (!quer.has(a.chave) && !a.saindo) {
        a.saindo = true;
        if (a.naAgua) { a.naAgua = false; a.x = Math.min(Math.max(a.x, POOL.x0 + 0.6), POOL.x1 - 0.6); a.y = BORDA_FRENTE_Y; }
        a.rota = [{ x: a.x, y: CORREDOR_Y }, { x: 1.5, y: CORREDOR_Y }, { x: 1.5, y: PORTA.y }, PORTA];
      }
    }

    const agua = [...quer.values()].filter((q) => q.papel === "agua");
    const hidro = agua.filter((q) => q.modo === "hidro");
    const nado = agua.filter((q) => q.modo === "nado");
    const espera = [...quer.values()].filter((q) => q.papel === "espera");

    // Hidro ocupa a parte rasa (direita); se houver nado junto, o nado fica com a parte funda.
    const lugaresHidro = new Map<string, { x: number; y: number }>();
    hidro.forEach((q, i) => {
      const col = i % 4, fil = Math.floor(i / 4);
      lugaresHidro.set(q.nome, { x: POOL.x1 - 1.4 - fil * (nado.length ? 1.5 : 2.1), y: POOL.y0 + 1.1 + col * 1.6 + (fil % 2) * 0.4 });
    });
    const xMaxNado = hidro.length ? Math.max(POOL.x0 + 5, POOL.x1 - 2.2 - Math.ceil(hidro.length / 4) * 1.5) : POOL.x1 - 0.8;

    let i = 0;
    for (const q of quer.values()) {
      const existente = this.atores.get(q.nome);
      const h = hash(q.nome);
      const a: Ator = existente ?? {
        chave: q.nome, nome: q.nome, papel: q.papel, modo: q.modo, rotulo: q.rotulo,
        x: PORTA.x, y: PORTA.y, rota: [], naAgua: false, saindo: false, alvo: { x: 0, y: 0 },
        raia: 0, dir: h % 2 ? 1 : -1, vel: 1 + (h % 7) * 0.07, fase: (h % 100) / 16,
        pele: pick(PELES, h), roupa: pick(ROUPAS, h, 3), cabelo: pick(CABELOS, h, 6), touca: pick(TOUCAS, h, 9),
        mergulho: 99, linha: 0,
      };
      a.saindo = false;
      a.rotulo = q.rotulo;
      a.modo = q.modo;
      const mudouPapel = existente && existente.papel !== q.papel;
      a.papel = q.papel;

      if (q.papel === "agua") {
        const k = q.modo === "hidro" ? 0 : nado.findIndex((n) => n.nome === q.nome);
        a.raia = k % RAIAS;
        a.alvo = q.modo === "hidro"
          ? lugaresHidro.get(q.nome)!
          : { x: Math.min(POOL.x0 + 1 + ((Math.floor(k / RAIAS) * 3.7) % Math.max(1, xMaxNado - POOL.x0 - 2)), xMaxNado), y: POOL.y0 + (a.raia + 0.5) * ((POOL.y1 - POOL.y0) / RAIAS) };
        (a as Ator & { xMax?: number }).xMax = xMaxNado;
      } else if (q.papel === "espera") {
        const idx = espera.findIndex((e) => e.nome === q.nome);
        // Ficam na borda da frente, do mais cedo (à esquerda) para o mais tarde; a partir do 7º, numa segunda fila.
        const fila = Math.floor(idx / 7), pos = idx % 7;
        a.alvo = { x: POOL.x0 + 0.6 + pos * 2.4 + fila * 1.2, y: 11.2 + fila * 1.1 };
        a.linha = 0;
      } else {
        a.alvo = { x: 20.7, y: POOL.y0 + 2.2 };
      }

      if (!existente) {
        // Só entra andando pela porta quem passou na catraca há pouco; o resto já aparece no lugar.
        const recente = !!q.chegada && Date.now() - new Date(q.chegada).getTime() < 3 * 60_000;
        if (this.primeira || !recente) {
          a.x = a.alvo.x; a.y = a.alvo.y; a.naAgua = q.papel === "agua"; a.rota = [];
        } else {
          a.rota = rotaAte(a.alvo, q.papel === "agua");
          a.fase = i * 0.7; // chegam um atrás do outro
        }
        this.atores.set(q.nome, a);
      } else if (mudouPapel || a.saindo) {
        if (a.naAgua && q.papel !== "agua") {
          a.naAgua = false; a.x = Math.min(Math.max(a.x, POOL.x0 + 0.6), POOL.x1 - 0.6); a.y = BORDA_FRENTE_Y;
        }
        a.rota = a.naAgua ? [] : [{ x: a.x, y: CORREDOR_Y }, ...rotaAte(a.alvo, q.papel === "agua").slice(2)];
      } else if (!a.naAgua && q.papel !== "agua") {
        a.rota = [{ x: a.x, y: CORREDOR_Y }, a.alvo];
      }
      i++;
    }
    if (quer.size) this.primeira = false;
  }

  // ---------- Movimento ----------

  private avancar(dt: number) {
    this.t += dt;
    for (const a of [...this.atores.values()]) {
      a.mergulho += dt;
      if (a.rota.length) {
        const p = a.rota[0];
        const dx = p.x - a.x, dy = p.y - a.y, dist = Math.hypot(dx, dy);
        const v = 2.6 * dt;
        if (dist <= v) {
          a.x = p.x; a.y = p.y; a.rota.shift();
          if (!a.rota.length) {
            if (a.saindo) { this.atores.delete(a.chave); continue; }
            if (a.papel === "agua" && !a.naAgua) { a.naAgua = true; a.mergulho = 0; a.y = POOL.y1 - 0.5; }
          }
        } else { a.x += (dx / dist) * v; a.y += (dy / dist) * v; if (Math.abs(dx) > 0.01) a.dir = dx > 0 ? 1 : -1; }
        continue;
      }
      if (a.naAgua) {
        if (a.modo === "hidro") {
          a.x += (a.alvo.x - a.x) * Math.min(1, dt * 1.5);
          a.y += (a.alvo.y - a.y) * Math.min(1, dt * 1.5);
        } else {
          a.y += (a.alvo.y - a.y) * Math.min(1, dt * 1.2);
          const xMax = (a as Ator & { xMax?: number }).xMax ?? POOL.x1 - 0.8;
          a.x += a.dir * a.vel * dt;
          if (a.x > xMax) { a.x = xMax; a.dir = -1; }
          if (a.x < POOL.x0 + 0.8) { a.x = POOL.x0 + 0.8; a.dir = 1; }
        }
      }
    }
  }

  // ---------- Desenho ----------

  private desenhar() {
    const c = this.ctx;
    if (!this.fundo) this.fundo = this.montarFundo();
    c.clearRect(0, 0, W, H);
    this.desenharAgua(c);
    c.drawImage(this.fundo, 0, 0);
    // Pessoas de trás para a frente.
    const lista = [...this.atores.values()].sort((a, b) => a.x + a.y - (b.x + b.y));
    for (const a of lista) this.desenharAtor(c, a);
    if (this.hora >= 18 || this.hora < 6) { c.fillStyle = "rgba(12,24,60,.10)"; c.fillRect(0, 0, W, H); }
    this.desenharRotulos(lista);
  }

  private losango(c: CanvasRenderingContext2D, i: number, j: number, cor: string, dy = 0) {
    const p = iso(i, j);
    c.fillStyle = cor;
    const L = [2, 6, 10, 14, 14, 10, 6, 2];
    for (let r = 0; r < 8; r++) c.fillRect(p.x - L[r] / 2, p.y + r + dy, L[r], 1);
  }

  private montarFundo(): HTMLCanvasElement {
    const f = document.createElement("canvas");
    f.width = W; f.height = H;
    const c = f.getContext("2d")!;
    const noite = this.hora >= 18 || this.hora < 6;
    const ceu = noite ? "#1b2c4f" : this.hora >= 16 ? "#f6c18a" : "#9fd8fb";
    const ceu2 = noite ? "#2b416b" : this.hora >= 16 ? "#f2a76b" : "#c7ebff";

    // Parede de trás à esquerda (ao longo de y = 0) e à direita (ao longo de x = 0).
    const parede = (de: number, ate: number, base: (col: number) => number, cor: string) => {
      for (let col = de; col < ate; col++) {
        const b = base(col);
        c.fillStyle = cor; c.fillRect(col, b - ALTURA_PAREDE, 1, ALTURA_PAREDE);
        c.fillStyle = COR.rodape; c.fillRect(col, b - 9, 1, 5);
        c.fillStyle = COR.topo; c.fillRect(col, b - ALTURA_PAREDE, 1, 3);
        c.fillStyle = "#ffffff"; c.fillRect(col, b - 4, 1, 1);
      }
    };
    const baseEsq = (col: number) => Math.floor(OY + (col - OX) / 2);
    const baseDir = (col: number) => Math.floor(OY + (OX - col) / 2);
    parede(OX, OX + FX * 8, baseEsq, COR.paredeEsq);
    parede(OX - FY * 8, OX, baseDir, COR.paredeDir);
    // quina
    c.fillStyle = "#b9cbe0"; c.fillRect(OX - 1, OY - ALTURA_PAREDE, 2, ALTURA_PAREDE);

    // Janelões na parede da esquerda, com o céu conforme a hora.
    for (const [a, b] of [[3, 7], [9, 13], [15, 19]]) {
      for (let col = OX + a * 8; col < OX + b * 8; col++) {
        const base = baseEsq(col);
        c.fillStyle = "#ffffff"; c.fillRect(col, base - 31, 1, 19);
        c.fillStyle = (col - OX) % 16 < 8 ? ceu : ceu2; c.fillRect(col, base - 30, 1, 17);
        if ((col - OX - a * 8) % 16 === 15) { c.fillStyle = "#ffffff"; c.fillRect(col, base - 30, 1, 17); }
      }
      // brilho diagonal no vidro
      if (!noite) for (let k = 0; k < 6; k++) { const col = OX + a * 8 + 4 + k; c.fillStyle = "rgba(255,255,255,.55)"; c.fillRect(col, baseEsq(col) - 28 + k, 1, 2); }
      else { c.fillStyle = "#fff6c8"; c.fillRect(OX + a * 8 + 10, baseEsq(OX + a * 8 + 10) - 27, 1, 1); c.fillRect(OX + a * 8 + 22, baseEsq(OX + a * 8 + 22) - 23, 1, 1); }
    }

    // Porta na parede da direita (é por ela que os alunos entram).
    for (let col = iso(0, PORTA.y + 1.1).x; col < iso(0, PORTA.y - 1.1).x; col++) {
      const base = baseDir(col);
      c.fillStyle = "#ffffff"; c.fillRect(col, base - 30, 1, 26);
      c.fillStyle = COR.porta; c.fillRect(col, base - 29, 1, 25);
    }
    // placa "saída" verde e boia salva-vidas na parede da direita
    { const p = iso(0, PORTA.y); c.fillStyle = "#2bb36a"; c.fillRect(p.x - 4, p.y - 36, 8, 4); c.fillStyle = "#fff"; c.fillRect(p.x - 2, p.y - 35, 4, 1); }
    { const p = iso(0, 4); const anel = [[-2, -3], [-1, -3], [0, -3], [1, -3], [-3, -2], [2, -2], [-3, -1], [2, -1], [-3, 0], [2, 0], [-2, 1], [-1, 1], [0, 1], [1, 1]];
      for (const [dx, dy] of anel) { c.fillStyle = (dx + dy) % 2 ? "#e8573c" : "#ffffff"; c.fillRect(p.x + dx, p.y - 24 + dy, 1, 1); c.fillRect(p.x + dx, p.y - 24 + dy, 1, 1); } }

    // Faixa azul da Arena na parede (o texto é escrito na camada de rótulos).
    for (let col = OX + 6 * 8; col < OX + 16 * 8; col++) {
      const base = baseEsq(col);
      c.fillStyle = COR.azul; c.fillRect(col, base - 42, 1, 9);
    }

    // Piso: borda branca em volta da piscina, xadrez claro no resto. O buraco da piscina fica transparente.
    for (let i = 0; i < FX; i++) for (let j = 0; j < FY; j++) {
      const dentro = i >= POOL.x0 && i < POOL.x1 && j >= POOL.y0 && j < POOL.y1;
      if (dentro) continue;
      const borda = i >= POOL.x0 - 1 && i <= POOL.x1 && j >= POOL.y0 - 1 && j <= POOL.y1;
      this.losango(c, i, j, borda ? COR.borda : (i + j) % 2 ? COR.pisoA : COR.pisoB);
    }
    // rejunte azul claro na borda
    for (let i = POOL.x0 - 1; i <= POOL.x1; i++) { const p = iso(i, POOL.y1 + 1); c.fillStyle = "#d7e7f5"; c.fillRect(p.x - 1, p.y, 2, 1); }

    // Paredes internas da piscina (lados do fundo), por cima da água.
    for (let col = iso(POOL.x0, POOL.y0).x; col < iso(POOL.x1, POOL.y0).x; col++) {
      const y = Math.floor(iso(POOL.x0, POOL.y0).y + (col - iso(POOL.x0, POOL.y0).x) / 2);
      c.fillStyle = COR.paredePiscina; c.fillRect(col, y, 1, FUNDO);
      c.fillStyle = COR.azulClaro; c.fillRect(col, y + 1, 1, 1);
    }
    for (let col = iso(POOL.x0, POOL.y1).x; col < iso(POOL.x0, POOL.y0).x; col++) {
      const y = Math.floor(iso(POOL.x0, POOL.y0).y + (iso(POOL.x0, POOL.y0).x - col) / 2);
      c.fillStyle = "#245d95"; c.fillRect(col, y, 1, FUNDO);
      c.fillStyle = "#6fb8e8"; c.fillRect(col, y + 1, 1, 1);
    }

    // Blocos de saída no lado curto da direita, um por raia.
    for (let r = 0; r < RAIAS; r++) {
      const p = iso(POOL.x1 + 0.45, POOL.y0 + (r + 0.5) * ((POOL.y1 - POOL.y0) / RAIAS));
      c.fillStyle = "#c3d3e3"; c.fillRect(p.x - 3, p.y - 3, 6, 4);
      c.fillStyle = "#ffffff"; c.fillRect(p.x - 3, p.y - 4, 6, 2);
      c.fillStyle = COR.azul; c.fillRect(p.x - 1, p.y - 2, 2, 1);
    }
    // Escada cromada no canto da frente.
    { const p = iso(POOL.x0 + 1.2, POOL.y1); c.fillStyle = "#9fb2c6"; c.fillRect(p.x - 3, p.y - 7, 1, 9); c.fillRect(p.x + 2, p.y - 5, 1, 9); c.fillStyle = "#e8f1fa"; c.fillRect(p.x - 3, p.y - 8, 1, 1); c.fillRect(p.x + 2, p.y - 6, 1, 1); }
    // Plantas nos cantos.
    for (const [px, py] of [[FX - 1.2, 0.8], [0.8, 1.6]]) {
      const p = iso(px, py);
      c.fillStyle = "#8b5a2b"; c.fillRect(p.x - 3, p.y - 4, 6, 4);
      c.fillStyle = "#2e9e5b"; c.fillRect(p.x - 4, p.y - 10, 8, 6); c.fillRect(p.x - 2, p.y - 13, 4, 3);
      c.fillStyle = "#49c27a"; c.fillRect(p.x - 2, p.y - 9, 2, 2); c.fillRect(p.x + 1, p.y - 12, 1, 2);
    }
    return f;
  }

  private desenharAgua(c: CanvasRenderingContext2D) {
    const t = this.reduzir ? 0 : this.t;
    for (let i = POOL.x0; i < POOL.x1; i++) for (let j = POOL.y0; j < POOL.y1; j++) {
      this.losango(c, i, j, (i + j) % 2 ? COR.agua : "#3b8bd4", FUNDO);
    }
    // Faixas escuras no fundo, no meio de cada raia.
    const largura = (POOL.y1 - POOL.y0) / RAIAS;
    c.fillStyle = COR.aguaFunda;
    for (let r = 0; r < RAIAS; r++) {
      const y = POOL.y0 + (r + 0.5) * largura;
      for (let x = POOL.x0 + 1; x < POOL.x1 - 1; x += 0.25) { const p = iso(x, y); c.fillRect(p.x, p.y + FUNDO + 2, 1, 1); }
    }
    // Brilhos que andam com a água.
    for (let i = POOL.x0; i < POOL.x1; i++) for (let j = POOL.y0; j < POOL.y1; j++) {
      const s = Math.sin(t * 1.8 + i * 0.9 + j * 1.7);
      const s2 = Math.sin(t * 1.1 - i * 1.3 + j * 0.6);
      const p = iso(i + 0.5, j + 0.5);
      if (s > 0.55) { c.fillStyle = COR.brilho; c.fillRect(Math.round(p.x - 3 + Math.cos(t + i) * 2), p.y + FUNDO - 1, 4, 1); }
      if (s2 > 0.8) { c.fillStyle = "#e9f8ff"; c.fillRect(Math.round(p.x + 2 + Math.sin(t * 0.7 + j) * 2), p.y + FUNDO + 1, 2, 1); }
    }
    // Cordas das raias, balançando.
    for (let k = 1; k < RAIAS; k++) {
      const y = POOL.y0 + k * largura;
      let n = 0;
      for (let x = POOL.x0 + 0.2; x < POOL.x1 - 0.1; x += 0.36, n++) {
        const p = iso(x, y);
        const bob = Math.sin(t * 3 + x * 1.1 + k) > 0.6 ? 1 : 0;
        c.fillStyle = n % 4 < 2 ? "#ffffff" : COR.azulEscuro;
        c.fillRect(p.x, p.y + FUNDO - 1 + bob, 2, 1);
      }
    }
  }

  private desenharAtor(c: CanvasRenderingContext2D, a: Ator) {
    const t = this.reduzir ? 0 : this.t;
    const p = iso(a.x, a.y);
    const x = Math.round(p.x), y = Math.round(p.y);
    if (a.naAgua) {
      const sy = y + FUNDO;
      if (a.mergulho < 0.6) { // respingo ao entrar
        const r = Math.round(2 + a.mergulho * 10);
        c.fillStyle = "#ffffff"; c.fillRect(x - r, sy - 2, 1, 1); c.fillRect(x + r, sy - 2, 1, 1); c.fillRect(x - r + 2, sy - 4, 1, 1); c.fillRect(x + r - 2, sy - 4, 1, 1);
      }
      if (a.modo === "hidro") {
        const cima = Math.sin(t * 3.2) > 0; // todos no ritmo da professora
        const bob = Math.sin(t * 2 + a.fase) > 0 ? 1 : 0;
        c.fillStyle = "rgba(255,255,255,.7)"; c.fillRect(x - 5, sy, 11, 1);
        c.fillStyle = "rgba(20,60,110,.35)"; c.fillRect(x - 3, sy + 1, 7, 3);
        c.fillStyle = a.roupa; c.fillRect(x - 3, sy - 2 + bob, 7, 2);
        c.fillStyle = a.pele;
        if (cima) { c.fillRect(x - 4, sy - 8 + bob, 1, 6); c.fillRect(x + 4, sy - 8 + bob, 1, 6); }
        else { c.fillRect(x - 7, sy - 2 + bob, 4, 1); c.fillRect(x + 4, sy - 2 + bob, 4, 1); }
        c.fillRect(x - 2, sy - 6 + bob, 5, 4);
        c.fillStyle = a.touca; c.fillRect(x - 2, sy - 7 + bob, 5, 2);
        c.fillStyle = "#1a2a3a"; c.fillRect(x - 1, sy - 4 + bob, 1, 1); c.fillRect(x + 1, sy - 4 + bob, 1, 1);
        return;
      }
      // Nado: cabeça, braçada alternada e marola atrás.
      const d = a.dir;
      const braco = Math.sin(t * 6 + a.fase);
      c.fillStyle = "rgba(20,60,110,.35)"; c.fillRect(d > 0 ? x - 8 : x + 1, sy, 8, 2);
      c.fillStyle = "rgba(255,255,255,.75)";
      c.fillRect(d > 0 ? x - 10 : x + 8, sy - 1, 3, 1);
      if (Math.sin(t * 12 + a.fase) > 0) c.fillRect(d > 0 ? x - 7 : x + 6, sy - 2, 1, 1);
      c.fillStyle = a.pele;
      if (braco > 0.2) c.fillRect(x + d * 3, sy - 5, 1, 4);
      else if (braco < -0.2) c.fillRect(x - d * 3, sy - 4, 1, 3);
      c.fillRect(x - 1, sy - 3, 4, 3);
      c.fillStyle = a.touca; c.fillRect(x - 1, sy - 4, 4, 2);
      c.fillStyle = "#1a2a3a"; c.fillRect(d > 0 ? x + 2 : x - 1, sy - 2, 1, 1);
      return;
    }
    // Em pé ou andando.
    const andando = a.rota.length > 0;
    const passo = andando ? (Math.sin(t * 10 + a.fase) > 0 ? 1 : 0) : 0;
    const respira = !andando && Math.sin(t * 1.5 + a.fase) > 0.85 ? 1 : 0;
    c.fillStyle = COR.sombra; c.fillRect(x - 3, y - 1, 7, 2);
    c.fillStyle = a.pele;
    c.fillRect(x - 2, y - 4 - passo, 2, 4 - (passo ? 0 : 0)); c.fillRect(x + 1, y - 4 - (1 - passo) * (andando ? 1 : 0), 2, 4);
    if (a.papel === "prof") {
      c.fillStyle = COR.azul; c.fillRect(x - 3, y - 10, 7, 6);
      c.fillStyle = "#ffffff"; c.fillRect(x - 1, y - 9, 3, 1); // logo branco na camiseta
      c.fillStyle = "#1d3d5e"; c.fillRect(x - 3, y - 5, 7, 2); // bermuda
      const cima = Math.sin(t * 3.2) > 0;
      c.fillStyle = a.pele;
      if (cima) { c.fillRect(x - 4, y - 15, 1, 6); c.fillRect(x + 4, y - 15, 1, 6); }
      else { c.fillRect(x - 6, y - 9, 3, 1); c.fillRect(x + 4, y - 9, 3, 1); }
      c.fillStyle = "#f0a830"; c.fillRect(x, y - 8, 1, 1); // apito
    } else {
      c.fillStyle = a.roupa; c.fillRect(x - 3, y - 9 + respira, 7, 5);
      c.fillStyle = "rgba(255,255,255,.35)"; c.fillRect(x - 3, y - 9 + respira, 7, 1);
      c.fillStyle = a.pele; c.fillRect(x - 4, y - 9 + respira, 1, 4); c.fillRect(x + 4, y - 9 + respira, 1, 4);
      if (a.papel === "agua" || a.papel === "espera") { c.fillStyle = "#ffffff"; c.fillRect(x + 4, y - 6 + respira, 2, 3); } // toalha
    }
    c.fillStyle = a.pele; c.fillRect(x - 2, y - 14 + respira, 5, 4);
    c.fillStyle = a.papel === "agua" ? a.touca : a.cabelo; c.fillRect(x - 2, y - 15 + respira, 5, 2);
    c.fillStyle = "#1a2a3a";
    if (a.dir > 0) c.fillRect(x + 1, y - 12 + respira, 1, 1); else c.fillRect(x - 1, y - 12 + respira, 1, 1);
  }

  private desenharRotulos(lista: Ator[]) {
    const r = this.rot, tela = this.rotulos;
    if (!r || !tela) return;
    const k = tela.width / W;
    r.clearRect(0, 0, tela.width, tela.height);
    r.imageSmoothingEnabled = true;

    // Nome da Arena escrito na faixa azul da parede, acompanhando a perspectiva.
    const ini = iso(6.8, 0);
    r.save();
    r.setTransform(k, 0.5 * k, 0, k, ini.x * k, (ini.y - 37.5) * k);
    r.font = `italic 800 ${6.4}px "Exo 2", system-ui, sans-serif`;
    r.fillStyle = "#ffffff";
    r.textBaseline = "middle";
    r.fillText("ARENA PETROVALE", 0, 0);
    r.restore();

    const fonte = Math.max(10, Math.min(13, 3.6 * k));
    r.font = `600 ${fonte}px "Exo 2", system-ui, sans-serif`;
    r.textAlign = "center";
    r.textBaseline = "middle";
    for (const a of lista) {
      if (a.saindo) continue;
      const p = iso(a.x, a.y);
      const altura = a.naAgua ? (a.modo === "hidro" ? 12 : 8) - FUNDO : 19 + a.linha * 5.5;
      const cx = p.x * k, cy = (p.y - altura) * k;
      const w = r.measureText(a.rotulo).width + fonte * 0.9, h = fonte * 1.55;
      r.fillStyle = a.papel === "espera" ? "rgba(74,143,208,.95)" : a.papel === "prof" ? "rgba(29,61,94,.92)" : "rgba(12,23,36,.72)";
      r.beginPath();
      r.roundRect(cx - w / 2, cy - h / 2, w, h, h / 2);
      r.fill();
      r.fillStyle = "#ffffff";
      r.fillText(a.rotulo, cx, cy + 0.5);
    }
  }
}

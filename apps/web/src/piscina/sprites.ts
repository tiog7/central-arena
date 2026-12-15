/**
 * Personagens da piscina: cada pessoa ganha uma aparência estável (pelo nome) e uma faixa de quadros
 * desenhada uma única vez num atlas. Desenho 100% original, feito em código, com contorno de 1 px
 * e três tons por cor (luz de cima à esquerda).
 */
import { contornar, ctx2d, hash, novaTela, submergir, tons } from "./pixel";

export const FW = 20;
export const FH = 28;
/** Ponto de apoio dos pés (fora d'água) e da linha d'água (dentro). */
export const PES = { x: 10, y: 25 };
export const LINHA_AGUA = 17;

export type Roupa = "maio" | "sunga" | "lycra" | "camiseta";
export interface Aparencia {
  pele: string;
  cabelo: string;
  tipoCabelo: "curto" | "longo" | "coque" | "careca";
  roupa: Roupa;
  corRoupa: string;
  touca: string;
  oculos: boolean;
  toalha: boolean;
}

const PELES = ["#f6d5b8", "#eec1a0", "#d9a07a", "#c08560", "#9c6444", "#7a4a30", "#5e3824"];
const CABELOS = ["#1c1410", "#3b2416", "#6b4226", "#a8743a", "#d8b36a", "#8f8f8f", "#2a2a2a"];
const ROUPAS = ["#1a1f2b", "#1a1f2b", "#232a3a", "#2f6fae", "#4a8fd0", "#e8573c", "#2bb3a3", "#7a5cc9", "#d94f8a", "#f3b546"];
const TOUCAS = ["#15191f", "#15191f", "#15191f", "#4a8fd0", "#f4f7fb", "#e8573c", "#f3b546", "#2bb3a3"];
const TIPOS: Aparencia["tipoCabelo"][] = ["curto", "curto", "longo", "longo", "coque", "careca"];

/** Mesma pessoa, mesma aparência, sempre. */
export function aparenciaDe(nome: string, professor = false): Aparencia {
  const h = hash(nome.trim().toLowerCase());
  const b = (n: number, s: number) => (h >>> s) % n;
  if (professor) {
    return { pele: PELES[b(PELES.length, 0)], cabelo: CABELOS[b(5, 4)], tipoCabelo: TIPOS[b(5, 8)], roupa: "camiseta", corRoupa: "#4a8fd0", touca: "#15191f", oculos: false, toalha: false };
  }
  const r = b(10, 12);
  return {
    pele: PELES[b(PELES.length, 0)],
    cabelo: CABELOS[b(CABELOS.length, 4)],
    tipoCabelo: TIPOS[b(TIPOS.length, 8)],
    roupa: r < 4 ? "maio" : r < 7 ? "sunga" : "lycra",
    corRoupa: ROUPAS[b(ROUPAS.length, 16)],
    touca: TOUCAS[b(TOUCAS.length, 20)],
    oculos: b(100, 24) < 65,
    toalha: b(2, 28) === 0,
  };
}

// ---------- Poses ----------

export type Pose = "parado" | "andar" | "acenar" | "sentado" | "exercicio" | "crawl" | "costas" | "hidro" | "pulo";
type Face = "f" | "c";
const POSES: [Pose, Face, number][] = [
  ["parado", "f", 2], ["parado", "c", 2], ["andar", "f", 4], ["andar", "c", 4], ["acenar", "f", 2], ["sentado", "f", 1],
  ["exercicio", "f", 4], ["crawl", "f", 4], ["crawl", "c", 4], ["costas", "f", 4], ["costas", "c", 4], ["hidro", "f", 4], ["pulo", "f", 3],
];
const INICIO = new Map<string, number>();
let total = 0;
for (const [p, f, n] of POSES) { INICIO.set(`${p}-${f}`, total); total += n; }
export const QUADROS_POR_PESSOA = total;
const AQUATICAS = new Set<Pose>(["crawl", "costas", "hidro"]);
export const ehAquatica = (p: Pose) => AQUATICAS.has(p);
export const quadrosDe = (p: Pose) => POSES.find((x) => x[0] === p)![2];

// ---------- Pintor ----------

type P = (x: number, y: number, w: number, h: number, cor: string) => void;
type Braco = "baixo" | "cima" | "lado" | "aceno" | "aceno2" | "frente" | "nada";

interface OpCorpo { face: Face; dy: number; pernaE: number; pernaD: number; bracoE: Braco; bracoD: Braco; sentado?: boolean; semPernas?: boolean; prof?: boolean }

function cabeca(p: P, a: Aparencia, face: Face, x0: number, y0: number, molhado = false, respira = false) {
  const [pl, pb, ps] = tons(a.pele);
  // rosto/cabeça base
  p(x0, y0, 6, 7, pb);
  p(x0, y0, 1, 7, pl);
  p(x0 + 5, y0, 1, 7, ps);
  p(x0 + 1, y0 + 6, 4, 1, ps);
  const usaTouca = molhado || (a.roupa !== "camiseta" && a.touca !== "" && molhado);
  if (molhado) {
    const [tl, tb, ts] = tons(a.touca);
    p(x0 + 1, y0 - 1, 4, 1, tb);
    p(x0, y0, 6, face === "c" ? 6 : 3, tb);
    p(x0 + 1, y0 - 1, 2, 1, tl);
    p(x0, y0, 1, 2, tl);
    p(x0 + 5, y0, 1, face === "c" ? 6 : 3, ts);
  } else if (face === "c") {
    const [cl, cb, cs] = tons(a.cabelo);
    if (a.tipoCabelo === "careca") { p(x0 + 1, y0, 3, 1, pl); }
    else {
      p(x0, y0 - 1, 6, a.tipoCabelo === "longo" ? 9 : 6, cb);
      p(x0, y0 - 1, 2, 2, cl);
      p(x0 + 5, y0, 1, 5, cs);
      if (a.tipoCabelo === "coque") { p(x0 + 2, y0 - 3, 3, 2, cb); p(x0 + 2, y0 - 3, 1, 1, cl); }
    }
  } else {
    const [cl, cb, cs] = tons(a.cabelo);
    if (a.tipoCabelo === "careca") { p(x0 + 1, y0, 2, 1, "#fff1e0"); }
    else {
      p(x0, y0 - 1, 6, 2, cb);
      p(x0, y0 + 1, 1, 3, cb);
      p(x0 + 1, y0 - 1, 2, 1, cl);
      p(x0 + 5, y0 - 1, 1, 2, cs);
      if (a.tipoCabelo === "longo") { p(x0 - 1, y0, 1, 7, cb); p(x0, y0 + 4, 1, 4, cs); }
      if (a.tipoCabelo === "coque") { p(x0 + 1, y0 - 3, 3, 2, cb); p(x0 + 1, y0 - 3, 1, 1, cl); }
    }
  }
  if (face === "f") {
    const olhoY = y0 + 3;
    if (molhado && a.oculos) {
      p(x0, olhoY, 6, 1, "#1b2433");
      p(x0 + 2, olhoY, 1, 1, "#8ccff5");
      p(x0 + 4, olhoY, 1, 1, "#8ccff5");
    } else {
      p(x0 + 2, olhoY, 1, 1, "#1a2232");
      p(x0 + 4, olhoY, 1, 1, "#1a2232");
    }
    p(x0 + 3, y0 + 5, respira ? 2 : 1, 1, respira ? "#7a2f2f" : ps);
  }
  void usaTouca;
}

function corpo(p: P, a: Aparencia, o: OpCorpo, molhado = false) {
  const [pl, pb, ps] = tons(a.pele);
  const [rl, rb, rs] = tons(a.corRoupa);
  const dy = o.dy;
  const yT = 12 + dy; // topo do tronco
  // pernas
  if (!o.semPernas) {
    if (o.sentado) {
      p(7, 19, 6, 2, a.roupa === "lycra" ? rb : pb);
      p(7, 19, 6, 1, a.roupa === "lycra" ? rl : pl);
      p(7, 21, 2, 4, pb); p(11, 21, 2, 4, ps);
      p(6, 24, 3, 1, ps); p(11, 24, 3, 1, ps);
    } else {
      const perna = (x: number, lift: number, sombra: boolean) => {
        const cor = sombra ? ps : pb;
        p(x, 20 - lift, 2, 5 - lift, cor);
        if (a.roupa === "lycra") p(x, 20 - lift, 2, 2, sombra ? rs : rb);
        if (a.roupa === "camiseta") p(x, 20 - lift, 2, 1, "#1d3d5e");
        p(x - 1 + (sombra ? 1 : 0), 24 - lift, 3, 1, ps);
      };
      perna(7, o.pernaE, false);
      perna(11, o.pernaD, true);
    }
  }
  // quadril
  const quadril = a.roupa === "camiseta" ? "#1d3d5e" : rb;
  p(7, 18 + dy, 6, 2, quadril);
  p(7, 18 + dy, 1, 2, a.roupa === "camiseta" ? "#2a5683" : rl);
  // tronco
  if (a.roupa === "sunga") {
    p(6, yT, 8, 6, pb); p(6, yT, 1, 6, pl); p(13, yT, 1, 6, ps); p(7, yT + 5, 6, 1, ps);
    p(8, yT + 2, 1, 1, ps); p(11, yT + 2, 1, 1, ps);
  } else if (a.roupa === "maio") {
    p(6, yT, 8, 6, rb); p(6, yT, 1, 6, rl); p(13, yT, 1, 6, rs);
    p(6, yT, 1, 1, pb); p(8, yT, 4, 1, pb); p(13, yT, 1, 1, ps);
    p(9, yT + 1, 2, 1, pl);
  } else {
    p(6, yT, 8, 6, rb); p(6, yT, 1, 6, rl); p(13, yT, 1, 6, rs); p(7, yT + 5, 6, 1, rs);
    if (a.roupa === "camiseta") { // onda branca da Arena
      p(7, yT + 2, 2, 1, "#ffffff"); p(9, yT + 1, 2, 1, "#ffffff"); p(11, yT + 2, 2, 1, "#ffffff");
      p(10, yT, 1, 3, "#f3b546"); // cordão do apito
      p(10, yT + 3, 2, 1, "#f3b546");
    }
  }
  if (a.toalha && !molhado && o.face === "f") { p(12, yT, 3, 5, "#f4f7fb"); p(14, yT, 1, 5, "#c9d6e3"); }
  // pescoço
  p(9, yT - 1, 2, 1, ps);
  // braços
  const manga = a.roupa === "lycra" || a.roupa === "camiseta";
  const braco = (lado: "E" | "D", pose: Braco) => {
    const x = lado === "E" ? 5 : 14;
    const cor = lado === "E" ? pb : ps;
    const corManga = lado === "E" ? rl : rs;
    const dir = lado === "E" ? -1 : 1;
    switch (pose) {
      case "baixo": p(x, yT, 1, 6, cor); if (manga) p(x, yT, 1, 2, corManga); p(x, yT + 6, 1, 1, ps); break;
      case "cima": p(x, yT - 9, 1, 9, cor); if (manga) p(x, yT - 2, 1, 2, corManga); p(x, yT - 10, 1, 1, pl); break;
      case "lado": p(lado === "E" ? x - 4 : x, yT + 1, 5, 1, cor); if (manga) p(lado === "E" ? x - 1 : x, yT + 1, 2, 1, corManga); p(lado === "E" ? x - 5 : x + 5, yT + 1, 1, 1, ps); break;
      case "aceno": p(x, yT - 5, 1, 5, cor); p(x + dir, yT - 8, 1, 3, cor); p(x + dir, yT - 9, 2, 1, pl); break;
      case "aceno2": p(x, yT - 5, 1, 5, cor); p(x + dir * 2, yT - 8, 1, 3, cor); p(x + dir * 2, yT - 9, 2, 1, pl); break;
      case "frente": p(x, yT + 1, 1, 3, cor); p(x + dir, yT + 3, 2, 1, cor); break;
      case "nada": break;
    }
  };
  braco("E", o.bracoE);
  braco("D", o.bracoD);
  cabeca(p, a, o.face, 7, yT - 8, molhado);
  if (o.prof && o.face === "f") { p(12, yT - 3, 1, 1, "#f3b546"); }
}

/** Nadando de lado (crawl ou costas), corpo deitado na diagonal da raia. */
function nadando(p: P, a: Aparencia, face: Face, estilo: "crawl" | "costas", q: number) {
  const [pl, pb, ps] = tons(a.pele);
  const [, rb, rs] = tons(a.corRoupa);
  const [tl, tb, ts] = tons(a.touca);
  // f: indo para baixo/direita (cabeça na frente, à direita); c: indo para cima/esquerda
  const hx = face === "f" ? 12 : 4;
  const hy = face === "f" ? 14 : 13;
  const corpoX = face === "f" ? 4 : 8;
  const corpoY = face === "f" ? 17 : 16;
  // corpo e pernas (vão ficar quase todos debaixo d'água)
  p(corpoX, corpoY, 9, 3, estilo === "costas" ? rb : rb);
  p(corpoX, corpoY + 2, 9, 1, rs);
  const pernasX = face === "f" ? 0 : 15;
  p(pernasX, corpoY + 1, 5, 2, pb);
  // cabeça
  if (estilo === "crawl") {
    p(hx, hy, 5, 4, tb); p(hx, hy, 2, 1, tl); p(hx + 4, hy + 1, 1, 3, ts);
    if (face === "f") {
      if (a.oculos) { p(hx + 3, hy + 2, 2, 1, "#1b2433"); p(hx + 4, hy + 2, 1, 1, "#8ccff5"); }
      if (q === 1) { p(hx + 3, hy + 3, 2, 1, pb); p(hx + 4, hy + 3, 1, 1, "#7a2f2f"); } // respirando
    }
  } else {
    // de costas: rosto para cima
    p(hx, hy + 1, 5, 3, pb); p(hx, hy + 1, 5, 1, pl);
    p(hx, hy, 5, 1, tb); p(face === "f" ? hx + 4 : hx, hy, 1, 3, tb);
    p(hx + 1, hy + 2, 1, 1, a.oculos ? "#1b2433" : "#1a2232"); p(hx + 3, hy + 2, 1, 1, a.oculos ? "#1b2433" : "#1a2232");
  }
  // braçadas: um braço sai da água em arco, o outro está à frente
  const frente = face === "f" ? 1 : -1;
  const ombroA = face === "f" ? 10 : 9;
  const ombroB = face === "f" ? 7 : 12;
  const arco = (x: number) => { p(x, 10, 1, 7, pb); p(x, 9, 1, 1, pl); p(x + frente, 9, 2, 1, pb); p(x - frente, 11, 1, 2, ps); };
  const esticado = (x: number) => { p(x, hy + 3, 4 * frente > 0 ? 4 : 4, 1, pb); };
  if (q === 0) { esticado(face === "f" ? 16 : 0); p(ombroB - frente * 3, corpoY + 2, 3, 1, ps); }
  if (q === 1) arco(ombroB);
  if (q === 2) { esticado(face === "f" ? 16 : 0); p(ombroA - frente * 3, corpoY + 2, 3, 1, ps); }
  if (q === 3) arco(ombroA);
}

function desenharQuadro(p: P, a: Aparencia, pose: Pose, face: Face, q: number) {
  const base: OpCorpo = { face, dy: 0, pernaE: 0, pernaD: 0, bracoE: "baixo", bracoD: "baixo", prof: a.roupa === "camiseta" };
  switch (pose) {
    case "parado": corpo(p, a, { ...base, dy: q }); break;
    case "andar": {
      const s = [0, 1, 0, 2][q];
      corpo(p, a, { ...base, dy: q % 2, pernaE: s === 2 ? 1 : 0, pernaD: s === 1 ? 1 : 0, bracoE: s === 1 ? "frente" : "baixo", bracoD: s === 2 ? "frente" : "baixo" });
      break;
    }
    case "acenar": corpo(p, a, { ...base, bracoD: q ? "aceno2" : "aceno" }); break;
    case "sentado": corpo(p, a, { ...base, dy: 2, sentado: true, bracoE: "frente", bracoD: "frente" }); break;
    case "exercicio": {
      const bracos: Braco[] = ["cima", "lado", "baixo", "cima"];
      corpo(p, a, { ...base, bracoE: bracos[q], bracoD: bracos[q], dy: q === 3 ? -1 : 0, pernaE: q === 3 ? 1 : 0, pernaD: q === 3 ? 1 : 0 });
      break;
    }
    case "hidro": {
      const bracos: Braco[] = ["cima", "lado", "baixo", "cima"];
      corpo(p, a, { ...base, dy: q === 3 ? 0 : 1, bracoE: bracos[q], bracoD: bracos[q], semPernas: true }, true);
      break;
    }
    case "crawl": nadando(p, a, face, "crawl", q); break;
    case "costas": nadando(p, a, face, "costas", q); break;
    case "pulo": {
      if (q === 0) corpo(p, a, { ...base, dy: 2, bracoE: "frente", bracoD: "frente" }, true);
      else if (q === 1) {
        const [, pb] = tons(a.pele); const [, rb] = tons(a.corRoupa); const [, tb] = tons(a.touca);
        for (let i = 0; i < 12; i++) p(4 + i, 9 + Math.round(i * 0.6), 3, 2, i < 3 ? pb : i < 8 ? rb : i < 10 ? pb : tb);
        p(16, 16, 3, 1, pb);
      } else {
        const [, pb] = tons(a.pele);
        p(9, 18, 2, 6, pb); p(11, 19, 1, 5, pb);
      }
      break;
    }
  }
}

// ---------- Atlas ----------

const LINHAS = 48;

/** Atlas único: uma linha de quadros por pessoa (normal + espelhada). Linhas livres são reaproveitadas. */
export class Atlas {
  readonly tela: HTMLCanvasElement;
  private c: CanvasRenderingContext2D;
  private quadro: HTMLCanvasElement;
  private q: CanvasRenderingContext2D;
  private livres: number[] = [];
  private porChave = new Map<string, { linha: number; usos: number }>();

  constructor() {
    this.tela = novaTela(FW * QUADROS_POR_PESSOA * 2, FH * LINHAS);
    this.c = ctx2d(this.tela);
    this.quadro = novaTela(FW, FH);
    this.q = ctx2d(this.quadro);
    for (let i = LINHAS - 1; i >= 0; i--) this.livres.push(i);
  }

  /** Reserva (ou reaproveita) a linha de uma aparência. */
  reservar(a: Aparencia): number {
    const chave = JSON.stringify(a);
    const ja = this.porChave.get(chave);
    if (ja) { ja.usos++; return ja.linha; }
    const linha = this.livres.pop() ?? 0;
    this.porChave.set(chave, { linha, usos: 1 });
    this.gerar(a, linha);
    return linha;
  }

  liberar(a: Aparencia) {
    const chave = JSON.stringify(a);
    const ja = this.porChave.get(chave);
    if (!ja) return;
    if (--ja.usos <= 0) { this.porChave.delete(chave); this.livres.push(ja.linha); }
  }

  private gerar(a: Aparencia, linha: number) {
    const q = this.q;
    const p: P = (x, y, w, h, cor) => { q.fillStyle = cor; q.fillRect(x, y, w, h); };
    const y0 = linha * FH;
    this.c.clearRect(0, y0, this.tela.width, FH);
    for (const [pose, face, n] of POSES) {
      for (let k = 0; k < n; k++) {
        q.clearRect(0, 0, FW, FH);
        desenharQuadro(p, a, pose, face, k);
        const agua = AQUATICAS.has(pose);
        contornar(q, FW, FH, "#16233a", agua ? LINHA_AGUA : FH);
        if (agua) submergir(q, FW, FH, LINHA_AGUA);
        const i = INICIO.get(`${pose}-${face}`)! + k;
        this.c.drawImage(this.quadro, i * FW, y0);
        // cópia espelhada
        this.c.save();
        this.c.translate((QUADROS_POR_PESSOA + i) * FW + FW, y0);
        this.c.scale(-1, 1);
        this.c.drawImage(this.quadro, 0, 0);
        this.c.restore();
      }
    }
  }

  /**
   * Desenha um quadro. dir: "SE" | "SW" | "NE" | "NW". (x, y) é o ponto de apoio:
   * os pés fora d'água, ou o ponto na linha d'água para as poses aquáticas.
   */
  desenhar(ctx: CanvasRenderingContext2D, linha: number, pose: Pose, dir: Dir, quadro: number, x: number, y: number) {
    const face: Face = pose === "parado" || pose === "andar" || pose === "crawl" || pose === "costas" ? (dir === "SE" || dir === "SW" ? "f" : "c") : "f";
    const espelho = dir === "SW" || dir === "NE";
    const ini = INICIO.get(`${pose}-${face}`) ?? INICIO.get(`${pose}-f`)!;
    const n = quadrosDe(pose);
    const i = ini + (((quadro % n) + n) % n) + (espelho ? QUADROS_POR_PESSOA : 0);
    const ay = AQUATICAS.has(pose) ? LINHA_AGUA : PES.y;
    ctx.drawImage(this.tela, i * FW, linha * FH, FW, FH, Math.round(x - PES.x), Math.round(y - ay), FW, FH);
  }
}

export type Dir = "SE" | "SW" | "NE" | "NW";
/** Direção pela variação no piso: +x desce à direita (SE), +y desce à esquerda (SW). */
export function direcao(dx: number, dy: number, atual: Dir): Dir {
  if (Math.abs(dx) < 1e-4 && Math.abs(dy) < 1e-4) return atual;
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? "SE" : "NW";
  return dy > 0 ? "SW" : "NE";
}

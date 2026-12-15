/** Ferramentas de pixel art: cores com 3 tons, telas auxiliares e uma fonte 3x5 própria. */

export function novaTela(w: number, h: number): HTMLCanvasElement {
  // num Worker não há document: a tela vira OffscreenCanvas (desenha igual)
  if (typeof document === "undefined") return new OffscreenCanvas(w, h) as unknown as HTMLCanvasElement;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

/** Contexto 2D. As telas auxiliares (lidas com getImageData) ficam na memória comum: ler da placa de vídeo trava a página. */
export function ctx2d(c: HTMLCanvasElement, leitura = true): CanvasRenderingContext2D {
  const x = c.getContext("2d", { willReadFrequently: leitura } as CanvasRenderingContext2DSettings);
  if (!x) throw new Error("Canvas indisponível");
  x.imageSmoothingEnabled = false;
  return x;
}

const hexRgb = (h: string) => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const;
};
const rgbHex = (r: number, g: number, b: number) =>
  "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");

/** Mistura duas cores (k = 0 dá a primeira, 1 dá a segunda). */
export function misturar(a: string, b: string, k: number) {
  const [r1, g1, b1] = hexRgb(a), [r2, g2, b2] = hexRgb(b);
  return rgbHex(r1 + (r2 - r1) * k, g1 + (g2 - g1) * k, b1 + (b2 - b1) * k);
}

/** Três tons de uma cor: luz (vem de cima à esquerda), base e sombra. */
export function tons(base: string): [string, string, string] {
  return [misturar(base, "#fff8e8", 0.28), base, misturar(base, "#0d1a33", 0.32)];
}

export const rgba = (hex: string, a: number) => {
  const [r, g, b] = hexRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
};

export function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Número pseudoaleatório estável a partir de inteiros (para texturas). */
export function ruido(x: number, y: number, s = 0) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

// ---------- Fonte 3x5 (desenho próprio) ----------
const FONTE: Record<string, string> = {
  A: "010101111101101", B: "110101110101110", C: "011100100100011", D: "110101101101110", E: "111100110100111",
  F: "111100110100100", J: "001001001101010", G: "011100101101011", H: "101101111101101", I: "111010010010111", L: "100100100100111",
  M: "101111111101101", N: "110101101101101", O: "010101101101010", P: "110101110100100", R: "110101110101101",
  S: "011100010001110", T: "111010010010010", U: "101101101101111", V: "101101101101010", "0": "111101101101111",
  "1": "010110010010111", "2": "110001010100111", "3": "110001010001110", "4": "101101111001001", "5": "111100110001110",
  "6": "011100111101111", "7": "111001010010010", "8": "111101111101111", "9": "111101111001110", ":": "000010000010000",
  " ": "000000000000000", "-": "000000111000000",
};

/** Escreve em pixels com a fonte 3x5. Devolve a largura usada. */
export function escrever(c: CanvasRenderingContext2D, texto: string, x: number, y: number, cor: string, escala = 1) {
  c.fillStyle = cor;
  let cx = x;
  for (const ch of texto.toUpperCase()) {
    const g = FONTE[ch] ?? FONTE[" "];
    for (let i = 0; i < 15; i++) if (g[i] === "1") c.fillRect(cx + (i % 3) * escala, y + Math.floor(i / 3) * escala, escala, escala);
    cx += 4 * escala;
  }
  return cx - x;
}

/** Contorno escuro de 1 px em volta de tudo que não é transparente (feito uma vez, na criação do sprite). */
export function contornar(c: CanvasRenderingContext2D, w: number, h: number, cor = "#16233a", ateLinha = h) {
  const img = c.getImageData(0, 0, w, h);
  const d = img.data;
  const [r, g, b] = hexRgb(cor);
  const opaco = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 40;
  const marcar: number[] = [];
  for (let y = 0; y < Math.min(h, ateLinha); y++) for (let x = 0; x < w; x++) {
    if (opaco(x, y)) continue;
    if (opaco(x - 1, y) || opaco(x + 1, y) || opaco(x, y - 1) || opaco(x, y + 1)) marcar.push((y * w + x) * 4);
  }
  for (const i of marcar) { d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255; }
  c.putImageData(img, 0, 0);
}

/** Pinta tudo abaixo de uma linha como "debaixo d'água": mistura com a cor da água e deixa translúcido. */
export function submergir(c: CanvasRenderingContext2D, w: number, h: number, linha: number, agua = "#2f8fd6") {
  const img = c.getImageData(0, 0, w, h);
  const d = img.data;
  const [ra, ga, ba] = hexRgb(agua);
  for (let y = linha; y < h; y++) {
    const fundo = Math.min(1, (y - linha) / 6);
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (d[i + 3] === 0) continue;
      const k = 0.5 + fundo * 0.3;
      d[i] = d[i] + (ra - d[i]) * k;
      d[i + 1] = d[i + 1] + (ga - d[i + 1]) * k;
      d[i + 2] = d[i + 2] + (ba - d[i + 2]) * k;
      d[i + 3] = Math.round(d[i + 3] * (0.75 - fundo * 0.45));
    }
  }
  c.putImageData(img, 0, 0);
}

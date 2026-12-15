/**
 * Cenário da Arena Petrovale em pixel art isométrica, desenhado a partir das fotos do espaço:
 * piscina coberta com treliça azul, colunas azuis, piso de pedra, cadeiras de bambu com almofada cinza,
 * tela escura no lado comprido, parede clara com a porta da recepção, bandeirinhas e o enrolador da capa.
 * Tudo que não se mexe é desenhado uma vez só, em camadas.
 */
import { ALT_PAREDE_B, ALT_TELA, ALT_TRELICA, FUNDO, FX, FY, H, iso, LARG_RAIA, LINHA_POSTES, piso, POOL, PORTA, POSTES_X, RAIAS, W } from "./geo";
import { ctx2d, escrever, misturar, novaTela, ruido, tons } from "./pixel";

export type Periodo = "manha" | "tarde" | "porDoSol" | "noite";
export function periodoDe(hora: number): Periodo {
  if (hora >= 6 && hora < 11) return "manha";
  if (hora >= 11 && hora < 16.5) return "tarde";
  if (hora >= 16.5 && hora < 18.6) return "porDoSol";
  return "noite";
}

export interface Prop { img: CanvasImageSource; dx: number; dy: number; chave: number; w?: number; h?: number }
export interface Assento { x: number; y: number }

export interface Cenario {
  fundo: HTMLCanvasElement;
  aguaBase: HTMLCanvasElement;
  causticas: HTMLCanvasElement[];
  reflexo: HTMLCanvasElement;
  aguaBox: { x: number; y: number; w: number; h: number };
  frente: HTMLCanvasElement;
  props: Prop[];
  assentos: Assento[];
  relogio: { x: number; y: number };
  porta: { x: number; y: number };
  cordas: Float32Array; // pares (x, y) na tela, por raia
  cordasPorRaia: number;
}

const COR = {
  pedra: ["#d8c6a2", "#cdb995", "#e0d1b3", "#c6b18c", "#d4c2a6", "#bfae90"],
  rejunte: "#9c8a6c",
  bordaAzul: "#2f7fc4",
  bordaAzulLuz: "#5aa3de",
  aguaRasa: "#56bdf0",
  aguaFunda: "#2b8fd6",
  faixa: "#1f62a8",
  azulejo: "#8fd0f2",
  tela: "#2a3038",
  telaFio: "#454e59",
  parede: "#e7e9ec",
  paredeSombra: "#d4d8de",
  azul: "#4a8fd0",
  azulEscuro: "#2f6fae",
  bambu: "#c8913f",
  almofada: "#8b90a1",
};

function ceuCores(p: Periodo): [string, string] {
  return p === "manha" ? ["#8fd3ff", "#e2f5ff"] : p === "tarde" ? ["#62bdf3", "#cdeeff"] : p === "porDoSol" ? ["#f08a5d", "#ffd39a"] : ["#0a1430", "#22325e"];
}

/** Céu atrás da tela e acima das paredes. Muda com o período do dia. */
/** Céu liso (para a arte 3D): só o degradê do período, sem nuvens de pixel. */
export function desenharCeuLiso(p: Periodo): HTMLCanvasElement {
  const c = novaTela(W, H);
  const x = ctx2d(c);
  const [a, b] = ceuCores(p);
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  return c;
}

export function desenharCeu(p: Periodo): HTMLCanvasElement {
  const c = novaTela(W, H);
  const x = ctx2d(c);
  const [a, b] = ceuCores(p);
  const g = x.createLinearGradient(0, 0, 0, 110);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  x.fillStyle = g;
  x.fillRect(0, 0, W, 120);
  // abaixo do horizonte: um tom fechado do céu, para a cena não ter "buraco" embaixo do piso
  x.fillStyle = p === "noite" ? "#16213f" : p === "porDoSol" ? "#c98a6a" : "#9cc3de";
  x.fillRect(0, 110, W, H - 110);
  if (p === "noite") {
    for (let i = 0; i < 60; i++) {
      const sx = Math.floor(ruido(i, 1) * W), sy = Math.floor(ruido(i, 2) * 90);
      x.fillStyle = ruido(i, 3) > 0.8 ? "#ffffff" : "#9fb3dd";
      x.fillRect(sx, sy, 1, 1);
    }
    x.fillStyle = "#f4f0d8"; x.fillRect(286, 16, 6, 6); x.fillRect(285, 17, 8, 4); x.fillStyle = "#22325e"; x.fillRect(289, 16, 4, 4); // lua
  } else {
    // nuvens em pixel
    const nuvem = (cx: number, cy: number, w: number) => {
      x.fillStyle = p === "porDoSol" ? "#ffe2c4" : "#ffffff";
      x.fillRect(cx, cy, w, 4); x.fillRect(cx + 3, cy - 3, w - 8, 3); x.fillRect(cx + 6, cy - 5, w - 16, 2);
      x.fillStyle = p === "porDoSol" ? "#f6b98d" : "#dbeefc"; x.fillRect(cx, cy + 3, w, 1);
    };
    nuvem(196, 40, 34); nuvem(262, 26, 26); nuvem(300, 56, 22);
    if (p === "porDoSol") { x.fillStyle = "#ffe08a"; x.fillRect(300, 70, 12, 6); x.fillRect(302, 68, 8, 10); }
  }
  return c;
}

/** Desenha um retângulo plano sobre uma parede, acompanhando a perspectiva. */
function naParede(c: CanvasRenderingContext2D, parede: "A" | "B", pos: number, altura: number, img: HTMLCanvasElement) {
  const P = parede === "A" ? iso(pos, 0) : iso(0, pos);
  c.save();
  c.setTransform(1, parede === "A" ? 0.5 : -0.5, 0, 1, Math.round(P.x), Math.round(P.y - altura));
  c.drawImage(img, 0, 0);
  c.restore();
}

function plano(w: number, h: number, pintar: (x: CanvasRenderingContext2D) => void) {
  const c = novaTela(w, h);
  pintar(ctx2d(c));
  return c;
}

/** Monta o cenário em passos, para não travar a página (veja montarCenarioAosPoucos). */
/** leve = só o que a arte 3D ainda usa (portas, assentos, relógio); pula a água em pixel, que a arte já traz. */
export function* passosCenario(leve = false): Generator<undefined, Cenario, undefined> {
  const fundo = novaTela(W, H);
  const f = ctx2d(fundo);

  yield;
  // ---------- Paredes ----------
  yield;
  // Parede A: tela escura no lado comprido (ao longo de y = 0)
  for (let col = OX(); col < OX() + FX * 8; col++) {
    if ((col - OX()) % 16 === 15) yield; // em fatias: no primeiro uso, milhares de pontos de 1 pixel pesam
    const base = Math.floor(iso(0, 0).y + (col - OX()) / 2);
    for (let h = 0; h < ALT_TELA; h++) {
      const y = base - h;
      const fio = (col + h * 2) % 6 === 0 || (col - h * 2 + 600) % 6 === 0;
      f.fillStyle = fio ? COR.telaFio : COR.tela;
      f.fillRect(col, y, 1, 1);
    }
    if ((col - OX()) % 24 === 0) { f.fillStyle = "#59636f"; f.fillRect(col, base - ALT_TELA, 1, ALT_TELA); }
    f.fillStyle = "#3a414b"; f.fillRect(col, base - 4, 1, 4);
    f.fillStyle = COR.azul; f.fillRect(col, base - ALT_TELA - 2, 1, 2);
  }
  yield;
  // Parede B: parede clara no lado curto (ao longo de x = 0)
  for (let col = OX() - FY * 8; col < OX(); col++) {
    const base = Math.floor(iso(0, 0).y + (OX() - col) / 2);
    f.fillStyle = COR.parede; f.fillRect(col, base - ALT_PAREDE_B, 1, ALT_PAREDE_B);
    if ((OX() - col) % 16 === 0) { f.fillStyle = COR.paredeSombra; f.fillRect(col, base - ALT_PAREDE_B, 1, ALT_PAREDE_B - 10); }
    f.fillStyle = COR.azul; f.fillRect(col, base - 10, 1, 6);
    f.fillStyle = COR.azulEscuro; f.fillRect(col, base - 4, 1, 4);
    f.fillStyle = "#c3c9d1"; f.fillRect(col, base - ALT_PAREDE_B, 1, 2);
  }
  yield;
  // quina
  f.fillStyle = "#b5bec9"; f.fillRect(OX() - 1, iso(0, 0).y - ALT_PAREDE_B, 2, ALT_PAREDE_B);

  yield;
  // Porta da recepção (o batente; a folha é desenhada a cada quadro)
  const porta = iso(0, PORTA.y + 0.8);
  naParede(f, "B", PORTA.y + 0.8, 31, plano(14, 31, (x) => {
    x.fillStyle = "#9aa6b4"; x.fillRect(0, 0, 14, 31);
    x.fillStyle = "#1d2836"; x.fillRect(1, 1, 12, 30);
    x.fillStyle = "#2c3a4c"; x.fillRect(1, 1, 12, 3);
  }));
  yield;
  // Placa da recepção acima da porta
  naParede(f, "B", PORTA.y + 1.2, 39, plano(20, 7, (x) => {
    x.fillStyle = COR.azulEscuro; x.fillRect(0, 0, 20, 7);
    escrever(x, "RECEP", 0.5 | 0, 1, "#ffffff");
  }));

  yield;
  // Logo da Arena em pixel art na parede clara
  naParede(f, "B", 9.6, 48, plano(44, 34, (x) => {
    x.fillStyle = "#ffffff"; x.fillRect(2, 0, 40, 34); x.fillRect(0, 2, 44, 30);
    x.fillStyle = COR.azul; x.fillRect(2, 0, 40, 1); x.fillRect(2, 33, 40, 1); x.fillRect(0, 2, 1, 30); x.fillRect(43, 2, 1, 30);
    // dois cartões inclinados
    for (let i = 0; i < 26; i++) { x.fillStyle = "#6fb3ea"; x.fillRect(7 + i, 8 - Math.floor(i / 6), 1, 15); }
    x.fillStyle = "#ffffff"; x.fillRect(9, 10, 28, 15);
    x.fillStyle = COR.azul; x.fillRect(9, 10, 28, 1); x.fillRect(9, 24, 28, 1); x.fillRect(9, 10, 1, 15); x.fillRect(36, 10, 1, 15);
    x.fillStyle = "#9fd6f7"; x.fillRect(10, 11, 26, 4);
    x.fillStyle = "#ffffff"; for (let i = 0; i < 6; i++) x.fillRect(12 + i * 4, 12, 2, 1);
    escrever(x, "ARENA", 13, 16, COR.azulEscuro);
    x.fillStyle = "#6b7a8c";
    escrever(x, "PETROVALE", 4, 27, "#6b7a8c");
  }));

  yield;
  // Relógio de parede (os ponteiros são desenhados a cada quadro)
  const relogioP = iso(0, 3.2);
  const relogio = { x: Math.round(relogioP.x + 5), y: Math.round(relogioP.y - 45 - 2.5) };
  naParede(f, "B", 3.8, 50, plano(11, 11, (x) => {
    const r = [[3, 0, 5], [1, 1, 9], [0, 3, 11]];
    x.fillStyle = "#2b3440";
    x.fillRect(3, 0, 5, 11); x.fillRect(1, 1, 9, 9); x.fillRect(0, 3, 11, 5);
    x.fillStyle = "#fbfbf6";
    x.fillRect(3, 1, 5, 9); x.fillRect(2, 2, 7, 7); x.fillRect(1, 3, 9, 5);
    x.fillStyle = "#2b3440"; x.fillRect(5, 1, 1, 1); x.fillRect(5, 9, 1, 1); x.fillRect(1, 5, 1, 1); x.fillRect(9, 5, 1, 1);
    void r;
  }));

  yield;
  // Placa "proibido correr" e boia salva-vidas
  naParede(f, "B", 2.4, 33, plano(9, 12, (x) => {
    x.fillStyle = "#ffffff"; x.fillRect(0, 0, 9, 12);
    x.fillStyle = "#e8573c"; x.fillRect(2, 1, 5, 1); x.fillRect(1, 2, 1, 5); x.fillRect(7, 2, 1, 5); x.fillRect(2, 7, 5, 1); x.fillRect(2, 2, 1, 1); x.fillRect(6, 6, 1, 1);
    x.fillStyle = "#1d2836"; x.fillRect(4, 2, 1, 1); x.fillRect(3, 3, 2, 2); x.fillRect(5, 4, 1, 1); x.fillRect(3, 5, 1, 1); x.fillRect(5, 5, 1, 1);
    x.fillStyle = "#e8573c"; x.fillRect(3, 3, 1, 1); x.fillRect(4, 4, 1, 1); x.fillRect(5, 5, 1, 1);
    escrever(x, "--", 1, 9, "#6b7a8c");
  }));
  naParede(f, "B", 11.3, 34, plano(11, 11, (x) => {
    for (let a = 0; a < 40; a++) {
      const ang = (a / 40) * Math.PI * 2;
      for (const rr of [3.6, 4.6]) {
        x.fillStyle = Math.floor(a / 5) % 2 ? "#e8573c" : "#ffffff";
        x.fillRect(Math.round(5 + Math.cos(ang) * rr), Math.round(5 + Math.sin(ang) * rr), 1, 1);
      }
    }
  }));

  yield;
  // Faixa da Arena na tela escura
  naParede(f, "A", 8.2, 33, plano(66, 11, (x) => {
    x.fillStyle = COR.azul; x.fillRect(0, 0, 66, 11);
    x.fillStyle = COR.azulEscuro; x.fillRect(0, 10, 66, 1);
    x.fillStyle = "#8ccff5"; x.fillRect(0, 0, 66, 1);
    escrever(x, "ARENA PETROVALE", 3, 3, "#ffffff");
  }));
  yield;
  // Tatames coloridos encostados na tela (amarelo, azul, vermelho)
  naParede(f, "A", 0.6, 14, plano(32, 13, (x) => {
    [["#f3c53a", 0], ["#3b6fd0", 10], ["#d9423a", 20]].forEach(([cor, dx]) => {
      const [l, b, s] = tons(cor as string);
      x.fillStyle = b; x.fillRect(dx as number, 1, 11, 12);
      x.fillStyle = l; x.fillRect(dx as number, 1, 11, 1); x.fillStyle = s; x.fillRect((dx as number) + 10, 1, 1, 12);
      x.fillStyle = b; x.fillRect((dx as number) + 3, 0, 2, 1); x.fillRect((dx as number) + 7, 0, 2, 1);
    });
  }));
  yield;
  // Pranchas e espaguetes no canto do fundo
  naParede(f, "A", 21.6, 16, plano(20, 16, (x) => {
    ["#e8573c", "#f3b546", "#4a8fd0", "#2bb3a3", "#7a5cc9", "#e8573c"].forEach((cor, i) => {
      const [l, b] = tons(cor);
      x.fillStyle = b; x.fillRect(i * 2, 2 + (i % 2), 2, 14 - (i % 2)); x.fillStyle = l; x.fillRect(i * 2, 2 + (i % 2), 1, 13);
    });
    ["#8ccff5", "#f3b546", "#2bb3a3"].forEach((cor, i) => {
      const [l, b, s] = tons(cor);
      x.fillStyle = b; x.fillRect(13, 2 + i * 5, 7, 4); x.fillStyle = l; x.fillRect(13, 2 + i * 5, 7, 1); x.fillStyle = s; x.fillRect(13, 5 + i * 5, 7, 1);
    });
  }));

  yield;
  // ---------- Piso de pedra (padrão de pedras irregulares) ----------
  const img = f.getImageData(0, 0, W, H);
  const d = img.data;
  const pedras = COR.pedra.map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
  const rej = [0x9c, 0x8a, 0x6c];
  const azul = [0x2f, 0x7f, 0xc4], azulLuz = [0x5a, 0xa3, 0xde];
  // Com a arte 3D o piso de pixel não aparece: pula. Sem ela, faz em fatias de linhas para a página não travar.
  for (let sy = 0; sy < (leve ? 0 : H); sy++) {
    if (sy % 16 === 15) yield;
    for (let sx = 0; sx < W; sx++) {
    const p = piso(sx + 0.5, sy + 0.5);
    if (p.x < 0 || p.y < 0 || p.x >= FX || p.y >= FY) continue;
    const i = (sy * W + sx) * 4;
    const dentro = p.x >= POOL.x0 && p.x < POOL.x1 && p.y >= POOL.y0 && p.y < POOL.y1;
    if (dentro) continue; // buraco da piscina fica transparente
    // borda azul da piscina
    const perto = p.x >= POOL.x0 - 0.28 && p.x < POOL.x1 + 0.28 && p.y >= POOL.y0 - 0.28 && p.y < POOL.y1 + 0.28;
    let cor: number[];
    if (perto) {
      const borda = p.x < POOL.x0 - 0.16 || p.x >= POOL.x1 + 0.16 || p.y < POOL.y0 - 0.16 || p.y >= POOL.y1 + 0.16;
      cor = borda ? azulLuz : azul;
    } else {
      const u = p.x * 1.7, v = p.y * 1.7;
      const cu = Math.floor(u), cv = Math.floor(v);
      let d1 = 9, d2 = 9, id = 0;
      for (let ou = -1; ou <= 1; ou++) for (let ov = -1; ov <= 1; ov++) {
        const gx = cu + ou, gy = cv + ov;
        const px = gx + 0.15 + ruido(gx, gy, 7) * 0.7, py = gy + 0.15 + ruido(gx, gy, 9) * 0.7;
        const dd = Math.hypot(u - px, (v - py) * 1.05);
        if (dd < d1) { d2 = d1; d1 = dd; id = Math.floor(ruido(gx, gy, 3) * pedras.length); } else if (dd < d2) d2 = dd;
      }
      if (d2 - d1 < 0.07) cor = rej;
      else {
        const base = pedras[id];
        const n = (ruido(sx, sy, 5) - 0.5) * 10;
        const sombra = d2 - d1 < 0.13 ? -10 : 0;
        cor = [base[0] + n + sombra, base[1] + n + sombra, base[2] + n + sombra];
      }
    }
    d[i] = cor[0]; d[i + 1] = cor[1]; d[i + 2] = cor[2]; d[i + 3] = 255;
    }
  }
  f.putImageData(img, 0, 0);

  yield;
  // Paredes internas da piscina (lados do fundo), por cima da água
  const A0 = iso(POOL.x0, POOL.y0);
  for (let col = A0.x; col < iso(POOL.x1, POOL.y0).x; col++) {
    const y = Math.floor(A0.y + (col - A0.x) / 2);
    for (let k = 0; k < FUNDO; k++) { f.fillStyle = (col + k) % 8 === 0 ? "#6db6e3" : k === 0 ? "#b9e4fa" : COR.azulejo; f.fillRect(col, y + k, 1, 1); }
  }
  for (let col = iso(POOL.x0, POOL.y1).x; col < A0.x; col++) {
    const y = Math.floor(A0.y + (A0.x - col) / 2);
    for (let k = 0; k < FUNDO; k++) { f.fillStyle = (col + k) % 8 === 0 ? "#5aa6d6" : k === 0 ? "#a6dbf6" : "#7cc2ea"; f.fillRect(col, y + k, 1, 1); }
  }
  yield;
  // luzes subaquáticas (acendem à noite)
  for (const x of [8, 13, 18]) { const p = iso(x, POOL.y0); f.fillStyle = "#dff6ff"; f.fillRect(p.x, p.y + 3, 2, 1); }

  yield;
  // Enrolador da capa da piscina, no lado curto
  for (let t = POOL.y0 + 0.2; t < POOL.y1 - 0.2; t += 0.05) {
    const p = iso(POOL.x0 - 0.75, t);
    f.fillStyle = "#2d6fb8"; f.fillRect(Math.round(p.x), Math.round(p.y) - 6, 1, 5);
    f.fillStyle = "#4f95d8"; f.fillRect(Math.round(p.x), Math.round(p.y) - 6, 1, 2);
    f.fillStyle = "#1f4f86"; f.fillRect(Math.round(p.x), Math.round(p.y) - 2, 1, 1);
  }
  for (const t of [POOL.y0 + 0.15, POOL.y1 - 0.15]) {
    const p = iso(POOL.x0 - 0.75, t);
    f.fillStyle = "#8b97a5"; f.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 8, 3, 8);
    f.fillStyle = "#c4ccd6"; f.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 8, 1, 8);
  }
  yield;
  // Escada de inox no canto da frente
  { const p = iso(POOL.x1 - 1.4, POOL.y1);
    f.fillStyle = "#c9d3de"; f.fillRect(p.x - 4, p.y - 8, 1, 10); f.fillRect(p.x + 2, p.y - 5, 1, 10);
    f.fillStyle = "#ffffff"; f.fillRect(p.x - 4, p.y - 9, 1, 1); f.fillRect(p.x + 2, p.y - 6, 1, 1); }

  yield;
  // ---------- Água ----------
  const topo = iso(POOL.x0, POOL.y0), esq = iso(POOL.x0, POOL.y1), dir = iso(POOL.x1, POOL.y0), baixo = iso(POOL.x1, POOL.y1);
  const aguaBox = { x: esq.x, y: topo.y + FUNDO, w: dir.x - esq.x, h: baixo.y - topo.y };
  const aguaBase = novaTela(aguaBox.w, aguaBox.h);
  const ab = ctx2d(aguaBase);
  const ai = ab.createImageData(aguaBox.w, aguaBox.h);
  const reflexo = novaTela(aguaBox.w, aguaBox.h);
  const rf = ctx2d(reflexo);
  const ri = rf.createImageData(aguaBox.w, aguaBox.h);
  const NC = 10;
  const caus = Array.from({ length: NC }, () => ab.createImageData(aguaBox.w, aguaBox.h));
  const rasa = [0x56, 0xbd, 0xf0], funda = [0x2b, 0x8f, 0xd6], faixa = [0x1f, 0x62, 0xa8];
  for (let y = 0; y < (leve ? 0 : aguaBox.h); y++) {
    if (y % 6 === 5) yield; // em fatias, para a página não travar
    for (let x = 0; x < aguaBox.w; x++) {
    const p = piso(aguaBox.x + x + 0.5, aguaBox.y + y + 0.5 - FUNDO);
    if (p.x < POOL.x0 || p.x >= POOL.x1 || p.y < POOL.y0 || p.y >= POOL.y1) continue;
    const i = (y * aguaBox.w + x) * 4;
    const k = Math.min(1, Math.max(0, (POOL.x1 - p.x) / (POOL.x1 - POOL.x0)) * 0.8 + Math.max(0, 1 - (p.y - POOL.y0) / 1.2) * 0.25);
    let c = [rasa[0] + (funda[0] - rasa[0]) * k, rasa[1] + (funda[1] - rasa[1]) * k, rasa[2] + (funda[2] - rasa[2]) * k];
    const azulejo = (p.x * 2) % 1 < 0.05 || (p.y * 2) % 1 < 0.05;
    if (azulejo) c = c.map((v) => v - 7);
    for (let r = 0; r < RAIAS; r++) {
      const meio = POOL.y0 + (r + 0.5) * LARG_RAIA;
      const naFaixa = Math.abs(p.y - meio) < 0.09 && p.x > POOL.x0 + 0.7 && p.x < POOL.x1 - 0.7;
      const naCruz = Math.abs(p.y - meio) < 0.35 && (Math.abs(p.x - (POOL.x0 + 0.75)) < 0.09 || Math.abs(p.x - (POOL.x1 - 0.75)) < 0.09);
      if (naFaixa || naCruz) c = [c[0] * 0.45 + faixa[0] * 0.55, c[1] * 0.45 + faixa[1] * 0.55, c[2] * 0.45 + faixa[2] * 0.55];
    }
    ai.data[i] = c[0]; ai.data[i + 1] = c[1]; ai.data[i + 2] = c[2]; ai.data[i + 3] = 255;
    // reflexo do céu perto da borda do fundo
    const ref = Math.max(0, 1 - (p.y - POOL.y0) / 2.2) * (0.55 + 0.45 * Math.sin(p.x * 3.1));
    ri.data[i] = 235; ri.data[i + 1] = 248; ri.data[i + 2] = 255; ri.data[i + 3] = Math.round(ref * 90);
    // cáusticas em ciclo de 10 quadros (fecham o laço sem salto)
    for (let q = 0; q < NC; q++) {
      const fase = (q / NC) * Math.PI * 2;
      const v = Math.sin(p.x * 4.6 + fase) + Math.sin(p.y * 5.3 - fase) + 0.8 * Math.sin((p.x * 0.8 + p.y) * 3.4 + 2 * fase);
      const a = Math.abs(v) < 0.16 ? 120 : Math.abs(v) < 0.3 ? 45 : 0;
      if (a) { const cd = caus[q].data; cd[i] = 225; cd[i + 1] = 247; cd[i + 2] = 255; cd[i + 3] = a; }
    }
    }
  }
  ab.putImageData(ai, 0, 0);
  rf.putImageData(ri, 0, 0);
  const causticas = caus.map((im) => { const c = novaTela(aguaBox.w, aguaBox.h); ctx2d(c).putImageData(im, 0, 0); return c; });

  yield;
  // Cordas das raias: pontos pré-calculados
  const pontos: number[] = [];
  let porRaia = 0;
  for (let k = 1; k < RAIAS; k++) {
    let n = 0;
    for (let x = POOL.x0 + 0.15; x < POOL.x1 - 0.1; x += 0.3) { const p = iso(x, POOL.y0 + k * LARG_RAIA); pontos.push(p.x, p.y + FUNDO - 1); n++; }
    porRaia = n;
  }

  yield;
  // ---------- Objetos que entram na ordem de profundidade ----------
  const props: Prop[] = [];
  const assentos: Assento[] = [];
  const addProp = (img: HTMLCanvasElement, px: number, py: number, ax: number, ay: number) => {
    const p = iso(px, py);
    props.push({ img, dx: Math.round(p.x - ax), dy: Math.round(p.y - ay), chave: px + py });
  };
  const cadeira = plano(16, 20, (x) => {
    const [bl, bb, bs] = tons(COR.bambu);
    const [al, ab2, as] = tons(COR.almofada);
    x.fillStyle = bs; x.fillRect(2, 11, 1, 9); x.fillRect(13, 11, 1, 9); x.fillRect(4, 6, 1, 14); x.fillRect(11, 6, 1, 14);
    x.fillStyle = bb; x.fillRect(3, 4, 1, 15); x.fillRect(12, 4, 1, 15); x.fillRect(1, 11, 14, 1); x.fillRect(1, 16, 14, 1);
    x.fillStyle = bl; x.fillRect(3, 3, 1, 1); x.fillRect(12, 3, 1, 1); x.fillRect(1, 10, 14, 1);
    x.fillStyle = "#8a3b22"; x.fillRect(3, 10, 1, 2); x.fillRect(12, 10, 1, 2); x.fillRect(1, 15, 1, 2); x.fillRect(14, 15, 1, 2);
    x.fillStyle = ab2; x.fillRect(4, 2, 8, 9); x.fillRect(3, 11, 10, 4);
    x.fillStyle = al; x.fillRect(4, 2, 8, 1); x.fillRect(4, 2, 1, 8); x.fillRect(3, 11, 10, 1);
    x.fillStyle = as; x.fillRect(11, 3, 1, 8); x.fillRect(3, 14, 10, 1);
    x.fillStyle = as; x.fillRect(6, 5, 1, 1); x.fillRect(9, 5, 1, 1); x.fillRect(6, 8, 1, 1); x.fillRect(9, 8, 1, 1);
  });
  const mesinha = plano(12, 9, (x) => {
    const [bl, bb, bs] = tons(COR.bambu);
    x.fillStyle = bb; x.fillRect(0, 2, 12, 2); x.fillStyle = bl; x.fillRect(0, 2, 12, 1);
    for (let i = 1; i < 12; i += 2) { x.fillStyle = bs; x.fillRect(i, 2, 1, 2); }
    x.fillStyle = bs; x.fillRect(1, 4, 1, 5); x.fillRect(10, 4, 1, 5); x.fillStyle = bb; x.fillRect(3, 4, 1, 4); x.fillRect(8, 4, 1, 4);
    x.fillStyle = "#8a3b22"; x.fillRect(1, 6, 10, 1);
  });
  for (let i = 0; i < 8; i++) {
    const cx = 6.4 + i * 1.85;
    addProp(cadeira, cx, 1.05, 8, 18);
    assentos.push({ x: cx, y: 1.12 });
    if (i % 2 === 1 && i < 7) addProp(mesinha, cx + 0.92, 2.25, 6, 8);
  }
  yield;
  // Colunas azuis com a base de concreto
  for (const x of POSTES_X) {
    const coluna = plano(10, ALT_TRELICA + 4, (c) => {
      c.fillStyle = "#9a9a94"; c.fillRect(0, ALT_TRELICA - 2, 10, 6); c.fillStyle = "#b8b8b0"; c.fillRect(0, ALT_TRELICA - 2, 10, 1);
      c.fillStyle = "#3f86c9"; c.fillRect(3, 0, 4, ALT_TRELICA - 1);
      c.fillStyle = "#79b8ec"; c.fillRect(3, 0, 1, ALT_TRELICA - 1);
      c.fillStyle = "#2a62a0"; c.fillRect(6, 0, 1, ALT_TRELICA - 1);
      c.fillStyle = "#e6e9ee"; c.fillRect(4, ALT_TRELICA - 28, 2, 6); // caixa de luz na coluna
    });
    addProp(coluna, x, LINHA_POSTES, 5, ALT_TRELICA + 1);
  }
  yield;
  // Cadeira do salva-vidas
  addProp(plano(14, 30, (c) => {
    c.fillStyle = "#e9eef3"; c.fillRect(1, 6, 2, 24); c.fillRect(11, 6, 2, 24);
    c.fillStyle = "#b9c4cf"; c.fillRect(2, 6, 1, 24); c.fillRect(12, 6, 1, 24);
    for (let k = 10; k < 30; k += 5) { c.fillStyle = "#cfd8e2"; c.fillRect(1, k, 12, 1); }
    c.fillStyle = COR.azul; c.fillRect(0, 4, 14, 3); c.fillRect(2, 0, 10, 5);
    c.fillStyle = "#8ccff5"; c.fillRect(2, 0, 10, 1);
    c.fillStyle = "#e8573c"; c.fillRect(4, 2, 6, 1);
  }), 22.7, 8.2, 7, 29);
  yield;
  // Chuveirinho
  addProp(plano(8, 28, (c) => {
    c.fillStyle = "#c9d3de"; c.fillRect(3, 2, 2, 26); c.fillStyle = "#ffffff"; c.fillRect(3, 2, 1, 26);
    c.fillStyle = "#c9d3de"; c.fillRect(3, 1, 5, 2); c.fillStyle = "#8b97a5"; c.fillRect(5, 3, 3, 1);
    c.fillStyle = "#9a9a94"; c.fillRect(1, 26, 6, 2);
  }), 23.1, 12.6, 4, 27);
  yield;
  // Plantas
  const planta = plano(14, 20, (c) => {
    c.fillStyle = "#7d5634"; c.fillRect(3, 13, 8, 7); c.fillStyle = "#a0714a"; c.fillRect(3, 13, 8, 1);
    const [fl, fb, fs] = tons("#2e9e5b");
    c.fillStyle = fb; c.fillRect(1, 4, 12, 9); c.fillRect(3, 1, 8, 4);
    c.fillStyle = fl; c.fillRect(3, 1, 3, 2); c.fillRect(1, 4, 3, 3); c.fillRect(6, 6, 2, 2);
    c.fillStyle = fs; c.fillRect(10, 6, 3, 6); c.fillRect(4, 11, 6, 2);
  });
  addProp(planta, 23.3, 0.7, 7, 19);
  addProp(planta, 0.8, 14.2, 7, 19);
  props.sort((a, b) => a.chave - b.chave);

  yield;
  // ---------- Camada da frente: telhado, treliça, bandeirinhas e refletores ----------
  const frente = novaTela(W, H);
  const fr = ctx2d(frente);
  const linhaTrelica = (x: number) => iso(x, LINHA_POSTES).y - ALT_TRELICA;
  for (let col = iso(0, LINHA_POSTES).x; col < iso(FX, LINHA_POSTES).x; col++) {
    const t = (col - iso(0, LINHA_POSTES).x) / 8;
    const base = Math.round(linhaTrelica(t));
    // beiral do telhado de metal (ondulado)
    for (let k = 1; k <= 14; k++) { fr.fillStyle = (col + k) % 4 < 2 ? "#8797a6" : "#6d7d8c"; fr.fillRect(col, base - 7 - k, 1, 1); }
    fr.fillStyle = "#56636f"; fr.fillRect(col, base - 7, 1, 1);
    // treliça: banzos e diagonais
    fr.fillStyle = "#4a8fd0"; fr.fillRect(col, base - 6, 1, 1); fr.fillRect(col, base, 1, 1);
    fr.fillStyle = "#7fbaf0"; fr.fillRect(col, base - 6, 1, 1);
    const fase = Math.floor(col) % 8;
    fr.fillStyle = "#3a7cbf"; fr.fillRect(col, base - 5 + (fase < 4 ? fase : 7 - fase) + (fase < 4 ? 0 : 0), 1, 1);
    // bandeirinhas
    const b = Math.floor(col / 5);
    const dentro = col % 5;
    if (dentro < 4) {
      fr.fillStyle = b % 2 ? "#1d3d5e" : "#2bb3a3";
      const h = 4 - Math.abs(dentro - 1.5) * 1.6;
      fr.fillRect(col, base + 1, 1, Math.max(1, Math.round(h)));
    }
  }
  for (const x of POSTES_X) { // refletores
    const p = iso(x, LINHA_POSTES);
    fr.fillStyle = "#2a2f36"; fr.fillRect(p.x - 3, p.y - ALT_TRELICA + 4, 6, 3);
    fr.fillStyle = "#e9edf2"; fr.fillRect(p.x - 2, p.y - ALT_TRELICA + 6, 4, 1);
  }

  return {
    fundo, aguaBase, causticas, reflexo, aguaBox, frente, props, assentos, relogio,
    porta: { x: porta.x, y: porta.y }, cordas: new Float32Array(pontos), cordasPorRaia: porRaia,
  };
}

function OX() { return iso(0, 0).x; }

/** Camadas de luz do período: uma multiplica (escurece e tinge) e outra soma (brilhos). */
export function montarLuz(p: Periodo): { multiplicar: HTMLCanvasElement | null; somar: HTMLCanvasElement | null } {
  const mult = novaTela(W, H), soma = novaTela(W, H);
  const m = ctx2d(mult), s = ctx2d(soma);
  m.imageSmoothingEnabled = true; s.imageSmoothingEnabled = true;
  const brilho = (cx: number, cy: number, rx: number, ry: number, cor: string, a: number) => {
    s.save(); s.translate(cx, cy); s.scale(1, ry / rx);
    const g = s.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, cor.replace("A", String(a))); g.addColorStop(1, cor.replace("A", "0"));
    s.fillStyle = g; s.fillRect(-rx, -rx, rx * 2, rx * 2); s.restore();
  };
  if (p === "noite") {
    m.fillStyle = "rgb(112,128,190)"; m.fillRect(0, 0, W, H);
    for (const x of POSTES_X) { const q = iso(x, LINHA_POSTES + 3); brilho(q.x, q.y, 70, 34, "rgba(255,236,180,A)", 0.32); }
    for (const x of [8, 13, 18]) { const q = iso(x, POOL.y0 + 1.2); brilho(q.x, q.y + FUNDO, 34, 16, "rgba(120,230,255,A)", 0.45); }
    const porta = iso(0.6, PORTA.y); brilho(porta.x, porta.y - 10, 26, 22, "rgba(255,220,160,A)", 0.25);
    return { multiplicar: mult, somar: soma };
  }
  if (p === "porDoSol") {
    m.fillStyle = "rgb(255,214,186)"; m.fillRect(0, 0, W, H);
    const a = iso(14, 13); brilho(a.x + 40, a.y, 160, 60, "rgba(255,170,90,A)", 0.22);
    return { multiplicar: mult, somar: soma };
  }
  // Dia: sombra suave do telhado no fundo e sol entrando pela lateral aberta.
  m.fillStyle = "#ffffff"; m.fillRect(0, 0, W, H);
  m.fillStyle = p === "manha" ? "rgb(222,228,240)" : "rgb(226,230,238)";
  m.beginPath();
  const a1 = iso(0, 0), a2 = iso(FX, 0), a3 = iso(FX, 2.9), a4 = iso(0, 2.9);
  m.moveTo(a1.x, a1.y - 60); m.lineTo(a2.x, a2.y - 60); m.lineTo(a3.x, a3.y); m.lineTo(a4.x, a4.y); m.closePath(); m.fill();
  const sol = p === "manha" ? "rgba(255,246,214,A)" : "rgba(255,252,236,A)";
  for (const [x, y] of [[9, 13], [16, 13.5], [22.5, 6]]) { const q = iso(x, y); brilho(q.x, q.y, 46, 16, sol, 0.22); }
  const ag = iso(13, 7.5); brilho(ag.x, ag.y + FUNDO, 90, 34, "rgba(200,245,255,A)", 0.12);
  return { multiplicar: mult, somar: soma };
}

void misturar;

/** Monta o cenário de uma vez (testes e prints). */
export function montarCenario(): Cenario {
  const g = passosCenario();
  let r = g.next();
  while (!r.done) r = g.next();
  return r.value;
}

/** Monta o cenário em fatias curtas, devolvendo a vez ao navegador entre elas. */
/**
 * Monta o cenário num Worker (fora da linha principal): no primeiro uso o desenho de pixel em canvas
 * chega a travar a página por 0,1–0,2 s no celular. Sem Worker/OffscreenCanvas, monta aos poucos aqui mesmo.
 */
export function montarCenarioFora(leve = false): Promise<Cenario> {
  if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") return montarCenarioAosPoucos(12, leve);
  return new Promise<Cenario>((ok) => {
    let feito = false;
    const aqui = () => { if (!feito) { feito = true; w?.terminate(); ok(montarCenarioAosPoucos(12, leve)); } };
    let w: Worker | null = null;
    try { w = new Worker(new URL("./cenarioTrabalho.ts", import.meta.url), { type: "module" }); } catch { aqui(); return; }
    const limite = setTimeout(aqui, 10000);
    w.onmessage = (e: MessageEvent<Cenario | null>) => { clearTimeout(limite); if (!e.data) { aqui(); return; } feito = true; w?.terminate(); ok(e.data); };
    w.onerror = () => { clearTimeout(limite); aqui(); };
    w.postMessage({ leve });
  });
}

export async function montarCenarioAosPoucos(fatiaMs = 25, leve = false): Promise<Cenario> {
  const g = passosCenario(leve);
  let inicio = performance.now();
  let r = g.next();
  while (!r.done) {
    if (performance.now() - inicio > fatiaMs) {
      await new Promise((ok) => setTimeout(ok, 0));
      inicio = performance.now();
    }
    r = g.next();
  }
  return r.value;
}

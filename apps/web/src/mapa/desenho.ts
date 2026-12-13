/**
 * Mapa da Arena inteira em pixel art isométrica (mesma régua da piscina: ladrilho de 16 x 8).
 * Cada sala mostra o próprio estado com objetos: papéis na mesa do Financeiro, prateleiras
 * esvaziando no Almoxarifado, luz de REC no Estúdio, bilhetes no quadro da equipe.
 * Só contagens entram aqui; nenhum nome é desenhado.
 */
import { escrever, misturar, ruido, tons } from "../piscina/pixel";
import type { Periodo } from "../piscina/cenario";
import { FX, FY, SALAS, type Mundo, type Sala } from "./salas";
import { VISUAL, type AgenteId } from "../jogo/personagens";
import type { EstadoVivo } from "../jogo/estadoAgente";

export const W = 300;
export const H = 184;
const OX = 118;
const OY = 36;

export const iso = (x: number, y: number) => ({ x: OX + (x - y) * 8, y: OY + (x + y) * 4 });

type Pt = { x: number; y: number };
type C = CanvasRenderingContext2D;

/** Preenche um polígono convexo linha a linha, sem serrilhado (pixels inteiros). */
function poli(c: C, pts: Pt[], cor: string) {
  c.fillStyle = cor;
  const ys = pts.map((p) => p.y);
  const y0 = Math.floor(Math.min(...ys)), y1 = Math.ceil(Math.max(...ys));
  for (let y = y0; y < y1; y++) {
    const yy = y + 0.5;
    let a = Infinity, b = -Infinity;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      if ((p.y <= yy && q.y > yy) || (q.y <= yy && p.y > yy)) {
        const x = p.x + ((yy - p.y) / (q.y - p.y)) * (q.x - p.x);
        a = Math.min(a, x); b = Math.max(b, x);
      }
    }
    if (b > a) c.fillRect(Math.round(a), y, Math.round(b) - Math.round(a), 1);
  }
}

const sobe = (p: Pt, h: number) => ({ x: p.x, y: p.y - h });

/** Bloco no piso: topo claro, face da esquerda (y1) na cor base, face da direita (x1) na sombra. */
function bloco(c: C, x0: number, y0: number, x1: number, y1: number, h: number, cor: string, z = 0) {
  const [luz, base, sombra] = tons(cor);
  const A = sobe(iso(x0, y0), z), B = sobe(iso(x1, y0), z), Cc = sobe(iso(x1, y1), z), D = sobe(iso(x0, y1), z);
  poli(c, [sobe(D, h), sobe(Cc, h), Cc, D], base);
  poli(c, [sobe(B, h), sobe(Cc, h), Cc, B], sombra);
  poli(c, [sobe(A, h), sobe(B, h), sobe(Cc, h), sobe(D, h)], luz);
}

/** Parede ao longo de y = y0 (lado "de trás à direita"). */
function paredeA(c: C, xa: number, xb: number, y: number, h: number, cor: string) {
  const a = iso(xa, y), b = iso(xb, y);
  poli(c, [sobe(a, h), sobe(b, h), b, a], cor);
  poli(c, [sobe(a, h + 1), sobe(b, h + 1), sobe(b, h), sobe(a, h)], misturar(cor, "#ffffff", 0.45));
}
/** Parede ao longo de x = x0 (lado "de trás à esquerda"), um tom mais escura. */
function paredeB(c: C, x: number, ya: number, yb: number, h: number, cor: string) {
  const a = iso(x, ya), b = iso(x, yb);
  poli(c, [sobe(a, h), sobe(b, h), b, a], misturar(cor, "#4a5872", 0.22));
  poli(c, [sobe(a, h + 1), sobe(b, h + 1), sobe(b, h), sobe(a, h)], misturar(cor, "#ffffff", 0.35));
}

/** Pessoa pequena (sem rosto, sem nome), com os pés em (x, y) no piso. */
function pessoa(c: C, x: number, y: number, roupa: string, pele: string, cabelo: string, passo = 0) {
  const p = iso(x, y);
  const px = Math.round(p.x) - 2, py = Math.round(p.y);
  c.fillStyle = "rgba(16,30,50,.25)"; c.fillRect(px, py - 1, 5, 2);
  c.fillStyle = "#2b3442"; c.fillRect(px + 1, py - 3, 1, 3 - passo); c.fillRect(px + 3, py - 3, 1, 2 + passo);
  const [luz, base] = tons(roupa);
  c.fillStyle = base; c.fillRect(px, py - 8, 5, 5);
  c.fillStyle = luz; c.fillRect(px, py - 8, 2, 5);
  c.fillStyle = pele; c.fillRect(px + 1, py - 11, 3, 3);
  c.fillStyle = cabelo; c.fillRect(px + 1, py - 12, 3, 1); c.fillRect(px + 1, py - 11, 1, 1);
}

const ROUPAS = ["#e2574c", "#f3b546", "#4a8fd0", "#5fbf7a", "#b07cd8", "#ef8fb3", "#5ec7c9"];
const PELES = ["#f1c9a5", "#d9a37a", "#a8714c", "#7b4b2f"];
const CABELOS = ["#2b1d14", "#5a3a22", "#c99a4b", "#1c1c22", "#8b8b8b"];

export interface Quadro {
  mundo: Mundo | null;
  periodo: Periodo;
  t: number; // segundos, para animar (0 com movimento reduzido)
  agentes?: Partial<Record<AgenteId, EstadoVivo>>;
  nivel?: number; // libera só enfeites
}

/** Enfeites liberados pelo nível da Arena (só visual). */
function enfeites(c: C, nivel: number, mes: number, t: number) {
  const CORES = ["#e2574c", "#f3b546", "#4a8fd0", "#5fbf7a", "#ef8fb3"];
  if (nivel >= 2) {
    // bandeirinhas atravessando a piscina
    for (const x of [9, 13]) {
      for (let k = 0; k <= 14; k++) {
        const y = 0.2 + (k / 14) * 7.6;
        const sag = Math.sin((k / 14) * Math.PI) * 4;
        const q = iso(x, y); const px = Math.round(q.x), py = Math.round(q.y - 26 + sag);
        c.fillStyle = "#6b5a46"; c.fillRect(px, py, 2, 1);
        if (k % 2 === 0) { c.fillStyle = CORES[(k / 2 + x) % CORES.length]; c.fillRect(px, py + 1, 3, 2); c.fillRect(px + 1, py + 3, 1, 1); }
      }
    }
  }
  if (nivel >= 3) {
    for (const [i, [x, y]] of ([[8.6, 5.9], [13.6, 2.4], [11.2, 6.1]] as const).entries()) {
      const q = iso(x, y); const px = Math.round(q.x) - 3, py = Math.round(q.y + Math.sin(t * 2 + i));
      c.fillStyle = CORES[i]; c.fillRect(px, py, 7, 1); c.fillRect(px, py + 2, 7, 1); c.fillRect(px - 1, py + 1, 2, 1); c.fillRect(px + 6, py + 1, 2, 1);
      c.fillStyle = "#ffffff"; c.fillRect(px + 2, py, 1, 1); c.fillRect(px + 4, py + 2, 1, 1);
    }
  }
  if (nivel >= 4) {
    for (const [x, y] of [[15.4, 12.4], [20.4, 12.4], [0.5, 7.5]] as const) {
      bloco(c, x - 0.25, y - 0.25, x + 0.25, y + 0.25, 3, "#c98a5e");
      const q = iso(x, y); c.fillStyle = "#3f8a4a"; c.fillRect(Math.round(q.x) - 3, Math.round(q.y) - 10, 7, 6); c.fillStyle = "#5fb36a"; c.fillRect(Math.round(q.x) - 1, Math.round(q.y) - 12, 3, 3);
    }
  }
  if (nivel >= 5) {
    const q = iso(7.2, 9.2); const px = Math.round(q.x), py = Math.round(q.y);
    if (mes === 12 || mes === 1) {
      // árvore de fim de ano na recepção
      c.fillStyle = "#6b4a2b"; c.fillRect(px - 1, py - 3, 2, 3);
      for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? "#2f7a3e" : "#3f8a4a"; c.fillRect(px - 6 + i, py - 5 - i * 2, 12 - i * 2, 2); }
      c.fillStyle = "#f3b546"; c.fillRect(px - 1, py - 18, 2, 2);
      for (let i = 0; i < 5; i++) { c.fillStyle = Math.sin(t * 3 + i) > 0 ? CORES[i] : "#2f7a3e"; c.fillRect(px - 4 + i * 2, py - 6 - (i % 3) * 3, 1, 1); }
    } else {
      // girassol num vaso
      bloco(c, 7, 9, 7.4, 9.4, 3, "#c98a5e");
      c.fillStyle = "#3f8a4a"; c.fillRect(px, py - 12, 1, 9);
      c.fillStyle = "#f3b546"; c.fillRect(px - 2, py - 16, 5, 5); c.fillStyle = "#6b4a2b"; c.fillRect(px - 1, py - 15, 3, 3);
    }
  }
  if (nivel >= 6) {
    for (let k = 0; k <= 10; k++) {
      const q = iso(16.4 + k * 0.45, 8.3); const px = Math.round(q.x), py = Math.round(q.y - 18 + Math.sin((k / 10) * Math.PI) * 3);
      c.fillStyle = "#6b5a46"; c.fillRect(px, py, 2, 1);
      if (k % 2 === 0) { c.fillStyle = Math.sin(t * 2 + k) > -0.5 ? "#ffe08a" : "#a8873a"; c.fillRect(px, py + 1, 2, 2); }
    }
  }
}

/** Onde cada agente fica no mapa (o Atendimento só aparece quando começar a trabalhar). */
export const POSTOS: Record<AgenteId, { sala: Sala["id"]; x: number; y: number }> = {
  gerente: { sala: "equipe", x: 1.6, y: 7.5 },
  publicacao: { sala: "equipe", x: 5.3, y: 7.6 },
  financeiro: { sala: "financeiro", x: 5.2, y: 12.2 },
  operacoes: { sala: "almoxarifado", x: 17.8, y: 2.6 },
  pesquisa: { sala: "estudio", x: 0.9, y: 3.4 },
  producao: { sala: "estudio", x: 4.7, y: 2.9 },
  atendimento: { sala: "recepcao", x: 11.6, y: 9.4 },
  nextfit: { sala: "recepcao", x: 8.2, y: 9.6 },
};

/** Personagem de um agente, com a marca do estado em cima: "!" esperando, "Z" descansando, "?" com erro. */
function agente(c: C, id: AgenteId, estado: EstadoVivo, t: number) {
  const v = VISUAL[id], p = POSTOS[id];
  const q = iso(p.x, p.y);
  const trabalhando = estado === "trabalhando";
  const sobeDesce = trabalhando ? Math.round(Math.sin(t * 6 + p.x) * 0.8) : 0;
  const x = Math.round(q.x) - 3, y = Math.round(q.y) + sobeDesce;
  const deitado = estado === "dormindo" || estado === "pausado";
  c.fillStyle = "rgba(16,30,50,.28)"; c.fillRect(x, y - 1, 7, 2);
  if (deitado) {
    // sentado e cochilando: corpo mais baixo, cabeça caída
    c.fillStyle = v.escura; c.fillRect(x, y - 6, 7, 5);
    c.fillStyle = v.cor; c.fillRect(x + 1, y - 6, 4, 4);
    c.fillStyle = v.pele; c.fillRect(x + 3, y - 9, 4, 3);
    c.fillStyle = v.cabelo; c.fillRect(x + 3, y - 10, 4, 1);
  } else {
    c.fillStyle = "#2b3442"; c.fillRect(x + 1, y - 4, 2, 4); c.fillRect(x + 4, y - 4, 2, 4);
    c.fillStyle = v.escura; c.fillRect(x, y - 10, 7, 6);
    c.fillStyle = v.cor; c.fillRect(x + 1, y - 10, 5, 5);
    c.fillStyle = v.pele; c.fillRect(x + 1, y - 14, 5, 4);
    c.fillStyle = v.cabelo; c.fillRect(x + 1, y - 15, 5, 2); c.fillRect(x + 1, y - 13, 1, 1);
    c.fillStyle = "#1d2633"; c.fillRect(x + 2, y - 12, 1, 1); c.fillRect(x + 4, y - 12, 1, 1);
    // objeto na mão (cor escura do agente com brilho quando trabalha)
    c.fillStyle = trabalhando && Math.sin(t * 8) > 0 ? "#fff8e8" : v.escura; c.fillRect(x + 6, y - 8, 2, 3);
  }
  const topo = y - (deitado ? 12 : 17);
  const marca = (cor: string, fundo: string, desenho: number[][]) => {
    const bx = x + 1, by = topo - 7 - (Math.sin(t * 2.5) > 0 ? 1 : 0);
    c.fillStyle = "#16233a"; c.fillRect(bx - 1, by - 1, 7, 8);
    c.fillStyle = fundo; c.fillRect(bx, by, 5, 6);
    c.fillStyle = cor; for (const [dx, dy] of desenho) c.fillRect(bx + dx, by + dy, 1, 1);
    c.fillStyle = "#16233a"; c.fillRect(bx + 2, by + 7, 1, 1);
  };
  if (estado === "esperando") marca("#16233a", "#f3b546", [[2, 1], [2, 2], [2, 3], [2, 5]]);
  else if (estado === "erro") marca("#ffffff", "#e2574c", [[1, 1], [2, 1], [3, 1], [3, 2], [2, 3], [2, 5]]);
  else if (deitado) {
    const k = Math.floor(t * 1.5) % 3;
    c.fillStyle = "#e8f1fa";
    const zx = x + 6 + k, zy = topo - 2 - k * 2;
    c.fillRect(zx, zy, 3, 1); c.fillRect(zx + 1, zy + 1, 1, 1); c.fillRect(zx, zy + 2, 3, 1);
  }
}

function ceu(c: C, p: Periodo) {
  const cores: Record<Periodo, [string, string, string]> = {
    manha: ["#8fd3ff", "#dff4ff", "#a9cf8a"],
    tarde: ["#5fb8ef", "#cdeeff", "#9cc77d"],
    porDoSol: ["#ef8a5f", "#ffd59c", "#a8a46a"],
    noite: ["#0a1430", "#22325e", "#2d4a3a"],
  };
  const [a, b, chao] = cores[p];
  const g = c.createLinearGradient(0, 0, 0, 70);
  g.addColorStop(0, a); g.addColorStop(1, b);
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  if (p === "noite") {
    for (let i = 0; i < 40; i++) { c.fillStyle = ruido(i, 9) > 0.8 ? "#fff" : "#9fb3dd"; c.fillRect(Math.floor(ruido(i, 1) * W), Math.floor(ruido(i, 2) * 46), 1, 1); }
    c.fillStyle = "#f4f0d8"; c.fillRect(270, 10, 6, 6); c.fillRect(269, 11, 8, 4); c.fillStyle = "#22325e"; c.fillRect(273, 10, 4, 4);
  } else {
    const nuvem = (x: number, y: number, w: number) => {
      c.fillStyle = p === "porDoSol" ? "#ffe2c4" : "#ffffff";
      c.fillRect(x, y, w, 4); c.fillRect(x + 3, y - 3, w - 8, 3); c.fillRect(x + 6, y - 5, w - 16, 2);
    };
    nuvem(14, 18, 30); nuvem(222, 12, 26); nuvem(258, 28, 22);
  }
  // terreno em volta do prédio: grama e calçada
  const m = 1.2;
  poli(c, [iso(-m, -m), iso(FX + m, -m), iso(FX + m, FY + m), iso(-m, FY + m)], chao);
  for (let i = 0; i < 70; i++) {
    const x = -m + ruido(i, 3) * (FX + 2 * m), y = -m + ruido(i, 4) * (FY + 2 * m);
    if (x > 0 && x < FX && y > 0 && y < FY) continue;
    const q = iso(x, y); c.fillStyle = misturar(chao, "#ffffff", 0.18); c.fillRect(Math.round(q.x), Math.round(q.y), 1, 1);
  }
  // calçada na frente da recepção
  poli(c, [iso(9, FY), iso(13, FY), iso(13, FY + m), iso(9, FY + m)], p === "noite" ? "#6e6a60" : "#d9d2c2");
}

function piso(c: C, s: Sala) {
  const [luz, , sombra] = tons(s.piso);
  for (let x = s.x0; x < s.x1; x++) for (let y = s.y0; y < s.y1; y++) {
    const k = ruido(x, y, 7);
    const cor = (x + y) % 2 ? s.piso : misturar(s.piso, luz, 0.35);
    poli(c, [iso(x, y), iso(x + 1, y), iso(x + 1, y + 1), iso(x, y + 1)], k > 0.85 ? misturar(cor, sombra, 0.18) : cor);
  }
}

function paredes(c: C, s: Sala) {
  const alta = 16, baixa = 6;
  const porta = (a: number, b: number) => [a, (a + b) / 2 - 0.9, (a + b) / 2 + 0.9, b];
  if (s.y0 === 0) paredeA(c, s.x0, s.x1, 0, alta, s.parede);
  else { const [a, p1, p2, b] = porta(s.x0, s.x1); paredeA(c, a, p1, s.y0, baixa, s.parede); paredeA(c, p2, b, s.y0, baixa, s.parede); }
  if (s.x0 === 0) paredeB(c, 0, s.y0, s.y1, alta, s.parede);
  else { const [a, p1, p2, b] = porta(s.y0, s.y1); paredeB(c, s.x0, a, p1, baixa, s.parede); paredeB(c, s.x0, p2, b, baixa, s.parede); }
}

// ---------- Salas ----------

function piscina(c: C, m: Mundo | null, t: number) {
  // janelas altas na parede do fundo
  for (let x = 7; x < 16; x += 2) { const a = iso(x, 0), b = iso(x + 1.2, 0); poli(c, [sobe(a, 13), sobe(b, 13), sobe(b, 6), sobe(a, 6)], "#9fd6f5"); }
  // borda e água
  bloco(c, 7.2, 1.2, 14.8, 6.8, 1, "#2f7fc4");
  const agua = [iso(7.6, 1.6), iso(14.4, 1.6), iso(14.4, 6.4), iso(7.6, 6.4)];
  poli(c, agua, "#3aa3e4");
  poli(c, [iso(7.6, 1.6), iso(14.4, 1.6), iso(14.4, 2.2), iso(7.6, 2.2)], "#2b8fd6");
  for (let r = 1; r < 5; r++) { const y = 1.6 + r * 0.96; const a = iso(7.8, y), b = iso(14.2, y); poli(c, [a, b, { x: b.x, y: b.y + 1 }, { x: a.x, y: a.y + 1 }], "#1f62a8"); }
  // brilho da água
  for (let i = 0; i < 26; i++) {
    const x = 7.8 + ruido(i, 11) * 6.4, y = 1.8 + ruido(i, 12) * 4.4;
    if (Math.sin(t * 2 + i) < 0.2) continue;
    const q = iso(x, y); c.fillStyle = "#bfe8ff"; c.fillRect(Math.round(q.x), Math.round(q.y), 2, 1);
  }
  // nadadores: um ponto por pessoa na água (até 15), sem nome
  const n = Math.min(m?.naAgua ?? 0, 15);
  for (let i = 0; i < n; i++) {
    const raia = i % 5, ida = raia % 2 === 0 ? 1 : -1;
    const base = ruido(i, 21) * 6;
    const x = 8 + (((base + ida * t * 0.45) % 6) + 6) % 6;
    const q = iso(x, 2.1 + raia * 0.96);
    const px = Math.round(q.x), py = Math.round(q.y + Math.sin(t * 3 + i) * 0.6);
    c.fillStyle = "#e8f7ff"; c.fillRect(px - 2, py + 1, 6, 1);
    c.fillStyle = PELES[i % PELES.length]; c.fillRect(px, py - 1, 3, 2);
    c.fillStyle = ROUPAS[(i * 3) % ROUPAS.length]; c.fillRect(px, py - 2, 3, 1);
  }
  // cadeiras de bambu na frente da piscina
  for (let x = 8; x < 15; x += 2.2) bloco(c, x, 7.1, x + 1, 7.6, 2, "#c8913f");
}

function recepcao(c: C, m: Mundo | null, t: number) {
  bloco(c, 8.5, 9.2, 12, 10, 7, "#a8743f");
  bloco(c, 8.4, 9.1, 12.1, 10.1, 1, "#e9d7b8", 7);
  pessoa(c, 10.2, 9.4, "#4a8fd0", PELES[1], CABELOS[0]); // atendente atrás do balcão
  // catraca
  bloco(c, 13.3, 10, 13.7, 10.4, 7, "#8b95a3");
  const g = iso(13.5, 10.2); c.fillStyle = "#d4dae2"; c.fillRect(Math.round(g.x) - 6, Math.round(g.y) - 5, 6, 1);
  if (m?.negadosRecentes) { c.fillStyle = Math.sin(t * 5) > 0 ? "#e2574c" : "#8e2b22"; c.fillRect(Math.round(g.x), Math.round(g.y) - 9, 2, 2); }
  else { c.fillStyle = "#5fbf7a"; c.fillRect(Math.round(g.x), Math.round(g.y) - 9, 2, 2); }
  // fila: uma pessoa por quem espera (até 6)
  const n = Math.min(m?.esperando ?? 0, 6);
  for (let i = 0; i < n; i++) pessoa(c, 14.2 + (i % 2) * 0.35, 10.7 + i * 0.7, ROUPAS[(i + 2) % ROUPAS.length], PELES[(i + 1) % PELES.length], CABELOS[i % CABELOS.length], Math.round(Math.sin(t * 2 + i)) & 1);
  // tapete da entrada
  poli(c, [iso(10, 12.3), iso(12, 12.3), iso(12, 13), iso(10, 13)], "#2f6fae");
  // vaso
  bloco(c, 6.5, 12, 7, 12.5, 3, "#c98a5e"); const v = iso(6.75, 12.25); c.fillStyle = "#4f9a5a"; c.fillRect(Math.round(v.x) - 3, Math.round(v.y) - 9, 6, 5);
  // sem leitura recente: placa "voltamos já" no balcão
  if (m && !m.leituraOk) {
    const p = iso(10.2, 9.6); const x = Math.round(p.x) - 24, y = Math.round(p.y) - 22;
    c.fillStyle = "#16233a"; c.fillRect(x - 1, y - 1, 49, 9);
    c.fillStyle = "#fff8e8"; c.fillRect(x, y, 47, 7);
    escrever(c, "VOLTAMOS JA", x + 2, y + 1, "#b23a24");
  }
}

function vestiario(c: C, m: Mundo | null, t: number) {
  for (let x = 16.4; x < 20.6; x += 0.8) bloco(c, x, 4.2, x + 0.7, 4.7, 12, "#5aa3de");
  bloco(c, 17, 6.2, 20, 6.7, 3, "#c8913f");
  bloco(c, 20.2, 7.2, 20.8, 7.8, 2, "#e7e9ec");
  if (m?.avisos) {
    const p = iso(18.5, 4.4); const x = Math.round(p.x) - 4, y = Math.round(p.y) - 24 + (Math.sin(t * 3) > 0 ? 0 : 1);
    c.fillStyle = "#16233a"; c.fillRect(x + 3, y - 1, 3, 1); c.fillRect(x + 1, y, 7, 1);
    c.fillStyle = "#f3b546"; c.fillRect(x + 2, y + 1, 5, 6); c.fillRect(x + 3, y, 3, 1); c.fillRect(x + 1, y + 4, 7, 3);
    c.fillStyle = "#16233a"; c.fillRect(x + 4, y + 2, 1, 3); c.fillRect(x + 4, y + 6, 1, 1);
  }
}

function almoxarifado(c: C, m: Mundo | null) {
  const total = Math.max(1, m?.estoque.total ?? 1);
  const cheio = m ? 1 - (m.estoque.baixo / total) : 1;
  const prateleira = (x0: number, x1: number) => {
    bloco(c, x0, 0.25, x1, 0.95, 18, "#7d8794");
    const caixas = Math.round(cheio * 6);
    for (let n = 0; n < 3; n++) for (let i = 0; i < 2; i++) {
      const slot = n * 2 + i;
      const a = iso(x0 + 0.2 + i * (x1 - x0) / 2, 0.95);
      const x = Math.round(a.x) + 1, y = Math.round(a.y) - 6 - n * 6;
      c.fillStyle = "#4b5563"; c.fillRect(x - 1, y + 4, 12, 1);
      if (slot < caixas) { c.fillStyle = ["#d99a4e", "#c8913f", "#e0b070"][slot % 3]; c.fillRect(x, y, 6, 4); c.fillStyle = "#f0d39c"; c.fillRect(x, y, 6, 1); }
    }
  };
  prateleira(16.4, 18.4); prateleira(18.7, 20.7);
  bloco(c, 18.6, 2.6, 19.6, 3.3, 3, "#c8913f"); bloco(c, 18.7, 2.7, 19.4, 3.2, 3, "#d99a4e", 3);
}

function financeiro(c: C, m: Mundo | null) {
  bloco(c, 1.8, 9.4, 4.6, 10.6, 6, "#7a5634");
  bloco(c, 2, 9.6, 2.5, 10, 6, "#2a3038", 6); // monitor
  const tela = iso(2.25, 10); c.fillStyle = "#8ccff5"; c.fillRect(Math.round(tela.x) - 2, Math.round(tela.y) - 11, 3, 4);
  // pilha de papéis: uma folha por mensagem esperando aprovação (até 10)
  const n = Math.min(m?.financeiro.pendentes ?? 0, 10);
  const p = iso(3.6, 10.1); const x = Math.round(p.x) - 3, y = Math.round(p.y) - 7;
  for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? "#f4f0e6" : "#ffffff"; c.fillRect(x, y - i * 2, 8, 2); c.fillStyle = "#c9c2b0"; c.fillRect(x, y - i * 2 + 1, 8, 1); }
  // aprovadas prontas: envelope verde
  if (m?.financeiro.aprovados) { const e = iso(4.2, 9.7); c.fillStyle = "#5fbf7a"; c.fillRect(Math.round(e.x), Math.round(e.y) - 9, 6, 4); c.fillStyle = "#e8fff0"; c.fillRect(Math.round(e.x) + 1, Math.round(e.y) - 8, 4, 1); }
  bloco(c, 2.6, 11, 3.3, 11.6, 3, "#4a8fd0"); // cadeira
  bloco(c, 0.4, 12, 0.9, 12.5, 3, "#c98a5e"); const v = iso(0.65, 12.25); c.fillStyle = "#4f9a5a"; c.fillRect(Math.round(v.x) - 3, Math.round(v.y) - 9, 6, 5);
}

function estudio(c: C, m: Mundo | null, t: number) {
  // fundo infinito amarelo na parede
  const a = iso(1.5, 0), b = iso(4.5, 0); poli(c, [sobe(a, 15), sobe(b, 15), b, a], "#f3b546");
  poli(c, [iso(1.5, 0), iso(4.5, 0), iso(4.5, 1.2), iso(1.5, 1.2)], "#f6c869");
  // tripé com celular e luz de anel
  const p = iso(3, 2.6); const x = Math.round(p.x), y = Math.round(p.y);
  c.fillStyle = "#2a3038"; c.fillRect(x, y - 14, 1, 14); c.fillRect(x - 3, y - 1, 7, 1);
  c.fillStyle = "#fff8e8"; c.fillRect(x - 4, y - 21, 9, 1); c.fillRect(x - 4, y - 14, 9, 1); c.fillRect(x - 5, y - 20, 1, 6); c.fillRect(x + 5, y - 20, 1, 6);
  c.fillStyle = "#16233a"; c.fillRect(x - 1, y - 19, 3, 5);
  // luz de REC quando tem pauta para gravar
  const rec = iso(3, 0); const rx = Math.round(rec.x) - 9, ry = Math.round(rec.y) - 22;
  c.fillStyle = "#16233a"; c.fillRect(rx - 1, ry - 1, 19, 7);
  const gravando = !!m?.conteudo.gravando;
  const aceso = gravando && Math.sin(t * 4) > -0.3;
  c.fillStyle = aceso ? "#ff4d3d" : "#5a2b28"; c.fillRect(rx + 1, ry + 1, 3, 3);
  escrever(c, "REC", rx + 5, ry, aceso ? "#ffd3cc" : "#6b7a8c");
  // rolos de vídeo na prateleira (até 4)
  const n = Math.min(m?.conteudo.videos ?? 0, 4);
  bloco(c, 0.3, 2.5, 0.9, 3.8, 6, "#5b4a3a");
  for (let i = 0; i < n; i++) { const q = iso(0.6, 2.7 + i * 0.32); c.fillStyle = "#2a3038"; c.fillRect(Math.round(q.x) - 1, Math.round(q.y) - 10, 4, 4); c.fillStyle = "#8b95a3"; c.fillRect(Math.round(q.x), Math.round(q.y) - 9, 2, 2); }
}

function equipe(c: C, m: Mundo | null) {
  // quadro de cortiça na parede da esquerda
  const a = iso(0, 4.6), b = iso(0, 7.4);
  poli(c, [sobe(a, 14), sobe(b, 14), sobe(b, 4), sobe(a, 4)], "#c69a63");
  const n = Math.min(m?.tarefas ?? 0, 12);
  for (let i = 0; i < n; i++) {
    const col = i % 4, lin = Math.floor(i / 4);
    const q = iso(0, 5 + col * 0.62);
    c.fillStyle = ["#f6e27a", "#f7a8c4", "#9fe0b0", "#a8d4f7"][i % 4];
    c.fillRect(Math.round(q.x) - 1, Math.round(q.y) - 12 + lin * 3, 3, 2);
  }
  // mesa e cadeiras
  bloco(c, 1.8, 5.3, 4.6, 6.7, 5, "#8a5a36");
  for (const [x, y] of [[2.2, 4.7], [3.6, 4.7], [2.2, 7], [3.6, 7]] as const) bloco(c, x, y, x + 0.5, y + 0.4, 3, "#4a8fd0");
  const cafe = iso(3.2, 6); c.fillStyle = "#ffffff"; c.fillRect(Math.round(cafe.x), Math.round(cafe.y) - 8, 2, 2);
}

function mural(c: C, m: Mundo | null, t: number) {
  // árvores e o mural no jardim
  const arvore = (x: number, y: number) => {
    const p = iso(x, y); const px = Math.round(p.x), py = Math.round(p.y);
    c.fillStyle = "#6b4a2b"; c.fillRect(px, py - 6, 2, 6);
    c.fillStyle = "#3f8a4a"; c.fillRect(px - 4, py - 14, 10, 8); c.fillStyle = "#5fb36a"; c.fillRect(px - 3, py - 15, 6, 4);
  };
  arvore(20.3, 8.6); arvore(16.8, 12.3);
  bloco(c, 17.4, 9.4, 20.2, 9.8, 15, "#7a5634");
  const n = Math.min(m?.missoes ?? 0, 10);
  for (let i = 0; i < n; i++) {
    const q = iso(17.7 + (i % 5) * 0.5, 9.8); const brilho = Math.sin(t * 2 + i) > 0.6;
    c.fillStyle = brilho ? "#fff3b0" : "#f3b546";
    const x = Math.round(q.x), y = Math.round(q.y) - 13 + Math.floor(i / 5) * 5;
    c.fillRect(x, y, 3, 3); c.fillRect(x + 1, y - 1, 1, 5); c.fillRect(x - 1, y + 1, 5, 1);
  }
  // caminho de pedras
  for (let i = 0; i < 5; i++) { const q = iso(18 + i * 0.5, 11.5 + i * 0.25); c.fillStyle = "#d9d2c2"; c.fillRect(Math.round(q.x) - 2, Math.round(q.y), 4, 2); }
}

const MOBILIA: Record<Sala["id"], (c: C, m: Mundo | null, t: number) => void> = {
  piscina, recepcao, vestiario, almoxarifado: (c, m) => almoxarifado(c, m), financeiro: (c, m) => financeiro(c, m),
  estudio, equipe: (c, m) => equipe(c, m), mural,
};

/** Desenha o mapa inteiro num contexto de W x H pixels. */
export function desenharMapa(c: C, q: Quadro) {
  c.imageSmoothingEnabled = false;
  ceu(c, q.periodo);
  for (const s of SALAS) piso(c, s);
  const ordem = [...SALAS].sort((a, b) => a.x0 + a.y0 - (b.x0 + b.y0));
  for (const s of ordem) {
    paredes(c, s);
    MOBILIA[s.id](c, q.mundo, q.t);
    for (const [id, estado] of Object.entries(q.agentes ?? {}) as [AgenteId, EstadoVivo][]) {
      if (estado !== "futuro" && POSTOS[id]?.sala === s.id) agente(c, id, estado, q.t);
    }
  }
  enfeites(c, q.nivel ?? 1, q.mundo ? Number(new Date(q.mundo.agora).toISOString().slice(5, 7)) : new Date().getMonth() + 1, q.t);
  if (q.periodo === "noite") {
    c.fillStyle = "rgba(10,20,60,.32)"; c.fillRect(0, 0, W, H);
    // luzes acesas
    for (const [x, y] of [[11, 4], [11, 10.5], [3, 6], [3, 10]] as const) {
      const p = iso(x, y); const g = c.createRadialGradient(p.x, p.y - 4, 1, p.x, p.y - 4, 30);
      g.addColorStop(0, "rgba(255,220,150,.28)"); g.addColorStop(1, "rgba(255,220,150,0)");
      c.fillStyle = g; c.fillRect(p.x - 30, p.y - 34, 60, 60);
    }
  } else if (q.periodo === "porDoSol") {
    c.fillStyle = "rgba(240,120,60,.12)"; c.fillRect(0, 0, W, H);
  }
}

/** Ponto da sala na tela (em % do mapa), onde fica o botão dela. */
export function ancora(s: Sala) {
  // um pouco para o fundo da sala, para o selo não cobrir quem está trabalhando nela
  const p = iso(s.x0 + (s.x1 - s.x0) * 0.32, s.y0 + (s.y1 - s.y0) * 0.32);
  return { left: (p.x / W) * 100, top: ((p.y - 4) / H) * 100 };
}

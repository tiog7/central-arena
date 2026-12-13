/** Geometria da cena isométrica (2:1). Unidade do piso = 1 ladrilho de 16 x 8 pixels. */
export const W = 344;
export const H = 232;
export const FX = 24; // comprimento do piso (eixo x, desce para a direita)
export const FY = 15; // largura do piso (eixo y, desce para a esquerda)
export const OX = 136;
export const OY = 72;
export const ALT_PAREDE_B = 58; // parede clara (lado curto, com a porta e o logo)
export const ALT_TELA = 42; // tela escura (lado comprido, atrás das cadeiras)
export const ALT_TRELICA = 74;
export const FUNDO = 5; // a água fica 5 px abaixo da borda

export const POOL = { x0: 5, x1: 21, y0: 4, y1: 11 };
export const RAIAS = 5;
export const LARG_RAIA = (POOL.y1 - POOL.y0) / RAIAS;
export const PORTA = { x: 0.25, y: 12.6 };
export const CORREDOR_X = 1.7;
export const CORREDOR_FRENTE_Y = 12.3;
export const BORDA_FRENTE_Y = 11.55;
export const LINHA_POSTES = 3.35;
export const POSTES_X = [6, 13, 20];

export const iso = (x: number, y: number) => ({ x: OX + (x - y) * 8, y: OY + (x + y) * 4 });
/** Inverso: ponto da tela para o piso. */
export const piso = (sx: number, sy: number) => {
  const a = (sx - OX) / 8, b = (sy - OY) / 4;
  return { x: (a + b) / 2, y: (b - a) / 2 };
};
export const naPiscina = (x: number, y: number) => x >= POOL.x0 && x < POOL.x1 && y >= POOL.y0 && y < POOL.y1;

import { FUNCIONAMENTO, INTERVALOS } from "./config";

/** Hora local da Arena (0 a 23). */
export const horaLocal = (agora: Date) => (agora.getUTCHours() + 24 - 3) % 24;

export const arenaAberta = (agora: Date) => {
  const h = horaLocal(agora);
  return h >= FUNCIONAMENTO.abre && h < FUNCIONAMENTO.fecha;
};

/** Minutos até a próxima leitura. Depois de falhas, espera menos para tentar recuperar logo. */
export function proximaLeituraMin(agora: Date, falhasSeguidas: number): number {
  if (falhasSeguidas > 0) return Math.min(2 ** (falhasSeguidas - 1), arenaAberta(agora) ? INTERVALOS.abertoMin : INTERVALOS.fechadoMin);
  return arenaAberta(agora) ? INTERVALOS.abertoMin : INTERVALOS.fechadoMin;
}

/** Repete uma tarefa até dar certo, com espera crescente. */
export async function comTentativas<T>(tarefa: () => Promise<T>, tentativas = INTERVALOS.maxTentativas, esperaMs = 2000): Promise<T> {
  let ultimo: unknown;
  for (let i = 0; i < tentativas; i++) {
    try {
      return await tarefa();
    } catch (e) {
      ultimo = e;
      if (i < tentativas - 1) await new Promise((r) => setTimeout(r, esperaMs * 2 ** i));
    }
  }
  throw ultimo;
}

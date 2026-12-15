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

/** Espera depois de erros seguidos: 1, 2, 4 e 8 minutos. */
export const esperaAposFalhasMin = (falhas: number) => Math.min(2 ** Math.max(0, falhas - 1), INTERVALOS.maxEsperaFalhaMin);

/** Intervalo de uma fonte agora, em ms (com a Arena fechada, no mínimo o intervalo de fechado; com lentidão, no mínimo o piso). */
export function intervaloMs(r: { intervaloMin: number }, agora: Date, pisoMin = 0): number {
  const base = arenaAberta(agora) ? r.intervaloMin : Math.max(r.intervaloMin, INTERVALOS.fechadoMin);
  return Math.max(base, pisoMin) * 60_000;
}

/** Quanto falta (ms) até a próxima fonte vencer. */
export function msAteProxima<T extends string>(rotas: { fonte: T; intervaloMin: number }[], ultimaOk: Partial<Record<T, Date>>, agora: Date, pisoMin = 0): number {
  return Math.max(0, Math.min(...rotas.map((r) => {
    const ult = ultimaOk[r.fonte];
    return ult ? ult.getTime() + intervaloMs(r, agora, pisoMin) - agora.getTime() : 0;
  })));
}

/** Repete uma tarefa até dar certo, com espera crescente. */
export async function comTentativas<T>(tarefa: () => Promise<T>, tentativas = INTERVALOS.maxTentativas, esperaMs = 2000): Promise<T> {
  let ultimo: unknown;
  for (let i = 0; i < tentativas; i++) {
    try {
      return await tarefa();
    } catch (e) {
      // Login que precisa de uma pessoa não se resolve tentando de novo.
      if (e instanceof Error && e.name === "LoginManual") throw e;
      ultimo = e;
      if (i < tentativas - 1) await new Promise((r) => setTimeout(r, esperaMs * 2 ** i));
    }
  }
  throw ultimo;
}

/** Quais fontes já passaram do seu intervalo desde a última leitura bem-sucedida (ou falharam da última vez). */
export function fontesVencidas<T extends string>(
  rotas: { fonte: T; intervaloMin: number }[],
  ultimaOk: Partial<Record<T, Date>>,
  agora: Date,
  pisoMin = 0,
): T[] {
  return rotas
    .filter((r) => {
      const ult = ultimaOk[r.fonte];
      if (!ult) return true;
      return agora.getTime() - ult.getTime() >= intervaloMs(r, agora, pisoMin) - 2_000;
    })
    .map((r) => r.fonte);
}

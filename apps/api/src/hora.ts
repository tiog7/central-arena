/** Horário da Arena: tudo é calculado em America/Sao_Paulo, não no fuso do servidor. */
export const FUSO = "America/Sao_Paulo";

const fmtData = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" });
const fmtOffset = new Intl.DateTimeFormat("en-US", { timeZone: FUSO, timeZoneName: "longOffset" });
const fmtHora = new Intl.DateTimeFormat("en-GB", { timeZone: FUSO, hour: "2-digit", hourCycle: "h23" });

/** "aaaa-mm-dd" do dia na Arena. */
export const dataLocal = (d: Date) => fmtData.format(d);

/** Diferença do fuso da Arena para UTC, em minutos (ex.: -180). */
export function offsetMin(d: Date): number {
  const nome = fmtOffset.formatToParts(d).find((p) => p.type === "timeZoneName")?.value ?? "GMT-03:00";
  const m = nome.match(/GMT([+-])(\d{2}):?(\d{2})?/);
  if (!m) return 0;
  return (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] ?? 0));
}

/** Início e fim (exclusivo) de um dia da Arena. Sem dia, usa hoje. */
export function diaArena(dia?: string, agora = new Date()) {
  const base = dia ?? dataLocal(agora);
  const meiaNoiteUtc = new Date(`${base}T00:00:00Z`);
  const inicio = new Date(meiaNoiteUtc.getTime() - offsetMin(meiaNoiteUtc) * 60_000);
  const amanha = new Date(meiaNoiteUtc.getTime() + 86400_000);
  const fim = new Date(amanha.getTime() - offsetMin(amanha) * 60_000);
  return { dia: base, inicio, fim };
}

/** Hora (0 a 23) no horário da Arena. */
export const horaLocal = (d: Date) => Number(fmtHora.format(d));

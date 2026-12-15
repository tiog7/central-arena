/** Ferramentas comuns dos agentes: horário de São Paulo, dinheiro e nomes. */

export const FUSO = "America/Sao_Paulo";
const fmtData = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" });
const fmtHora = new Intl.DateTimeFormat("en-GB", { timeZone: FUSO, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const fmtDiaBr = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit" });
const fmtSemana = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, weekday: "long", day: "2-digit", month: "2-digit" });

/** "aaaa-mm-dd" na Arena. */
export const dataLocal = (d: Date) => fmtData.format(d);
/** Hora e minuto na Arena. */
export const horaLocal = (d: Date) => {
  const [h, m] = fmtHora.format(d).split(":").map(Number);
  return { h, m };
};
export const diaBr = (d: Date) => fmtDiaBr.format(d);
export const diaSemanaBr = (d: Date) => fmtSemana.format(d);
export const horaBr = (d: Date) => fmtHora.format(d);

export const reais = (centavos: number) =>
  (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }).replace(/\u00a0/g, " ");

const semAcento = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
export const ehJiuJitsu = (s?: string | null) => !!s && /jiu|jitsu|bjj/.test(semAcento(s));

const TITULOS = /^(dona|seu|sr\.?|sra\.?|dr\.?|dra\.?)$/i;
/** Como chamar a pessoa: "Carla", "Dona Marta". */
export function primeiroNome(nome: string) {
  const p = nome.trim().split(/\s+/);
  if (p.length > 1 && TITULOS.test(p[0])) return `${p[0]} ${p[1]}`;
  return p[0] ?? nome;
}

/** Dias inteiros entre duas datas no calendário da Arena (b - a). */
export function diasEntre(a: Date, b: Date) {
  const da = Date.parse(`${dataLocal(a)}T00:00:00Z`), db = Date.parse(`${dataLocal(b)}T00:00:00Z`);
  return Math.round((db - da) / 86400_000);
}

/** Semana ISO ("2026-W50") de uma data, para avisos semanais. */
export function semanaIso(d: Date) {
  const [a, m, dia] = dataLocal(d).split("-").map(Number);
  const t = new Date(Date.UTC(a, m - 1, dia));
  const dow = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dow);
  const inicio = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const n = Math.ceil(((t.getTime() - inicio.getTime()) / 86400_000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(n).padStart(2, "0")}`;
}

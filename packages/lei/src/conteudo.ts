/**
 * Regras da fábrica de conteúdo compartilhadas pela API, pelos agentes e pelo app:
 * frequência de posts, assuntos e os horários do calendário.
 * Só o Fabiano muda estes ajustes (o agente de Publicação nunca muda a frequência sozinho).
 */

export type Formato = "reel" | "story" | "post";
export const FORMATOS: Formato[] = ["reel", "post", "story"];
export const NOME_FORMATO: Record<Formato, string> = { reel: "Reel", post: "Post", story: "Story" };

export interface ConfigConteudo {
  /** Quantos de cada formato por semana. */
  porSemana: Record<Formato, number>;
  /** Dias da semana em que pode haver post (0 = domingo … 6 = sábado). */
  dias: number[];
  /** Horário de postar, "hh:mm" em São Paulo. */
  horario: string;
  /** Assuntos com peso (quanto maior, mais vezes aparece nas pautas). */
  assuntos: { nome: string; peso: number }[];
}

export const CONFIG_CONTEUDO_PADRAO: ConfigConteudo = {
  porSemana: { reel: 3, post: 1, story: 4 },
  dias: [1, 2, 3, 4, 5, 6],
  horario: "18:30",
  assuntos: [
    { nome: "Dicas de técnica de nado", peso: 3 },
    { nome: "Hidroginástica e saúde", peso: 3 },
    { nome: "Natação infantil", peso: 2 },
    { nome: "Bastidores da Arena", peso: 2 },
    { nome: "Segurança na água", peso: 1 },
    { nome: "Conquistas dos alunos (com autorização)", peso: 1 },
  ],
};

/** Confere e limpa um ajuste vindo do app. Devolve a lista de problemas (vazia se estiver tudo certo). */
export function validarConfigConteudo(x: unknown): { config: ConfigConteudo | null; problemas: string[] } {
  const p: string[] = [];
  const c = x as Partial<ConfigConteudo> | null;
  if (!c || typeof c !== "object") return { config: null, problemas: ["Ajuste vazio."] };
  const porSemana = {} as Record<Formato, number>;
  for (const f of FORMATOS) {
    const n = Number(c.porSemana?.[f]);
    if (!Number.isInteger(n) || n < 0 || n > 14) p.push(`${NOME_FORMATO[f]}: de 0 a 14 por semana.`);
    porSemana[f] = n;
  }
  const dias = [...new Set((c.dias ?? []).map(Number))].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort();
  if (!dias.length) p.push("Escolha pelo menos um dia da semana.");
  const horario = String(c.horario ?? "");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(horario)) p.push("Horário no formato hh:mm.");
  const assuntos = (c.assuntos ?? [])
    .map((a) => ({ nome: String(a?.nome ?? "").trim().slice(0, 80), peso: Math.round(Number(a?.peso)) }))
    .filter((a) => a.nome);
  if (!assuntos.length) p.push("Cadastre pelo menos um assunto.");
  if (assuntos.some((a) => !(a.peso >= 1 && a.peso <= 5))) p.push("O peso de cada assunto vai de 1 a 5.");
  if (assuntos.length > 20) p.push("No máximo 20 assuntos.");
  return p.length ? { config: null, problemas: p } : { config: { porSemana, dias, horario, assuntos }, problemas: [] };
}

/** "aaaa-mm-dd" em São Paulo. */
const diaSP = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d);

export interface Vaga { formato: Formato; quando: Date }

/**
 * Horários do calendário entre `de` e `ate`: espalha cada formato pelos dias permitidos de cada semana,
 * do mais importante (reel) para o menos. Story pode dividir o dia com reel ou post; reel e post não.
 */
export function vagasDoCalendario(config: ConfigConteudo, de: Date, ate: Date): Vaga[] {
  const out: Vaga[] = [];
  // Começa na segunda-feira da semana de `de`.
  const ini = new Date(`${diaSP(de)}T12:00:00-03:00`);
  ini.setUTCDate(ini.getUTCDate() - ((ini.getUTCDay() + 6) % 7));
  for (let semana = new Date(ini); semana <= ate; semana.setUTCDate(semana.getUTCDate() + 7)) {
    const diasDaSemana = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(semana); d.setUTCDate(d.getUTCDate() + i); return d;
    }).filter((d) => config.dias.includes(d.getUTCDay()));
    if (!diasDaSemana.length) continue;
    const ocupado = new Set<number>();
    for (const f of FORMATOS) {
      const n = Math.min(config.porSemana[f], f === "story" ? diasDaSemana.length * 2 : diasDaSemana.length);
      for (let i = 0; i < n; i++) {
        // posições espalhadas pela semana
        let idx = Math.floor(((i + 0.5) * diasDaSemana.length) / n) % diasDaSemana.length;
        if (f !== "story") { let tentativas = 0; while (ocupado.has(idx) && tentativas++ < diasDaSemana.length) idx = (idx + 1) % diasDaSemana.length; ocupado.add(idx); }
        const [h, m] = config.horario.split(":").map(Number);
        // story sai mais cedo para não competir com o reel do dia
        const hh = f === "story" ? Math.max(7, h - 6 + (i >= diasDaSemana.length ? 3 : 0)) : h;
        const quando = new Date(`${diaSP(diasDaSemana[idx])}T${String(hh).padStart(2, "0")}:${String(m).padStart(2, "0")}:00-03:00`);
        if (quando >= de && quando <= ate) out.push({ formato: f, quando });
      }
    }
  }
  return out.sort((a, b) => a.quando.getTime() - b.quando.getTime());
}

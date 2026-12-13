import { dataLocal, horaLocal } from "./comum";

/**
 * Quando cada rotina dos agentes roda. A última execução fica no banco (tabela Execucao),
 * então um reinício do servidor não repete nem pula nada.
 */

export type Rotina =
  | "operacoes:rodada" | "financeiro:rodada" | "gerente:recados" | "gerente:prazos" | "gerente:resumo-manha" | "gerente:resumo-noite"
  | "pesquisa:semanal" | "producao:roteiros" | "producao:edicao" | "publicacao:agenda";
export const ROTINAS: Rotina[] = [
  "operacoes:rodada", "financeiro:rodada", "gerente:recados", "gerente:prazos", "gerente:resumo-manha", "gerente:resumo-noite",
  "pesquisa:semanal", "producao:roteiros", "producao:edicao", "publicacao:agenda",
];
export const agenteDa = (r: Rotina) => r.split(":")[0] as "operacoes" | "financeiro" | "gerente" | "pesquisa" | "producao" | "publicacao";

/** Data/hora de hoje às hh:00 em São Paulo. */
const hojeAs = (agora: Date, h: number) => new Date(`${dataLocal(agora)}T${String(h).padStart(2, "0")}:00:00-03:00`);

export function devidas(args: {
  ultimas: Partial<Record<Rotina, Date>>;
  agora: Date;
  /** Fim da última leitura de mensalidades com sucesso. */
  leituraMensalidades: Date | null;
}): Rotina[] {
  const { ultimas, agora } = args;
  const { h } = horaLocal(agora);
  const desde = (r: Rotina) => (ultimas[r] ? agora.getTime() - ultimas[r]!.getTime() : Infinity);
  const out: Rotina[] = [];

  if (desde("operacoes:rodada") >= 5 * 60_000 - 5_000) out.push("operacoes:rodada");

  const fin = ultimas["financeiro:rodada"];
  const manha = hojeAs(agora, 8);
  const novaLeitura = !!args.leituraMensalidades && (!fin || args.leituraMensalidades > fin);
  const rodadaDaManha = agora >= manha && (!fin || fin < manha);
  if (rodadaDaManha || (novaLeitura && h >= 7 && h < 22)) out.push("financeiro:rodada");

  if (desde("gerente:recados") >= 55_000) out.push("gerente:recados");
  if (h >= 7 && h < 21 && desde("gerente:prazos") >= 30 * 60_000 - 5_000) out.push("gerente:prazos");

  // Resumos: só na janela certa; se o servidor ficou fora, não manda resumo da manhã à tarde.
  const r7 = hojeAs(agora, 7), r21 = hojeAs(agora, 21);
  const um = ultimas["gerente:resumo-manha"], dois = ultimas["gerente:resumo-noite"];
  if (h >= 7 && h < 11 && (!um || um < r7)) out.push("gerente:resumo-manha");
  if (h >= 21 && (!dois || dois < r21)) out.push("gerente:resumo-noite");

  // Fábrica de conteúdo: pesquisa toda segunda a partir das 8h (ou assim que o servidor voltar na semana).
  const segunda8 = hojeAs(agora, 8);
  segunda8.setUTCDate(segunda8.getUTCDate() - ((segunda8.getUTCDay() + 6) % 7));
  const pq = ultimas["pesquisa:semanal"];
  if (agora >= segunda8 && h >= 8 && h < 20 && (!pq || pq < segunda8)) out.push("pesquisa:semanal");
  if (desde("producao:roteiros") >= 55_000) out.push("producao:roteiros");
  if (desde("producao:edicao") >= 25_000) out.push("producao:edicao");
  if (desde("publicacao:agenda") >= 5 * 60_000 - 5_000) out.push("publicacao:agenda");
  return out;
}

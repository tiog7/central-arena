import type { Prisma } from "@prisma/client";

/**
 * Regra do Fabiano (14/12/2026): só contam alunos ativos.
 * - Mensalidade em aberto de aluno inativo no Next Fit fica fora.
 * - Mensalidade em aberto vencida há mais de 30 dias fica fora.
 * O que já foi recebido continua contando (é dinheiro que entrou). Nada é apagado: só deixa de ser considerado.
 * Toda tela, conta e agente usa esta regra, daqui (um lugar só).
 */
export const DIAS_EM_ABERTO_MAX = 30;
const DIA = 86_400_000;
const ABERTAS = ["em_aberto", "atrasado"];

export const corteEmAberto = (agora: Date) => new Date(agora.getTime() - DIAS_EM_ABERTO_MAX * DIA);

/** Filtro do banco: só as mensalidades que contam. */
export function mensalidadesQueContam(agora: Date): Prisma.MensalidadeWhereInput {
  return { OR: [{ situacao: { notIn: ABERTAS } }, { clienteInativo: false, vencimento: { gte: corteEmAberto(agora) } }] };
}

/** A mesma regra para uma mensalidade já carregada. */
export function mensalidadeConta(m: { situacao: string; vencimento: Date; clienteInativo?: boolean | null }, agora: Date): boolean {
  if (!ABERTAS.includes(m.situacao)) return true;
  return !m.clienteInativo && m.vencimento.getTime() >= corteEmAberto(agora).getTime();
}

/** Situação do cliente no Next Fit (ClienteParametro.Status): 1 ativo, 2 bloqueado, 3 inativo. */
export type SituacaoCliente = "ativo" | "bloqueado" | "inativo";
/** Bloqueado continua matriculado (em geral, por uma mensalidade recente em atraso); só inativo sai. */
export const clienteConta = (situacao?: string | null) => situacao !== "inativo";

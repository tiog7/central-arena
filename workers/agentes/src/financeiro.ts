import * as z from "zod/v4";
import { mensalidadesQueContam, type PrismaClient } from "@arena/db";
import { diaBr, diasEntre, ehJiuJitsu, primeiroNome, reais } from "./comum";
import type { Redator } from "./ia";

/**
 * Agente Financeiro: todo dia de manhã e a cada leitura de mensalidades.
 * Prepara lembretes gentis para a recepção aprovar. Nunca envia nada sozinho.
 *
 * Privacidade (Lei 9): para o Claude vai só o pedido de um modelo de mensagem com marcadores
 * ({nome}, {valor}, {vencimento}); nomes e valores dos alunos são preenchidos aqui, sem sair da central.
 */

export type Etapa = "vence_em_breve" | "atrasada_leve" | "atrasada";
export interface MensalidadeBase { id: string; clienteNome: string; descricao: string | null; vencimento: Date; valorCentavos: number; situacao: string }
export interface Plano { mensalidade: MensalidadeBase; etapa: Etapa; dias: number; referencia: string }
export interface Encaminhar { mensalidade: MensalidadeBase; dias: number; referencia: string }

/**
 * A partir de 20 dias de atraso vira conversa de pessoa para pessoa (Lei 6: negociação de dívida).
 * Decisão do Fabiano (15/12/2026): o aviso vem aos 20 dias, e a equipe tem 10 dias para conversar
 * antes de a mensalidade sair da Central pela regra dos 30 dias (packages/db/src/regras.ts).
 */
export const AVISO_PESSOA_DIAS = 20;

/** Decide quem recebe lembrete hoje e em qual etapa. Cada etapa gera no máximo um lembrete por mensalidade. */
export function planejar(lista: MensalidadeBase[], agora: Date): { lembretes: Plano[]; encaminhar: Encaminhar[] } {
  const lembretes: Plano[] = [];
  const encaminhar: Encaminhar[] = [];
  for (const m of lista) {
    if (ehJiuJitsu(m.descricao)) continue;
    const dias = diasEntre(m.vencimento, agora); // positivo = atrasada
    const ref = (e: string) => `${m.id}:${m.vencimento.toISOString().slice(0, 10)}:${e}`;
    if (m.situacao === "em_aberto" && dias >= -3 && dias <= 0) lembretes.push({ mensalidade: m, etapa: "vence_em_breve", dias, referencia: ref("vence_em_breve") });
    else if ((m.situacao === "atrasado" || m.situacao === "em_aberto") && dias >= 1 && dias <= 7) lembretes.push({ mensalidade: m, etapa: "atrasada_leve", dias, referencia: ref("atrasada_leve") });
    else if ((m.situacao === "atrasado" || m.situacao === "em_aberto") && dias >= 8 && dias < AVISO_PESSOA_DIAS) lembretes.push({ mensalidade: m, etapa: "atrasada", dias, referencia: ref("atrasada") });
    else if ((m.situacao === "atrasado" || m.situacao === "em_aberto") && dias >= AVISO_PESSOA_DIAS) encaminhar.push({ mensalidade: m, dias, referencia: `${m.id}:${m.vencimento.toISOString().slice(0, 10)}:pessoa` });
  }
  return { lembretes, encaminhar };
}

export type Modelos = Record<Etapa, string>;

/** Textos padrão, escritos à mão. Usados quando o Claude não está disponível. */
export const MODELOS_PADRAO: Modelos = {
  vence_em_breve: "Oi, {nome}! Tudo bem? Passando só para lembrar que a sua mensalidade da Arena ({valor}) vence em {vencimento}. Se já pagou, pode desconsiderar. Qualquer dúvida, é só chamar! 💙",
  atrasada_leve: "Oi, {nome}! Tudo bem? Vimos aqui que a mensalidade de {vencimento} ({valor}) ainda está em aberto. Sabemos que a rotina é corrida! Se já pagou, me avisa que eu confiro. Se precisar de ajuda, estamos à disposição. 💙",
  atrasada: "Oi, {nome}, tudo bem? A mensalidade de {vencimento} ({valor}) segue em aberto por aqui. Quero entender se aconteceu alguma coisa e como posso te ajudar a manter suas aulas em dia. Pode me responder quando puder? 💙",
};

const MARCADORES = ["{nome}", "{valor}", "{vencimento}"];
/** Um modelo é aceito só se tiver os três marcadores e nenhum outro, e não for longo demais. */
export function modeloValido(t: unknown): t is string {
  if (typeof t !== "string" || t.length < 40 || t.length > 600) return false;
  if (!MARCADORES.every((m) => t.includes(m))) return false;
  const outros = (t.match(/\{[^}]*\}/g) ?? []).filter((m) => !MARCADORES.includes(m));
  return outros.length === 0;
}

const EsquemaModelos = z.object({ vence_em_breve: z.string(), atrasada_leve: z.string(), atrasada: z.string() });

/** Pede ao Claude modelos no tom de voz da Arena. Se algum vier fora do formato, usa o padrão daquele. */
export async function escreverModelos(redator: Redator | null, tomDeVoz: string): Promise<{ modelos: Modelos; comIa: boolean }> {
  if (!redator) return { modelos: MODELOS_PADRAO, comIa: false };
  const r = await redator.pedir(
    "financeiro",
    [
      "Escreva três modelos curtos de mensagem de WhatsApp para lembrar um aluno da mensalidade, um para cada situação:",
      "- vence_em_breve: vence nos próximos dias;",
      "- atrasada_leve: venceu há até 7 dias;",
      "- atrasada: venceu há mais de uma semana (sem ameaça, oferecendo ajuda).",
      "Use exatamente os marcadores {nome}, {valor} e {vencimento} (cada um pelo menos uma vez) e nenhum outro marcador entre chaves.",
      "Nada de multa, juros, prazo final ou corte de aulas. No máximo 3 frases e um emoji. Lembre que a pessoa pode já ter pago.",
      tomDeVoz ? `Tom de voz da Arena:\n${tomDeVoz}` : "",
    ].join("\n"),
    EsquemaModelos,
  );
  if (!r) return { modelos: MODELOS_PADRAO, comIa: false };
  const modelos = { ...MODELOS_PADRAO };
  let usados = 0;
  for (const k of Object.keys(modelos) as Etapa[]) if (modeloValido(r[k])) { modelos[k] = r[k]; usados++; }
  return { modelos, comIa: usados > 0 };
}

export const preencher = (modelo: string, m: MensalidadeBase) =>
  modelo.replaceAll("{nome}", primeiroNome(m.clienteNome)).replaceAll("{valor}", reais(m.valorCentavos)).replaceAll("{vencimento}", diaBr(m.vencimento));

const TITULO: Record<Etapa, string> = { vence_em_breve: "Lembrete: vence em breve", atrasada_leve: "Lembrete: atraso de poucos dias", atrasada: "Lembrete: atraso" };
const motivoDe = (p: Plano) =>
  p.etapa === "vence_em_breve" ? `Vence em ${diaBr(p.mensalidade.vencimento)} (${p.dias === 0 ? "hoje" : `em ${-p.dias} ${p.dias === -1 ? "dia" : "dias"}`}).`
    : `Em aberto há ${p.dias} ${p.dias === 1 ? "dia" : "dias"} (venceu em ${diaBr(p.mensalidade.vencimento)}).`;

/** Uma rodada do Financeiro. Devolve quantos lembretes novos preparou. */
export async function rodarFinanceiro(db: PrismaClient, redator: Redator | null, agora: Date) {
  // Só alunos ativos: em aberto de inativo ou vencida há mais de 30 dias não recebe lembrete nem aviso.
  const lista = await db.mensalidade.findMany({ where: { AND: [mensalidadesQueContam(agora), { situacao: { in: ["em_aberto", "atrasado"] } }] } });
  const { lembretes, encaminhar } = planejar(lista, agora);

  // Lembretes pendentes de quem já pagou (ou saiu da lista) deixam de valer.
  const abertas = new Set(lista.map((m) => m.id));
  const pendentes = await db.aprovacao.findMany({ where: { agenteId: "financeiro", situacao: { in: ["pendente", "aprovada"] } } });
  const vencidas = pendentes.filter((p) => !abertas.has(p.referencia.split(":")[0]));
  if (vencidas.length) {
    await db.aprovacao.updateMany({ where: { id: { in: vencidas.map((v) => v.id) } }, data: { situacao: "vencida", decididoPor: "Financeiro", decididoEm: agora } });
    await db.diario.create({ data: { ator: "financeiro", acao: `retirou ${vencidas.length} ${vencidas.length === 1 ? "lembrete" : "lembretes"} da fila`, motivo: "A mensalidade foi paga ou não está mais em aberto no Next Fit." } });
  }

  const jaFeitas = new Set((await db.aprovacao.findMany({ where: { agenteId: "financeiro", referencia: { in: lembretes.map((l) => l.referencia) } }, select: { referencia: true } })).map((a) => a.referencia));
  const novos = lembretes.filter((l) => !jaFeitas.has(l.referencia));

  let comIa = false;
  if (novos.length) {
    const tom = (await db.itemBase.findMany({ where: { categoria: "tom_de_voz" } })).map((i) => `${i.titulo}: ${i.conteudo}`).join("\n");
    const r = await escreverModelos(redator, tom);
    comIa = r.comIa;
    const clientes = await db.cliente.findMany({ where: { nome: { in: novos.map((n) => n.mensalidade.clienteNome) } }, select: { nome: true, telefone: true } });
    const tel = new Map(clientes.map((c) => [c.nome, c.telefone]));
    for (const p of novos) {
      await db.aprovacao.create({
        data: {
          agenteId: "financeiro", tipo: "lembrete_mensalidade", titulo: `${TITULO[p.etapa]} · ${p.mensalidade.clienteNome}`,
          texto: preencher(r.modelos[p.etapa], p.mensalidade), para: p.mensalidade.clienteNome, telefone: tel.get(p.mensalidade.clienteNome) ?? null,
          referencia: p.referencia, motivo: motivoDe(p),
          dados: { mensalidadeId: p.mensalidade.id, etapa: p.etapa, dias: p.dias, valorCentavos: p.mensalidade.valorCentavos, vencimento: p.mensalidade.vencimento.toISOString(), comIa },
        },
      });
    }
    await db.diario.create({
      data: {
        ator: "financeiro",
        acao: `preparou ${novos.length} ${novos.length === 1 ? "lembrete" : "lembretes"} de mensalidade para aprovar`,
        motivo: comIa ? "Textos escritos com o Claude a partir de modelos, sem enviar dados dos alunos." : "Textos padrão da Arena.",
      },
    });
  }

  // Atraso longo: não é lembrete, é conversa de uma pessoa (Lei 6). Vira aviso para a equipe.
  for (const e of encaminhar) {
    const texto = `${e.mensalidade.clienteNome} está com a mensalidade de ${diaBr(e.mensalidade.vencimento)} (${reais(e.mensalidade.valorCentavos)}) em aberto há ${e.dias} dias. Pela Lei da Arena, negociação é com uma pessoa: vale uma conversa pessoal.`;
    const chave = { agenteId_referencia: { agenteId: "financeiro", referencia: e.referencia } };
    if (await db.aviso.findUnique({ where: chave })) { await db.aviso.update({ where: chave, data: { texto } }); continue; }
    await db.aviso.create({ data: { agenteId: "financeiro", nivel: "alerta", referencia: e.referencia, titulo: `Conversar com ${e.mensalidade.clienteNome}`, texto } });
    await db.diario.create({ data: { ator: "financeiro", acao: `passou para uma pessoa: ${e.mensalidade.clienteNome}`, motivo: `${e.dias} dias de atraso; a partir de ${AVISO_PESSOA_DIAS} dias é conversa de uma pessoa (Lei 6).` } });
  }
  // Avisos de atraso longo já resolvidos no Next Fit somem sozinhos.
  const refsAbertas = new Set(encaminhar.map((e) => e.referencia));
  const avisosAbertos = await db.aviso.findMany({ where: { agenteId: "financeiro", resolvido: false } });
  const resolver = avisosAbertos.filter((a) => !refsAbertas.has(a.referencia));
  if (resolver.length) await db.aviso.updateMany({ where: { id: { in: resolver.map((a) => a.id) } }, data: { resolvido: true, resolvidoEm: agora } });

  return { novos: novos.length, vencidas: vencidas.length, encaminhados: encaminhar.length, comIa };
}

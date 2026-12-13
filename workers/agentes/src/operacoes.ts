import type { PrismaClient } from "@arena/db";
import { ehJiuJitsu, horaBr, horaLocal, semanaIso } from "./comum";

/**
 * Agente Operações: durante o funcionamento, confere estoque, leituras do Next Fit e alunos sumidos.
 * Só cria avisos internos para a equipe. Não altera cadastros e não fala com clientes.
 * Regras simples e previsíveis, sem IA: dá para conferir cada aviso olhando os números.
 */

export interface AvisoPlano { referencia: string; nivel: "info" | "aviso" | "alerta"; titulo: string; texto: string }

export const ABRE = 6;
export const FECHA = 22;
/** Uma leitura sem sucesso há mais que isso, com a Arena aberta, vira alerta. */
export const LEITURA_PARADA_MIN = 30;
export const FONTES_LEITURA = ["aulas", "acessos", "mensalidades", "estoque"] as const;
const NOME_FONTE: Record<string, string> = { aulas: "agenda", acessos: "acessos", mensalidades: "mensalidades", estoque: "estoque" };

export function avaliar(args: {
  produtos: { id: string; descricao: string; quantidade: number; minimo: number }[];
  leituras: { fonte: string; ultimaOk: Date | null; ultimaFalhou: boolean; erro: string | null }[];
  sumidos: { nome: string; dias: number }[];
  historicoDias: number;
  agora: Date;
}): AvisoPlano[] {
  const out: AvisoPlano[] = [];
  for (const p of args.produtos) {
    if (p.minimo > 0 && p.quantidade < p.minimo) {
      out.push({
        referencia: `estoque:${p.id}`, nivel: p.quantidade === 0 ? "alerta" : "aviso",
        titulo: p.quantidade === 0 ? `${p.descricao} acabou` : `${p.descricao} acabando`,
        texto: `Restam ${p.quantidade} (mínimo ${p.minimo}). Vale repor ${p.minimo - p.quantidade + Math.ceil(p.minimo / 2)} para ficar folgado.`,
      });
    }
  }
  const { h } = horaLocal(args.agora);
  const aberta = h >= ABRE && h < FECHA;
  for (const fonte of FONTES_LEITURA) {
    const l = args.leituras.find((x) => x.fonte === fonte);
    const minutos = l?.ultimaOk ? (args.agora.getTime() - l.ultimaOk.getTime()) / 60_000 : Infinity;
    if (aberta && minutos > LEITURA_PARADA_MIN) {
      out.push({
        referencia: `leitura:${fonte}`, nivel: "alerta",
        titulo: `Leitura de ${NOME_FONTE[fonte]} parada`,
        texto: l?.ultimaOk
          ? `A última leitura boa de ${NOME_FONTE[fonte]} foi às ${horaBr(l.ultimaOk)}. ${l.ultimaFalhou && l.erro ? `Último erro: ${l.erro.slice(0, 160)}. ` : ""}Os painéis mostram a última leitura até o robô voltar.`
          : `Ainda não houve nenhuma leitura boa de ${NOME_FONTE[fonte]}. Confira se o robô do Next Fit está ligado e com o login certo.`,
      });
    }
  }
  if (args.historicoDias >= 14 && args.sumidos.length) {
    const lista = [...args.sumidos].sort((a, b) => b.dias - a.dias);
    out.push({
      referencia: `sumidos:${semanaIso(args.agora)}`, nivel: "info",
      titulo: `${lista.length} ${lista.length === 1 ? "aluno sumido" : "alunos sumidos"} há mais de 14 dias`,
      texto: `${lista.slice(0, 12).map((s) => `${s.nome} (${s.dias} dias)`).join(", ")}${lista.length > 12 ? ` e mais ${lista.length - 12}` : ""}. Uma mensagem de "sentimos sua falta" pode trazer de volta.`,
    });
  }
  return out;
}

/** Uma rodada de Operações: cria avisos novos, atualiza os que mudaram e fecha os que se resolveram. */
export async function rodarOperacoes(db: PrismaClient, agora: Date) {
  const [produtos, ultimasOk, ultimas, ultimasEntradas, primeiro] = await Promise.all([
    db.produto.findMany({ select: { id: true, descricao: true, quantidade: true, minimo: true } }),
    db.leitura.groupBy({ by: ["fonte"], where: { ok: true }, _max: { fim: true } }),
    db.leitura.findMany({ distinct: ["fonte"], orderBy: { inicio: "desc" }, select: { fonte: true, ok: true, fim: true, erro: true } }),
    db.acesso.groupBy({ by: ["clienteNome"], where: { liberado: true }, _max: { dataHora: true } }),
    db.acesso.findFirst({ orderBy: { dataHora: "asc" }, select: { dataHora: true } }),
  ]);
  const contratoJiu = new Set(
    (await db.acesso.findMany({ where: { contrato: { contains: "jiu", mode: "insensitive" } }, distinct: ["clienteNome"], select: { clienteNome: true, contrato: true } }))
      .filter((a) => ehJiuJitsu(a.contrato)).map((a) => a.clienteNome),
  );
  const leituras = FONTES_LEITURA.map((fonte) => {
    const ok = ultimasOk.find((u) => u.fonte === fonte)?._max.fim ?? null;
    const ult = ultimas.find((u) => u.fonte === fonte);
    return { fonte, ultimaOk: ok, ultimaFalhou: !!ult && !ult.ok && !!ult.fim, erro: ult?.erro ?? null };
  });
  const sumidos = ultimasEntradas
    .filter((u) => u._max.dataHora && !contratoJiu.has(u.clienteNome))
    .map((u) => ({ nome: u.clienteNome, dias: Math.floor((agora.getTime() - u._max.dataHora!.getTime()) / 86400_000) }))
    .filter((s) => s.dias > 14 && s.dias <= 90);
  const historicoDias = primeiro ? Math.floor((agora.getTime() - primeiro.dataHora.getTime()) / 86400_000) : 0;

  const planos = avaliar({ produtos, leituras, sumidos, historicoDias, agora });
  const abertos = await db.aviso.findMany({ where: { agenteId: "operacoes", resolvido: false } });
  let novos = 0;
  for (const p of planos) {
    const chave = { agenteId_referencia: { agenteId: "operacoes", referencia: p.referencia } };
    const ja = await db.aviso.findUnique({ where: chave });
    if (!ja) {
      await db.aviso.create({ data: { agenteId: "operacoes", ...p } });
      novos++;
      if (p.nivel !== "info") await db.diario.create({ data: { ator: "operacoes", acao: `avisou: ${p.titulo}`, motivo: p.texto } });
    } else if (ja.resolvido && !p.referencia.startsWith("sumidos:")) {
      // voltou a acontecer depois de resolvido
      await db.aviso.update({ where: chave, data: { ...p, resolvido: false, resolvidoEm: null } });
      novos++;
      await db.diario.create({ data: { ator: "operacoes", acao: `avisou de novo: ${p.titulo}`, motivo: p.texto } });
    } else if (!ja.resolvido && (ja.texto !== p.texto || ja.titulo !== p.titulo || ja.nivel !== p.nivel)) {
      await db.aviso.update({ where: chave, data: { titulo: p.titulo, texto: p.texto, nivel: p.nivel } });
    }
  }
  // Estoque reposto e leitura de volta: o aviso se fecha sozinho. Listas de sumidos da semana passada também.
  const refs = new Set(planos.map((p) => p.referencia));
  const fechar = abertos.filter((a) => !refs.has(a.referencia));
  for (const a of fechar) {
    await db.aviso.update({ where: { id: a.id }, data: { resolvido: true, resolvidoEm: agora } });
    if (!a.referencia.startsWith("sumidos:")) await db.diario.create({ data: { ator: "operacoes", acao: `fechou o aviso: ${a.titulo}`, motivo: "A situação voltou ao normal." } });
  }
  return { novos, fechados: fechar.length, abertos: planos.length };
}

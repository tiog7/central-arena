import { prisma } from "@arena/db";
import type { Fonte } from "./config";
import type { AcessoLido, AulaLida, ClienteLido, MensalidadeLida, ProdutoLido, Resultado, TurmaLida, IndicadorLido, CaixaLido, VendaLida } from "./normalizar";

export class LeituraSuspeita extends Error {}

/**
 * Grava o que foi lido. Regras de segurança:
 *  - Nunca apaga nada: o que sumiu da tela continua no banco.
 *  - Se veio registro mas nenhum pôde ser entendido, a tela mudou: nada é gravado e a leitura é marcada como erro.
 *  - Tudo numa transação: ou grava tudo, ou nada.
 */
export async function salvar(fonte: Fonte, r: Resultado<AulaLida | AcessoLido | MensalidadeLida | ProdutoLido | ClienteLido | TurmaLida | IndicadorLido | CaixaLido | VendaLida>): Promise<number> {
  if (r.itens.length === 0 && r.descartados > 0) {
    throw new LeituraSuspeita(`${fonte}: ${r.descartados} registros chegaram, mas nenhum pôde ser lido. A tela do Next Fit pode ter mudado.`);
  }
  if (fonte === "clientes") return salvarClientes(r.itens as ClienteLido[]);
  // situação de cada cliente, para marcar as mensalidades de quem está inativo
  const inativos = fonte === "mensalidades"
    ? new Set((await prisma.cliente.findMany({ where: { situacao: "inativo", nextfitId: { not: null } }, select: { nextfitId: true } })).map((c) => c.nextfitId!))
    : new Set<string>();
  await prisma.$transaction(async (tx) => {
    for (const item of r.itens) {
      if (fonte === "aulas") {
        const a = item as AulaLida;
        await tx.aula.upsert({ where: { nextfitId: a.nextfitId }, create: a, update: a });
      } else if (fonte === "vendas") {
        const v = item as VendaLida;
        await tx.venda.upsert({ where: { nextfitId: v.nextfitId }, create: v, update: v });
      } else if (fonte === "caixa" || fonte === "caixas") {
        const c = item as CaixaLido;
        if (c.tipo === "movimento") {
          const { tipo: _t, tipoMov, ...m } = c;
          await tx.caixaMovimento.upsert({ where: { nextfitId: m.nextfitId }, create: { ...m, tipo: tipoMov }, update: { ...m, tipo: tipoMov } });
        } else {
          const { tipo: _t, ...s } = c;
          await tx.caixaSessao.upsert({ where: { nextfitId: s.nextfitId }, create: s, update: s });
        }
      } else if (fonte === "indicadores" || fonte === "operacional") {
        const i = item as IndicadorLido;
        await tx.indicadorNextFit.upsert({ where: { chave_competencia: { chave: i.chave, competencia: i.competencia } }, create: i, update: { valor: i.valor } });
      } else if (fonte === "turmas") {
        const t = item as TurmaLida;
        await tx.ocupacaoTurma.upsert({ where: { nextfitId: t.nextfitId }, create: t, update: t });
      } else if (fonte === "acessos") {
        const a = item as AcessoLido;
        await tx.acesso.upsert({ where: { nextfitId: a.nextfitId }, create: a, update: a });
      } else if (fonte === "mensalidades") {
        const lida = item as MensalidadeLida;
        const m = { ...lida, clienteInativo: !!lida.clienteNextfitId && inativos.has(lida.clienteNextfitId) };
        await tx.mensalidade.upsert({ where: { nextfitId: m.nextfitId }, create: m, update: m });
      } else {
        // O mínimo de estoque é definido na Central e não é sobrescrito.
        const p = item as ProdutoLido;
        await tx.produto.upsert({ where: { nextfitId: p.nextfitId }, create: p, update: p });
      }
    }
  });
  return r.itens.length;
}

/**
 * Clientes: guarda nome e situação (nada mais) e copia a situação para as mensalidades de cada um.
 * Regra do Fabiano (14/12/2026): aluno inativo deixa de contar na Central; nada é apagado.
 */
async function salvarClientes(itens: ClienteLido[]): Promise<number> {
  const agora = new Date();
  await prisma.$transaction(async (tx) => {
    for (const c of itens) {
      const dados = { nome: c.nome, situacao: c.situacao, situacaoEm: agora };
      await tx.cliente.upsert({ where: { nextfitId: c.nextfitId }, create: { nextfitId: c.nextfitId, ...dados }, update: dados });
    }
    const inativos = itens.filter((c) => c.situacao === "inativo").map((c) => c.nextfitId);
    const outros = itens.filter((c) => c.situacao !== "inativo").map((c) => c.nextfitId);
    await tx.mensalidade.updateMany({ where: { clienteNextfitId: { in: inativos }, clienteInativo: false }, data: { clienteInativo: true } });
    await tx.mensalidade.updateMany({ where: { clienteNextfitId: { in: outros }, clienteInativo: true }, data: { clienteInativo: false } });
  }, { timeout: 60_000 });
  return itens.length;
}

/** Abre um registro de leitura e devolve a função que o fecha com o resultado. */
export async function registrarLeitura(fonte: Fonte) {
  const l = await prisma.leitura.create({ data: { fonte } });
  return async (resultado: { ok: true; itens: number } | { ok: false; erro: string }) => {
    await prisma.leitura.update({
      where: { id: l.id },
      data: { fim: new Date(), ok: resultado.ok, itens: resultado.ok ? resultado.itens : 0, erro: resultado.ok ? null : resultado.erro.slice(0, 500) },
    });
  };
}

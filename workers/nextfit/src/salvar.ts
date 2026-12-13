import { prisma } from "@arena/db";
import type { Fonte } from "./config";
import type { AcessoLido, AulaLida, MensalidadeLida, ProdutoLido, Resultado } from "./normalizar";

export class LeituraSuspeita extends Error {}

/**
 * Grava o que foi lido. Regras de segurança:
 *  - Nunca apaga nada: o que sumiu da tela continua no banco.
 *  - Se veio registro mas nenhum pôde ser entendido, a tela mudou: nada é gravado e a leitura é marcada como erro.
 *  - Tudo numa transação: ou grava tudo, ou nada.
 */
export async function salvar(fonte: Fonte, r: Resultado<AulaLida | AcessoLido | MensalidadeLida | ProdutoLido>): Promise<number> {
  if (r.itens.length === 0 && r.descartados > 0) {
    throw new LeituraSuspeita(`${fonte}: ${r.descartados} registros chegaram, mas nenhum pôde ser lido. A tela do Next Fit pode ter mudado.`);
  }
  await prisma.$transaction(async (tx) => {
    for (const item of r.itens) {
      if (fonte === "aulas") {
        const a = item as AulaLida;
        await tx.aula.upsert({ where: { nextfitId: a.nextfitId }, create: a, update: a });
      } else if (fonte === "acessos") {
        const a = item as AcessoLido;
        await tx.acesso.upsert({ where: { nextfitId: a.nextfitId }, create: a, update: a });
      } else if (fonte === "mensalidades") {
        const m = item as MensalidadeLida;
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

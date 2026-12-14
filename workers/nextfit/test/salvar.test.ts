import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@arena/db";
import { LeituraSuspeita, registrarLeitura, salvar } from "../src/salvar";

const mensal = (id: string, valor: number) => ({ nextfitId: id, clienteNome: `Aluno ${id}`, clienteNextfitId: `c${id}`, descricao: null, vencimento: new Date("2026-12-10T03:00:00Z"), valorCentavos: valor, recebidoCentavos: 0, recebidoEm: null, situacao: "atrasado" as const });

beforeEach(async () => {
  if (!process.env.DATABASE_URL?.includes("test")) throw new Error("Use um banco de testes.");
  await prisma.mensalidade.deleteMany(); await prisma.produto.deleteMany(); await prisma.leitura.deleteMany(); await prisma.aula.deleteMany(); await prisma.acesso.deleteMany(); await prisma.cliente.deleteMany();
});
afterAll(() => prisma.$disconnect());

describe("salvar", () => {
  it("cria e atualiza sem duplicar", async () => {
    await salvar("mensalidades", { itens: [mensal("1", 100), mensal("2", 200)], descartados: 0 });
    await salvar("mensalidades", { itens: [mensal("1", 150)], descartados: 0 });
    expect(await prisma.mensalidade.count()).toBe(2);
    expect((await prisma.mensalidade.findUnique({ where: { nextfitId: "1" } }))!.valorCentavos).toBe(150);
  });

  it("nunca apaga o que sumiu da tela", async () => {
    await salvar("mensalidades", { itens: [mensal("1", 100), mensal("2", 200)], descartados: 0 });
    await salvar("mensalidades", { itens: [], descartados: 0 });
    expect(await prisma.mensalidade.count()).toBe(2);
  });

  it("recusa leitura suspeita sem tocar no banco", async () => {
    await salvar("mensalidades", { itens: [mensal("1", 100)], descartados: 0 });
    await expect(salvar("mensalidades", { itens: [], descartados: 5 })).rejects.toBeInstanceOf(LeituraSuspeita);
    expect(await prisma.mensalidade.count()).toBe(1);
  });

  it("marca as mensalidades de quem ficou inativo, sem apagar nada", async () => {
    await salvar("mensalidades", { itens: [mensal("1", 100), mensal("2", 200)], descartados: 0 });
    await salvar("clientes", { itens: [{ nextfitId: "c1", nome: "Aluno 1", situacao: "inativo" }, { nextfitId: "c2", nome: "Aluno 2", situacao: "bloqueado" }], descartados: 0 });
    expect((await prisma.mensalidade.findUnique({ where: { nextfitId: "1" } }))!.clienteInativo).toBe(true);
    expect((await prisma.mensalidade.findUnique({ where: { nextfitId: "2" } }))!.clienteInativo).toBe(false);
    // a próxima leitura das mensalidades mantém a marca; se o aluno voltar, a marca sai
    await salvar("mensalidades", { itens: [mensal("1", 100)], descartados: 0 });
    expect((await prisma.mensalidade.findUnique({ where: { nextfitId: "1" } }))!.clienteInativo).toBe(true);
    await salvar("clientes", { itens: [{ nextfitId: "c1", nome: "Aluno 1", situacao: "ativo" }], descartados: 0 });
    expect((await prisma.mensalidade.findUnique({ where: { nextfitId: "1" } }))!.clienteInativo).toBe(false);
    expect(await prisma.mensalidade.count()).toBe(2);
  });

  it("preserva o mínimo de estoque definido na Central", async () => {
    await salvar("estoque", { itens: [{ nextfitId: "p1", descricao: "Touca", quantidade: 8, precoCentavos: 3000 }], descartados: 0 });
    await prisma.produto.update({ where: { nextfitId: "p1" }, data: { minimo: 10 } });
    await salvar("estoque", { itens: [{ nextfitId: "p1", descricao: "Touca", quantidade: 2, precoCentavos: 3000 }], descartados: 0 });
    expect(await prisma.produto.findUnique({ where: { nextfitId: "p1" } })).toMatchObject({ quantidade: 2, minimo: 10 });
  });

  it("grava acessos sem duplicar", async () => {
    const a = { nextfitId: "a1", clienteNome: "Aluno", dataHora: new Date(), liberado: true, contrato: null };
    await salvar("acessos", { itens: [a], descartados: 0 });
    await salvar("acessos", { itens: [a], descartados: 0 });
    expect(await prisma.acesso.count()).toBe(1);
  });

  it("registra cada leitura com resultado", async () => {
    const fechar = await registrarLeitura("aulas");
    await fechar({ ok: false, erro: "tela mudou" });
    expect(await prisma.leitura.findFirst()).toMatchObject({ fonte: "aulas", ok: false, erro: "tela mudou" });
  });
});

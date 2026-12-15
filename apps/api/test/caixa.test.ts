import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import bcrypt from "bcryptjs";
import { prisma } from "@arena/db";
import { buildApp } from "../src/app";
import { somarCedulas, verificarCaixa } from "../src/caixa";

let app: Awaited<ReturnType<typeof buildApp>>;
const cookies: Record<string, string> = {};
const H = 3600_000;

beforeAll(async () => {
  if (!process.env.DATABASE_URL?.includes("test")) throw new Error("Use um banco de testes.");
  app = await buildApp({ jwtSecret: "x".repeat(40), loginsPorMinuto: 1000 });
});

beforeEach(async () => {
  await prisma.diario.deleteMany(); await prisma.aviso.deleteMany(); await prisma.usuario.deleteMany(); await prisma.mensalidade.deleteMany();
  await prisma.caixaMovimento.deleteMany(); await prisma.caixaSessao.deleteMany(); await prisma.conferenciaCaixa.deleteMany(); await prisma.leitura.deleteMany();
  for (const [papel, email] of [["dono", "f@teste.com"], ["recepcao", "j@teste.com"]] as const) {
    await prisma.usuario.create({ data: { nome: papel === "dono" ? "Fabiano" : "Jaqueline", email, papel, senhaHash: await bcrypt.hash("senha-teste", 4) } });
    const r = await app.inject({ method: "POST", url: "/auth/login", payload: { email, senha: "senha-teste" } });
    cookies[papel] = `arena_sessao=${r.cookies.find((c) => c.name === "arena_sessao")!.value}`;
  }
});

afterAll(async () => { await app.close(); await prisma.$disconnect(); });

async function caixaAberto(saldoDinheiro = 15000) {
  await prisma.caixaSessao.create({ data: { nextfitId: "1", abertura: new Date(Date.now() - 2 * H), fechamento: new Date(Date.now() - H * 1.5), aberto: false, entradasCentavos: 0, saidasCentavos: 0, trocoCentavos: 10000 } });
  await prisma.caixaSessao.create({ data: { nextfitId: "2", abertura: new Date(Date.now() - H), aberto: true, saldoInicialDinheiro: 10000, entradasCentavos: 23990, saidasCentavos: 0, saldoDinheiroCentavos: saldoDinheiro,
    porForma: { dinheiro: 5000, pix: 18990, debito: 0, credito: 0, cheque: 0, outro: 0 } } });
  await prisma.mensalidade.create({ data: { nextfitId: "m1", clienteNome: "Aluno Teste", descricao: "Natação mensal", vencimento: new Date(), valorCentavos: 18990, situacao: "recebido" } });
  await prisma.caixaMovimento.createMany({ data: [
    { nextfitId: "a", caixaNextfitId: "2", dataHora: new Date(Date.now() - H), tipo: "abertura", forma: "dinheiro", valorCentavos: 10000, origem: 136 },
    { nextfitId: "b", caixaNextfitId: "2", dataHora: new Date(), tipo: "entrada", forma: "pix", valorCentavos: 18990, origem: 7, codigoOrigem: "m1" },
    { nextfitId: "c", caixaNextfitId: "2", dataHora: new Date(), tipo: "entrada", forma: "dinheiro", valorCentavos: 5000, origem: 7, codigoOrigem: "x" },
  ] });
}

describe("conferências automáticas", () => {
  it("aponta abertura diferente do troco anterior, caixa esquecido aberto e lançamento estranho", () => {
    const agora = new Date("2026-12-15T23:00:00Z");
    const pontos = verificarCaixa([
      { nextfitId: "1", abertura: new Date("2026-12-14T12:00:00Z"), fechamento: new Date("2026-12-14T23:00:00Z"), aberto: false, saldoInicialDinheiro: null, trocoCentavos: 30000, saidasCentavos: 0 },
      { nextfitId: "2", abertura: new Date("2026-12-15T05:00:00Z"), fechamento: null, aberto: true, saldoInicialDinheiro: 25000, trocoCentavos: null, saidasCentavos: 0 },
    ], [{ nextfitId: "x", caixaNextfitId: "2", dataHora: agora, tipo: "outro", forma: "outro", valorCentavos: 100, origem: 99 }], agora);
    expect(pontos.map((p) => p.titulo)).toEqual(["Abertura não bate com o fechamento anterior", "Caixa aberto há muito tempo", "Lançamento fora do comum"]);
    expect(pontos[0]!.texto).toContain("faltam R$");
  });
  it("soma cédulas e moedas em centavos", () => {
    expect(somarCedulas({ "20000": 1, "5000": 2, "25": 3 })).toBe(30075);
  });
});

describe("vendas e descontos", () => {
  it("aponta desconto fora do comum só para o dono", async () => {
    await prisma.venda.deleteMany();
    await prisma.venda.createMany({ data: [
      { nextfitId: "v1", data: new Date(), descricao: "Natação mensal", clienteNome: "Aluno Um", descontoCentavos: 8000, totalCentavos: 12000, status: 1 },
      { nextfitId: "v2", data: new Date(), descricao: "Hidro mensal", clienteNome: "Aluno Dois", descontoCentavos: 1000, totalCentavos: 17000, status: 1 },
    ] });
    const dono = (await app.inject({ url: "/caixa", headers: { cookie: cookies.dono } })).json();
    expect(dono.vendas).toMatchObject({ quantidade: 2, totalCentavos: 29000, descontoCentavos: 9000 });
    expect(dono.vendas.comDesconto.map((v: any) => [v.id, v.incomum])).toEqual(expect.arrayContaining([["v1", true], ["v2", false]]));
    expect(dono.pontos.map((p: any) => p.titulo)).toContain("Desconto fora do comum");
    const rec = (await app.inject({ url: "/caixa", headers: { cookie: cookies.recepcao } })).json();
    expect(rec.vendas).toBeNull();
    expect(rec.pontos.map((p: any) => p.titulo)).not.toContain("Desconto fora do comum");
    await prisma.venda.deleteMany();
  });
});

describe("tela do caixa", () => {
  it("mostra quem pagou e a forma; reais só para o dono", async () => {
    await caixaAberto();
    const rec = (await app.inject({ url: "/caixa", headers: { cookie: cookies.recepcao } })).json();
    expect(rec.lancamentos.map((l: any) => [l.quem, l.forma])).toEqual(expect.arrayContaining([["Aluno Teste", "pix"], ["Conta a receber", "dinheiro"]]));
    expect(JSON.stringify(rec)).not.toMatch(/Centavos|porForma/);
    expect(rec.caixa.recebimentos).toMatchObject({ pix: 1, dinheiro: 1 });
    const dono = (await app.inject({ url: "/caixa", headers: { cookie: cookies.dono } })).json();
    expect(dono.caixa).toMatchObject({ aberto: true, saldoDinheiroCentavos: 15000, porForma: { pix: 18990 } });
    expect(dono.historico).toHaveLength(2);
  });
});

describe("fechamento conferido", () => {
  it("compara a contagem com o Next Fit, avisa o Fabiano e registra a aprovação", async () => {
    await caixaAberto(15000);
    let r = await app.inject({ method: "POST", url: "/caixa/conferencia", headers: { cookie: cookies.recepcao }, payload: { cedulas: { "10000": 1, "5000": 1 } } });
    expect(r.json()).toMatchObject({ contadoCentavos: 15000, bateu: true });
    r = await app.inject({ method: "POST", url: "/caixa/conferencia", headers: { cookie: cookies.recepcao }, payload: { cedulas: { "10000": 1 } } });
    expect(r.json().bateu).toBe(false);
    const aviso = await prisma.aviso.findFirstOrThrow({ where: { nivel: "alerta" } });
    expect(aviso.titulo).toBe("Caixa não bateu: conferido por Jaqueline");
    expect(aviso.texto).toContain("diferença de -R$");

    const rec = (await app.inject({ url: "/caixa", headers: { cookie: cookies.recepcao } })).json();
    expect(rec.conferencias[0]).not.toHaveProperty("diferencaCentavos");
    expect(rec.conferencias[0]).toMatchObject({ bateu: false, contadoCentavos: 10000 });

    const id = r.json().id;
    expect((await app.inject({ method: "PATCH", url: `/caixa/conferencia/${id}`, headers: { cookie: cookies.recepcao }, payload: { acao: "aprovar" } })).statusCode).toBe(403);
    expect((await app.inject({ method: "PATCH", url: `/caixa/conferencia/${id}`, headers: { cookie: cookies.dono }, payload: { acao: "comentar", comentario: "Troco foi para o banco" } })).json().situacao).toBe("comentada");
    expect(await prisma.aviso.count({ where: { referencia: `conferencia:${id}`, resolvido: true } })).toBe(1);
    expect(await prisma.diario.count({ where: { acao: { contains: "conferência do caixa" } } })).toBe(1);
  });
  it("recusa cédula inventada e contagem vazia", async () => {
    expect((await app.inject({ method: "POST", url: "/caixa/conferencia", headers: { cookie: cookies.recepcao }, payload: { cedulas: { "300": 1 } } })).statusCode).toBe(400);
    expect((await app.inject({ method: "POST", url: "/caixa/conferencia", headers: { cookie: cookies.recepcao }, payload: { cedulas: {} } })).statusCode).toBe(400);
  });
});

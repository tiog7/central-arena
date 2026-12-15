import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import bcrypt from "bcryptjs";
import { prisma } from "@arena/db";
import { buildApp } from "../src/app";

let app: Awaited<ReturnType<typeof buildApp>>;
let cookie = "";
const DIA = 86400_000;

beforeAll(async () => {
  if (!process.env.DATABASE_URL?.includes("test")) throw new Error("Use um banco de testes.");
  app = await buildApp({ jwtSecret: "x".repeat(40), loginsPorMinuto: 1000 });
});

beforeEach(async () => {
  await prisma.diario.deleteMany(); await prisma.leiVersao.deleteMany(); await prisma.usuario.deleteMany();
  await prisma.mensalidade.deleteMany(); await prisma.produto.deleteMany(); await prisma.leitura.deleteMany(); await prisma.aula.deleteMany(); await prisma.acesso.deleteMany();
  await prisma.usuario.create({ data: { nome: "Jaqueline", email: "j@teste.com", papel: "recepcao", senhaHash: await bcrypt.hash("senha-teste", 4) } });
  const r = await app.inject({ method: "POST", url: "/auth/login", payload: { email: "j@teste.com", senha: "senha-teste" } });
  cookie = `arena_sessao=${r.cookies.find((c) => c.name === "arena_sessao")!.value}`;
});

afterAll(async () => { await app.close(); await prisma.$disconnect(); });

describe("status do robô", () => {
  it("avisa quando ainda não houve leitura e quando a última falhou", async () => {
    let r = (await app.inject({ url: "/nextfit/status", headers: { cookie } })).json();
    expect(r.find((x: any) => x.fonte === "aulas").alerta).toBe("Aguardando a primeira leitura.");

    await prisma.leitura.create({ data: { fonte: "aulas", ok: true, itens: 5, fim: new Date() } });
    await prisma.leitura.create({ data: { fonte: "aulas", ok: false, erro: "tela mudou", fim: new Date(), inicio: new Date(Date.now() + 1000) } });
    r = (await app.inject({ url: "/nextfit/status", headers: { cookie } })).json();
    expect(r.find((x: any) => x.fonte === "aulas")).toMatchObject({ itens: 5, alerta: "A tela do Next Fit não abriu como esperado. O robô tenta de novo sozinho." });
  });
});

describe("texto curto das falhas do robô", () => {
  it("troca a mensagem técnica por uma frase que a recepção entende", async () => {
    const { falhaCurta } = await import("../src/app");
    expect(falhaCurta("Next Fit pediu login com verificação: o Fabiano precisa entrar uma vez à mão (deploy\\pc\\entrar-nextfit.cmd).")).toMatch(/^Precisa entrar no Next Fit/);
    expect(falhaCurta("page.goto: Timeout 30000ms exceeded")).toMatch(/não respondeu/);
    expect(falhaCurta("mensalidades: a tela /financeiro/receber/ não carregou os dados esperados. O Next Fit pode ter mudado.")).toMatch(/não abriu como esperado/);
    expect(falhaCurta(null)).toBe("A última leitura falhou. O robô tenta de novo sozinho.");
  });
});

describe("mensalidades", () => {
  it("resume recebidas, a vencer e atrasadas", async () => {
    const base = { clienteNome: "Aluno", valorCentavos: 12000 };
    await prisma.mensalidade.createMany({ data: [
      { ...base, nextfitId: "1", vencimento: new Date(Date.now() - 10 * DIA), situacao: "atrasado" },
      { ...base, nextfitId: "2", vencimento: new Date(Date.now() + 2 * DIA), situacao: "em_aberto" },
      { ...base, nextfitId: "3", vencimento: new Date(Date.now() + 20 * DIA), situacao: "em_aberto" },
      { ...base, nextfitId: "4", vencimento: new Date(Date.now() - 5 * DIA), situacao: "recebido", recebidoCentavos: 12000 },
    ] });
    const r = (await app.inject({ url: "/dados/mensalidades", headers: { cookie } })).json();
    expect(r.resumo).toEqual({ recebidas: 1, recebidoCentavos: 12000, aVencer7Dias: 1, aVencerCentavos: 12000, atrasadas: 1, atrasadoCentavos: 12000 });
    expect(r.atrasadas[0].diasAtraso).toBe(10);
  });
});

describe("estoque", () => {
  it("marca o que está abaixo do mínimo e deixa ajustar o mínimo", async () => {
    const p = await prisma.produto.create({ data: { nextfitId: "p1", descricao: "Óculos", quantidade: 2 } });
    let r = (await app.inject({ url: "/dados/estoque", headers: { cookie } })).json();
    expect(r[0].abaixoDoMinimo).toBe(true);
    await app.inject({ method: "PATCH", url: `/dados/estoque/${p.id}/minimo`, headers: { cookie }, payload: { minimo: 1 } });
    r = (await app.inject({ url: "/dados/estoque", headers: { cookie } })).json();
    expect(r[0].abaixoDoMinimo).toBe(false);
  });
});

describe("aulas", () => {
  it("lista as aulas de um dia no horário da Arena", async () => {
    await prisma.aula.createMany({ data: [
      { nextfitId: "a1", nome: "Hidro", inicio: new Date("2026-12-14T10:00:00Z"), fim: new Date("2026-12-14T10:50:00Z"), ocupadas: 10, vagas: 40 },
      { nextfitId: "a2", nome: "Hidro noite", inicio: new Date("2026-12-15T01:00:00Z"), fim: new Date("2026-12-15T01:50:00Z"), ocupadas: 5, vagas: 40 },
      { nextfitId: "a3", nome: "Outro dia", inicio: new Date("2026-12-15T10:00:00Z"), fim: new Date("2026-12-15T10:50:00Z"), ocupadas: 5, vagas: 40 },
    ] });
    const r = (await app.inject({ url: "/dados/aulas?dia=2026-12-14", headers: { cookie } })).json();
    expect(r.map((a: any) => a.nextfitId)).toEqual(["a1", "a2"]);
  });
});

describe("acessos", () => {
  it("lista as entradas do dia e conta liberados e negados", async () => {
    await prisma.acesso.createMany({ data: [
      { nextfitId: "1", clienteNome: "Aluno A", dataHora: new Date("2026-12-12T21:42:00Z"), liberado: true },
      { nextfitId: "2", clienteNome: "Aluno B", dataHora: new Date("2026-12-12T21:50:00Z"), liberado: false },
      { nextfitId: "3", clienteNome: "Aluno C", dataHora: new Date("2026-12-13T12:00:00Z"), liberado: true },
    ] });
    const r = (await app.inject({ url: "/dados/acessos?dia=2026-12-12", headers: { cookie } })).json();
    expect(r).toMatchObject({ liberados: 1, negados: 1 });
    expect(r.acessos).toHaveLength(2);
  });
});

describe("indicadores do Next Fit", () => {
  it("mostra o último mês e o anterior, sem valores em reais para a recepção", async () => {
    await prisma.indicadorNextFit.deleteMany();
    await prisma.indicadorNextFit.createMany({ data: [
      { chave: "evasao", competencia: "2026-11", valor: 8 },
      { chave: "em_risco", competencia: "2026-11", valor: 5 },
      { chave: "receita", competencia: "2026-11", valor: 30000 },
      { chave: "receita", competencia: "2026-10", valor: 28000 },
    ] });
    const r = (await app.inject({ url: "/dados/indicadores", headers: { cookie } })).json();
    expect(r.competencia).toBe("2026-11");
    expect(r.valores).toEqual({ evasao: 8, em_risco: 5 });
    expect(r.anterior).toEqual({});
    await prisma.indicadorNextFit.deleteMany();
    expect((await app.inject({ url: "/dados/indicadores", headers: { cookie } })).json().competencia).toBeNull();
  });
});

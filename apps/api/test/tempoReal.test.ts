import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import bcrypt from "bcryptjs";
import { prisma } from "@arena/db";
import { buildApp } from "../src/app";

let app: Awaited<ReturnType<typeof buildApp>>;
let cookie = "";
let base = "";
const AGORA = new Date("2026-12-14T18:42:00-03:00");

beforeAll(async () => {
  if (!process.env.DATABASE_URL?.includes("test")) throw new Error("Use um banco de testes.");
  app = await buildApp({ jwtSecret: "x".repeat(40), loginsPorMinuto: 1000, vigiaMs: 60_000, agora: () => AGORA });
  await app.listen({ port: 0, host: "127.0.0.1" });
  const end = app.server.address();
  base = `http://127.0.0.1:${typeof end === "object" && end ? end.port : 0}`;
});

beforeEach(async () => {
  await prisma.diario.deleteMany(); await prisma.leiVersao.deleteMany(); await prisma.usuario.deleteMany();
  await prisma.produto.deleteMany(); await prisma.leitura.deleteMany(); await prisma.aula.deleteMany(); await prisma.acesso.deleteMany();
  await prisma.usuario.create({ data: { nome: "Fabiano", email: "f@teste.com", papel: "dono", senhaHash: await bcrypt.hash("senha-teste", 4) } });
  const r = await app.inject({ method: "POST", url: "/auth/login", payload: { email: "f@teste.com", senha: "senha-teste" } });
  cookie = `arena_sessao=${r.cookies.find((c) => c.name === "arena_sessao")!.value}`;
});

afterAll(async () => { await app.close(); await prisma.$disconnect(); });

/** Abre o canal de tempo real e devolve uma função que espera o próximo evento com aquele nome. */
async function abrirCanal() {
  const ctrl = new AbortController();
  const r = await fetch(`${base}/tempo-real`, { headers: { cookie }, signal: ctrl.signal });
  expect(r.status).toBe(200);
  expect(r.headers.get("content-type")).toContain("text/event-stream");
  const leitor = r.body!.getReader();
  let buffer = "";
  const proximo = async (evento: string) => {
    for (;;) {
      const bloco = buffer.split("\n\n").find((b) => b.includes(`event: ${evento}`));
      if (bloco) { buffer = buffer.slice(buffer.indexOf(bloco) + bloco.length + 2); return JSON.parse(bloco.split("data: ")[1]); }
      const { value, done } = await leitor.read();
      if (done) throw new Error("canal fechou");
      buffer += new TextDecoder().decode(value);
    }
  };
  return { proximo, fechar: () => ctrl.abort() };
}

describe("tempo real", () => {
  it("exige login", async () => {
    const r = await fetch(`${base}/tempo-real`);
    expect(r.status).toBe(401);
  });

  it("avisa quando o robô termina uma leitura nova e quando o estoque mínimo muda", async () => {
    const canal = await abrirCanal();
    expect(await canal.proximo("pronto")).toHaveProperty("em");
    await app.tempoReal.conferir(); // primeira conferência só memoriza o estado

    await prisma.leitura.create({ data: { fonte: "acessos", ok: true, itens: 3, fim: new Date() } });
    await app.tempoReal.conferir();
    expect((await canal.proximo("mudou")).fontes).toEqual(["acessos"]);

    const p = await prisma.produto.create({ data: { nextfitId: "p1", descricao: "Touca", quantidade: 5 } });
    await app.inject({ method: "PATCH", url: `/dados/estoque/${p.id}/minimo`, headers: { cookie }, payload: { minimo: 2 } });
    expect((await canal.proximo("mudou")).fontes).toEqual(["estoque"]);
    expect(app.tempoReal.clientes()).toBe(1);
    canal.fechar();
  });
});

describe("piscina ao vivo (rota)", () => {
  it("devolve a aula em andamento, quem chegou cedo e ignora jiu-jitsu", async () => {
    const sp = (h: string) => new Date(`2026-12-14T${h}:00-03:00`);
    await prisma.aula.createMany({ data: [
      { nextfitId: "a1", nome: "Natação adulto", inicio: sp("18:00"), fim: sp("18:50"), ocupadas: 6, vagas: 10, professor: "Ana" },
      { nextfitId: "a2", nome: "Hidroginástica", inicio: sp("19:00"), fim: sp("19:50"), ocupadas: 12, vagas: 20 },
      { nextfitId: "a3", nome: "Jiu-Jitsu", inicio: sp("18:00"), fim: sp("19:00"), ocupadas: 9, vagas: 20 },
    ] });
    await prisma.acesso.createMany({ data: [
      { nextfitId: "1", clienteNome: "Carla", dataHora: sp("17:52"), liberado: true },
      { nextfitId: "2", clienteNome: "Seu João", dataHora: sp("18:30"), liberado: true, contrato: "Hidroginástica" },
      { nextfitId: "3", clienteNome: "Lutador", dataHora: sp("18:35"), liberado: true, contrato: "Jiu-jitsu" },
    ] });
    const r = (await app.inject({ url: "/ao-vivo/piscina", headers: { cookie } })).json();
    expect(r.emAndamento).toHaveLength(1);
    expect(r.emAndamento[0]).toMatchObject({ nome: "Natação adulto", ocupadas: 6, vagas: 10, professor: "Ana" });
    expect(r.emAndamento[0].alunos.map((a: any) => a.nome)).toEqual(["Carla"]);
    expect(r.esperando.map((a: any) => a.nome)).toEqual(["Seu João"]);
    expect(r.proxima.nome).toBe("Hidroginástica");
  });

  it("painel de acessos responde mesmo sem nenhum dado", async () => {
    const r = (await app.inject({ url: "/dados/acessos/painel", headers: { cookie } })).json();
    expect(r).toMatchObject({ dia: "2026-12-14", total: 0, sumidos: [], historicoDesde: null });
    expect(r.porHora).toHaveLength(17);
  });
});

describe("desligar", () => {
  it("fecha os canais abertos e desliga sem travar (os apps reconectam no servidor novo)", async () => {
    const outro = await buildApp({ jwtSecret: "x".repeat(40), loginsPorMinuto: 1000, vigiaMs: 60_000 });
    await outro.listen({ port: 0, host: "127.0.0.1" });
    const end = outro.server.address();
    const r = await fetch(`http://127.0.0.1:${typeof end === "object" && end ? end.port : 0}/tempo-real`, { headers: { cookie } });
    const leitor = r.body!.getReader();
    await leitor.read();
    const t = Date.now();
    await outro.close();
    expect(Date.now() - t).toBeLessThan(2000);
    for (;;) { const { done } = await leitor.read(); if (done) break; } // o canal terminou do lado do app
  });
});

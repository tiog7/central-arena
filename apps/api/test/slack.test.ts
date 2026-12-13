import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";
import { prisma } from "@arena/db";
import { buildApp } from "../src/app";
import { conferirAvisosSlack, webhookValido } from "../src/slack";

const enviadas: string[] = [];
const enviar = async (t: string) => { enviadas.push(t); return 200; };
let app: Awaited<ReturnType<typeof buildApp>>;
const cookies: Record<string, string> = {};

beforeAll(async () => {
  if (!process.env.DATABASE_URL?.includes("test")) throw new Error("Use um banco de testes.");
  app = await buildApp({ jwtSecret: "x".repeat(40), loginsPorMinuto: 1000, enviarSlack: enviar });
});

beforeEach(async () => {
  enviadas.length = 0;
  vi.unstubAllEnvs();
  await prisma.configuracao.deleteMany({ where: { chave: { startsWith: "slack:" } } });
  await prisma.diario.deleteMany(); await prisma.aprovacao.deleteMany(); await prisma.aviso.deleteMany(); await prisma.leitura.deleteMany();
  await prisma.leiVersao.deleteMany(); await prisma.preferenciasUsuario.deleteMany(); await prisma.inscricaoPush.deleteMany(); await prisma.usuario.deleteMany();
  for (const [email, papel] of [["f@teste.com", "dono"], ["j@teste.com", "recepcao"]] as const) {
    await prisma.usuario.create({ data: { nome: papel === "dono" ? "Fabiano" : "Jaqueline", email, papel, senhaHash: await bcrypt.hash("senha-teste", 4) } });
    const r = await app.inject({ method: "POST", url: "/auth/login", payload: { email, senha: "senha-teste" } });
    cookies[papel] = `arena_sessao=${r.cookies.find((c) => c.name === "arena_sessao")!.value}`;
  }
});

afterAll(async () => { vi.unstubAllEnvs(); await app.close(); await prisma.$disconnect(); });

describe("Slack (canal interno)", () => {
  it("só aceita o endereço oficial de webhook do Slack", () => {
    expect(webhookValido("https://hooks.slack.com/services/T000/B000/abc123")).toBe(true);
    expect(webhookValido("https://exemplo.com/services/T000")).toBe(false);
    expect(webhookValido("http://hooks.slack.com/services/T000")).toBe(false);
    expect(webhookValido(undefined)).toBe(false);
  });

  it("nada sai antes de o Fabiano aprovar a primeira mensagem; a Jaqueline não aprova", async () => {
    vi.stubEnv("SLACK_WEBHOOK_URL", "https://hooks.slack.com/services/T000/B000/abc123");
    await prisma.aprovacao.create({ data: { agenteId: "financeiro", tipo: "x", titulo: "Lembrete para Carla", texto: "Oi Carla", referencia: "r", motivo: "m" } });
    expect(await conferirAvisosSlack(new Date(), enviar)).toBe(0);
    expect((await app.inject({ method: "PATCH", url: "/slack", headers: { cookie: cookies.dono }, payload: { ligado: true } })).statusCode).toBe(409);
    expect((await app.inject({ method: "POST", url: "/slack/aprovar", headers: { cookie: cookies.recepcao } })).statusCode).toBe(403);
    const ver = (await app.inject({ url: "/slack", headers: { cookie: cookies.dono } })).json();
    expect(ver).toMatchObject({ configurado: true, ligado: false });
    expect(enviadas).toHaveLength(0);

    const ok = await app.inject({ method: "POST", url: "/slack/aprovar", headers: { cookie: cookies.dono } });
    expect(ok.json()).toMatchObject({ ligado: true, aprovadoPor: "Fabiano" });
    expect(enviadas).toEqual([ver.rascunho]);
  });

  it("posta só contagens, nunca nomes, e uma vez por novidade", async () => {
    await prisma.configuracao.create({ data: { chave: "slack:config", valor: { ligado: true, aprovadoEm: new Date().toISOString(), aprovadoPor: "Fabiano" } } });
    const t0 = new Date(Date.now() - 120_000);
    await conferirAvisosSlack(t0, enviar); // primeira vez só marca
    await prisma.aprovacao.create({ data: { agenteId: "financeiro", tipo: "x", titulo: "Lembrete para Carla", texto: "Oi Carla, sua mensalidade de R$ 180", referencia: "r", motivo: "m", criadoEm: new Date(+t0 + 30_000) } });
    await prisma.aviso.create({ data: { agenteId: "operacoes", nivel: "aviso", titulo: "Touca acabando", texto: "Restam 2", referencia: "estoque:p1" } });
    await prisma.leitura.create({ data: { fonte: "aulas", inicio: new Date(+t0 + 20_000), fim: new Date(+t0 + 25_000), ok: false, erro: "Next Fit pediu login com verificação" } });
    const t1 = new Date(Date.now() + 60_000);
    await conferirAvisosSlack(t1, enviar);
    const tudo = enviadas.filter((t) => !/Arena!\*/.test(t)).join("\n");
    expect(enviadas.filter((t) => !/Arena!\*/.test(t))).toHaveLength(3);
    expect(tudo).toMatch(/1 item novo \(1 no total\)/);
    expect(tudo).toMatch(/Next Fit pediu login/);
    expect(tudo).toMatch(/Estoque baixo:\* 1 item/);
    expect(tudo).not.toMatch(/Carla|R\$|Touca/);
    enviadas.length = 0;
    await conferirAvisosSlack(new Date(+t1 + 60_000), enviar);
    expect(enviadas.filter((t) => !/Arena!\*/.test(t))).toHaveLength(0);
  });

  it("resumo das 7h e das 21h, uma vez em cada horário", async () => {
    await prisma.configuracao.create({ data: { chave: "slack:config", valor: { ligado: true, aprovadoEm: new Date().toISOString(), aprovadoPor: "Fabiano" } } });
    const sete = new Date(Date.UTC(2026, 11, 14, 10, 1)); // 7h01 em SP
    await conferirAvisosSlack(new Date(+sete - 3600_000), enviar);
    expect(await conferirAvisosSlack(sete, enviar)).toBe(1);
    expect(await conferirAvisosSlack(new Date(+sete + 120_000), enviar)).toBe(0);
    expect(enviadas[0]).toMatch(/Bom dia, Arena!/);
    expect(enviadas[0]).toMatch(/na fila de aprovação/);
  });
});

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import bcrypt from "bcryptjs";
import { prisma } from "@arena/db";
import { buildApp } from "../src/app";
import { createECDH, randomBytes } from "node:crypto";
import * as webpush from "web-push";
import { conferirAvisosPush, type Envio } from "../src/push";

let app: Awaited<ReturnType<typeof buildApp>>;
let chave: string | null = "BChavePublicaDeTeste";
const ck: Record<string, string> = {};
const ids: Record<string, string> = {};

beforeAll(async () => {
  if (!process.env.DATABASE_URL?.includes("test")) throw new Error("Use um banco de testes.");
  app = await buildApp({ jwtSecret: "x".repeat(40), loginsPorMinuto: 1000, syncJogoMs: 0, chavePush: () => chave });
});
beforeEach(async () => {
  chave = "BChavePublicaDeTeste";
  for (const t of ["inscricaoPush", "configuracao", "conquista", "aprovacao", "aviso", "preferenciasUsuario", "diario", "usuario"] as const) {
    await (prisma[t] as unknown as { deleteMany: () => Promise<unknown> }).deleteMany();
  }
  for (const [nome, papel] of [["Fabiano", "dono"], ["Jaqueline", "recepcao"]] as const) {
    ids[papel] = (await prisma.usuario.create({ data: { nome, email: `${papel}@t.com`, papel, senhaHash: await bcrypt.hash("senha-teste", 4) } })).id;
    const r = await app.inject({ method: "POST", url: "/auth/login", payload: { email: `${papel}@t.com`, senha: "senha-teste" } });
    ck[papel] = `arena_sessao=${r.cookies.find((c) => c.name === "arena_sessao")!.value}`;
  }
});
afterAll(async () => { await app.close(); await prisma.$disconnect(); });

const inscrever = (quem: "dono" | "recepcao", endpoint: string) =>
  app.inject({ method: "POST", url: "/push/inscricao", headers: { cookie: ck[quem] }, payload: { endpoint, keys: { p256dh: "chave-p256dh-teste", auth: "auth-teste" } } });

describe("notificações no celular", () => {
  it("guarda a inscrição de cada aparelho e diz a chave pública", async () => {
    expect((await app.inject({ method: "GET", url: "/push/chave", headers: { cookie: ck.dono } })).json()).toEqual({ chave: "BChavePublicaDeTeste" });
    expect((await inscrever("dono", "https://push.exemplo/a")).statusCode).toBe(201);
    expect((await inscrever("dono", "https://push.exemplo/a")).statusCode).toBe(201); // de novo: atualiza
    expect(await prisma.inscricaoPush.count()).toBe(1);
    await app.inject({ method: "DELETE", url: "/push/inscricao", headers: { cookie: ck.dono }, payload: { endpoint: "https://push.exemplo/a" } });
    expect(await prisma.inscricaoPush.count()).toBe(0);
    chave = null;
    expect((await inscrever("dono", "https://push.exemplo/b")).statusCode).toBe(409);
  });

  it("avisa a fila só com contagens, respeita quem desligou e apaga aparelho vencido", async () => {
    await inscrever("dono", "https://push.exemplo/dono");
    await inscrever("recepcao", "https://push.exemplo/recepcao");
    await inscrever("recepcao", "https://push.exemplo/velho");
    const t0 = new Date(Date.now() - 600_000);
    const enviados: { endpoint: string; corpo: string }[] = [];
    const enviar: Envio = async (i, corpo) => { enviados.push({ endpoint: i.endpoint, corpo }); return i.endpoint.endsWith("velho") ? 410 : 201; };
    expect(await conferirAvisosPush(t0, enviar)).toBe(0); // primeira vez só marca
    await prisma.aprovacao.create({ data: { agenteId: "financeiro", tipo: "lembrete_mensalidade", titulo: "Lembrete · Carla Mendes", texto: "Oi Carla!", referencia: "r1", motivo: "x", criadoEm: new Date(+t0 + 60_000) } });
    await prisma.aviso.create({ data: { agenteId: "sistema", referencia: "servico:robo", nivel: "alerta", titulo: "Robô do Next Fit parado", texto: "x" } });
    await prisma.preferenciasUsuario.create({ data: { usuarioId: ids.dono, notificacoes: { fila: false } } });
    const n = await conferirAvisosPush(new Date(Date.now() + 120_000), enviar);
    const fila = enviados.filter((e) => JSON.parse(e.corpo).tag === "fila");
    expect(fila.map((e) => e.endpoint).sort()).toEqual(["https://push.exemplo/recepcao", "https://push.exemplo/velho"]);
    expect(JSON.parse(fila[0].corpo)).toMatchObject({ titulo: "Fila de aprovação", corpo: "1 item novo para aprovar (1 no total).", link: "/#missoes" });
    const servico = enviados.filter((e) => JSON.parse(e.corpo).tag === "servicos");
    expect(servico.map((e) => e.endpoint)).toEqual(["https://push.exemplo/dono"]); // só o dono
    expect(enviados.some((e) => /Carla/.test(e.corpo))).toBe(false);
    expect(n).toBe(2);
    expect(await prisma.inscricaoPush.count({ where: { endpoint: "https://push.exemplo/velho" } })).toBe(0);
  });

  it("a biblioteca de push monta a requisição cifrada com chaves no formato do instalar.sh", async () => {
    const b64 = (b: Buffer) => b.toString("base64url");
    const vapid = createECDH("prime256v1"); vapid.generateKeys();
    const aparelho = createECDH("prime256v1"); aparelho.generateKeys();
    const req = await webpush.generateRequestDetails(
      { endpoint: "https://fcm.googleapis.com/fcm/send/teste", keys: { p256dh: b64(aparelho.getPublicKey()), auth: b64(randomBytes(16)) } },
      JSON.stringify({ titulo: "Fila de aprovação", corpo: "1 item novo para aprovar." }),
      { vapidDetails: { subject: "mailto:central@localhost", publicKey: b64(vapid.getPublicKey()), privateKey: b64(vapid.getPrivateKey()) } },
    );
    expect(req.method).toBe("POST");
    expect(String(req.headers.Authorization)).toMatch(/^vapid t=/);
    expect(String(req.body)).not.toMatch(/Fila de aprovação/); // vai cifrado
  });
});

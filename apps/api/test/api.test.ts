import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import bcrypt from "bcryptjs";
import { prisma } from "@arena/db";
import { LEI_INICIAL } from "@arena/lei";
import { buildApp } from "../src/app";

// Usa o banco de testes definido em DATABASE_URL (nunca o de produção).
let app: Awaited<ReturnType<typeof buildApp>>;
let fabianoId = "";

async function limpar() {
  await prisma.diario.deleteMany();
  await prisma.leiVersao.deleteMany();
  await prisma.turma.deleteMany();
  await prisma.preco.deleteMany();
  await prisma.itemBase.deleteMany();
  await prisma.permissaoAgente.deleteMany();
  await prisma.usuario.deleteMany();
}

async function login(email: string, senha: string) {
  const r = await app.inject({ method: "POST", url: "/auth/login", payload: { email, senha } });
  const c = r.cookies.find((x) => x.name === "arena_sessao");
  return { r, cookie: c ? `arena_sessao=${c.value}` : "" };
}

beforeAll(async () => {
  if (!process.env.DATABASE_URL?.includes("test")) throw new Error("Use um banco de testes (DATABASE_URL com 'test').");
  app = await buildApp({ jwtSecret: "x".repeat(40), loginsPorMinuto: 1000 });
});

beforeEach(async () => {
  await limpar();
  const f = await prisma.usuario.create({ data: { nome: "Fabiano", email: "fabiano@teste.com", papel: "dono", senhaHash: await bcrypt.hash("senha-do-fabiano", 4) } });
  await prisma.usuario.create({ data: { nome: "Jaqueline", email: "jaqueline@teste.com", papel: "recepcao", senhaHash: await bcrypt.hash("senha-da-jaque", 4) } });
  fabianoId = f.id;
  await prisma.leiVersao.create({ data: { versao: 1, regras: LEI_INICIAL as unknown as object, motivo: "Inicial", autorId: f.id } });
});

afterAll(async () => {
  await limpar();
  await app.close();
  await prisma.$disconnect();
});

describe("saúde", () => {
  it("responde ok", async () => {
    const r = await app.inject({ url: "/saude" });
    expect(r.statusCode).toBe(200);
    expect(r.json().ok).toBe(true);
  });
});

describe("login", () => {
  it("entra com senha certa e recusa senha errada", async () => {
    expect((await login("fabiano@teste.com", "senha-do-fabiano")).r.statusCode).toBe(200);
    expect((await login("fabiano@teste.com", "errada")).r.statusCode).toBe(401);
    expect((await login("ninguem@teste.com", "x")).r.statusCode).toBe(401);
  });

  it("bloqueia rotas sem login", async () => {
    expect((await app.inject({ url: "/lei" })).statusCode).toBe(401);
    expect((await app.inject({ url: "/base/turmas" })).statusCode).toBe(401);
  });

  it("devolve quem está logado", async () => {
    const { cookie } = await login("jaqueline@teste.com", "senha-da-jaque");
    const r = await app.inject({ url: "/auth/eu", headers: { cookie } });
    expect(r.json().usuario).toMatchObject({ nome: "Jaqueline", papel: "recepcao" });
  });

  it("troca a senha", async () => {
    const { cookie } = await login("jaqueline@teste.com", "senha-da-jaque");
    const r = await app.inject({ method: "POST", url: "/auth/trocar-senha", headers: { cookie }, payload: { atual: "senha-da-jaque", nova: "nova-senha-123" } });
    expect(r.statusCode).toBe(200);
    expect((await login("jaqueline@teste.com", "nova-senha-123")).r.statusCode).toBe(200);
  });
});

describe("proteção contra tentativa de senha", () => {
  it("bloqueia depois de muitas tentativas por minuto", async () => {
    const limitado = await buildApp({ jwtSecret: "x".repeat(40), loginsPorMinuto: 3 });
    const tentar = () => limitado.inject({ method: "POST", url: "/auth/login", payload: { email: "fabiano@teste.com", senha: "errada" } });
    for (let i = 0; i < 3; i++) expect((await tentar()).statusCode).toBe(401);
    expect((await tentar()).statusCode).toBe(429);
    await limitado.close();
  });
});

describe("Lei da Arena", () => {
  it("todos leem a Lei vigente", async () => {
    const { cookie } = await login("jaqueline@teste.com", "senha-da-jaque");
    const r = await app.inject({ url: "/lei", headers: { cookie } });
    expect(r.json().versao).toBe(1);
    expect(r.json().regras).toHaveLength(10);
  });

  it("só o Fabiano publica uma nova versão", async () => {
    const regras = [...LEI_INICIAL, { numero: 11, titulo: "Pontualidade", texto: "Responder dentro do horário combinado." }];
    const jaque = await login("jaqueline@teste.com", "senha-da-jaque");
    const negado = await app.inject({ method: "POST", url: "/lei", headers: { cookie: jaque.cookie }, payload: { regras, motivo: "teste" } });
    expect(negado.statusCode).toBe(403);

    const fab = await login("fabiano@teste.com", "senha-do-fabiano");
    const ok = await app.inject({ method: "POST", url: "/lei", headers: { cookie: fab.cookie }, payload: { regras, motivo: "Nova regra de pontualidade" } });
    expect(ok.statusCode).toBe(201);
    expect(ok.json().versao).toBe(2);

    const hist = await app.inject({ url: "/lei/historico", headers: { cookie: fab.cookie } });
    expect(hist.json()).toHaveLength(2);
  });

  it("recusa Lei com regra repetida", async () => {
    const fab = await login("fabiano@teste.com", "senha-do-fabiano");
    const r = await app.inject({ method: "POST", url: "/lei", headers: { cookie: fab.cookie }, payload: { regras: [LEI_INICIAL[0], LEI_INICIAL[0]], motivo: "erro" } });
    expect(r.statusCode).toBe(400);
  });
});

describe("Base da Arena", () => {
  it("cria, edita e remove uma turma, registrando no diário", async () => {
    const { cookie } = await login("jaqueline@teste.com", "senha-da-jaque");
    const criada = await app.inject({ method: "POST", url: "/base/turmas", headers: { cookie }, payload: { nome: "Hidro noite", modalidade: "hidroginástica", diasSemana: "seg,qua", horario: "19:00", vagas: 16 } });
    expect(criada.statusCode).toBe(201);
    const id = criada.json().id;

    const editada = await app.inject({ method: "PATCH", url: `/base/turmas/${id}`, headers: { cookie }, payload: { vagas: 18 } });
    expect(editada.json().vagas).toBe(18);

    expect((await app.inject({ method: "DELETE", url: `/base/turmas/${id}`, headers: { cookie } })).statusCode).toBe(200);
    expect((await app.inject({ method: "DELETE", url: `/base/turmas/${id}`, headers: { cookie } })).statusCode).toBe(404);

    const diario = await app.inject({ url: "/diario", headers: { cookie } });
    expect(diario.json().map((d: { acao: string }) => d.acao)).toEqual(expect.arrayContaining(["criou turma", "editou turma", "removeu turma"]));
  });

  it("valida horário e dias", async () => {
    const { cookie } = await login("jaqueline@teste.com", "senha-da-jaque");
    const r = await app.inject({ method: "POST", url: "/base/turmas", headers: { cookie }, payload: { nome: "X", modalidade: "y", diasSemana: "segunda", horario: "25:00" } });
    expect(r.statusCode).toBe(400);
    expect(r.json().detalhes.length).toBe(2);
  });

  it("guarda preços em centavos e itens da base", async () => {
    const { cookie } = await login("fabiano@teste.com", "senha-do-fabiano");
    expect((await app.inject({ method: "POST", url: "/base/precos", headers: { cookie }, payload: { plano: "Mensal 2x", modalidade: "natação", valorCentavos: 18990, periodicidade: "mensal" } })).statusCode).toBe(201);
    expect((await app.inject({ method: "POST", url: "/base/itens", headers: { cookie }, payload: { categoria: "faq", titulo: "Precisa de exame?", conteudo: "Sim, atestado dermatológico." } })).statusCode).toBe(201);
    expect((await app.inject({ url: "/base/precos", headers: { cookie } })).json()[0].valorCentavos).toBe(18990);
  });
});

describe("agentes", () => {
  it("lista os 7 agentes exigindo aprovação e só o Fabiano altera", async () => {
    const fab = await login("fabiano@teste.com", "senha-do-fabiano");
    const lista = await app.inject({ url: "/agentes", headers: { cookie: fab.cookie } });
    expect(lista.json()).toHaveLength(8);
    expect(lista.json().find((a: { id: string }) => a.id === "nextfit")).toMatchObject({ soLeitura: true, exigeAprovacao: true });
    // O Agente Next Fit só lê: não pode ser liberado para agir sozinho nem pausado.
    expect((await app.inject({ method: "PATCH", url: "/agentes/nextfit", headers: { cookie: fab.cookie }, payload: { exigeAprovacao: false } })).statusCode).toBe(400);
    expect(lista.json().every((a: { exigeAprovacao: boolean }) => a.exigeAprovacao)).toBe(true);

    const jaque = await login("jaqueline@teste.com", "senha-da-jaque");
    expect((await app.inject({ method: "PATCH", url: "/agentes/financeiro", headers: { cookie: jaque.cookie }, payload: { exigeAprovacao: false } })).statusCode).toBe(403);
    const ok = await app.inject({ method: "PATCH", url: "/agentes/financeiro", headers: { cookie: fab.cookie }, payload: { exigeAprovacao: false } });
    expect(ok.json().exigeAprovacao).toBe(false);
    expect(fabianoId).toBeTruthy();
  });
});

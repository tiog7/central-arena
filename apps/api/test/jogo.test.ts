import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import bcrypt from "bcryptjs";
import { prisma } from "@arena/db";
import { buildApp } from "../src/app";
import { nivelDe, planejarMissoes, sequencia, type Retrato } from "../src/jogo";

let app: Awaited<ReturnType<typeof buildApp>>;
let agora = new Date("2026-12-14T12:00:00Z"); // segunda, 9h em SP
const ck: Record<string, string> = {};
const vazio: Retrato = { aprovacoes: [], tarefas: [], avisos: [], pautas: [], posts: [], baseMudouEm: new Date("2026-12-01T12:00:00Z") };

beforeAll(async () => {
  if (!process.env.DATABASE_URL?.includes("test")) throw new Error("Use um banco de testes.");
  app = await buildApp({ jwtSecret: "x".repeat(40), loginsPorMinuto: 1000, agora: () => agora, syncJogoMs: 0 });
});

beforeEach(async () => {
  agora = new Date("2026-12-14T12:00:00Z");
  for (const t of ["missao", "pontosArena", "diaArena", "preferenciasUsuario", "aprovacao", "tarefa", "aviso", "post", "material", "pauta", "diario", "leiVersao", "usuario", "itemBase"] as const) {
    await (prisma[t] as unknown as { deleteMany: () => Promise<unknown> }).deleteMany();
  }
  await prisma.itemBase.create({ data: { categoria: "faq", titulo: "Horários", conteudo: "x" } });
  for (const [nome, papel] of [["Fabiano", "dono"], ["Jaqueline", "recepcao"]] as const) {
    await prisma.usuario.create({ data: { nome, email: `${papel}@t.com`, papel, senhaHash: await bcrypt.hash("senha-teste", 4) } });
    const r = await app.inject({ method: "POST", url: "/auth/login", payload: { email: `${papel}@t.com`, senha: "senha-teste" } });
    ck[papel] = `arena_sessao=${r.cookies.find((c) => c.name === "arena_sessao")!.value}`;
  }
});
afterAll(async () => { await app.close(); await prisma.$disconnect(); });

const pedir = (quem: "dono" | "recepcao", method: "GET" | "POST" | "PATCH" | "PUT", url: string, payload?: object) =>
  app.inject({ method, url, headers: { cookie: ck[quem] }, payload });

describe("plano de missões", () => {
  it("monta missões do que está pendente, para a pessoa certa", () => {
    const m = planejarMissoes({
      ...vazio,
      aprovacoes: [{ id: "a1", titulo: "Lembrete · Carla", motivo: "Vence amanhã.", situacao: "pendente", agenteId: "financeiro" }],
      tarefas: [{ id: "t1", titulo: "Comprar toucas", responsavel: "recepcao", prazo: new Date("2026-12-14T10:00:00Z"), criadaPor: "gerente" }],
      avisos: [
        { id: "v1", agenteId: "operacoes", nivel: "aviso", titulo: "Touca acabando", texto: "Restam 2." },
        { id: "v2", agenteId: "operacoes", nivel: "info", titulo: "3 sumidos", texto: "x" },
      ],
      posts: [{ id: "p1", tema: "Hidro", formato: "reel", situacao: "agendado", agendadoPara: new Date("2026-12-14T12:30:00Z"), publicadoEm: null, temDesempenho: false }],
    }, agora);
    const por = Object.fromEntries(m.map((x) => [x.chave, x]));
    expect(por["aprovar:a1"]).toMatchObject({ pontos: 10, para: "todos", agenteId: "financeiro" });
    expect(por["tarefa:t1"].motivo).toBe("Prazo passou: 14/12 às 07:00.");
    expect(por["aviso:v1"]).toMatchObject({ para: "recepcao", link: "#estoque", pontos: 15 });
    expect(por["aviso:v2"]).toBeUndefined(); // informação não vira missão
    expect(por["postar:p1"].motivo).toContain("09:30");
    expect(por["manutencao:estoque:2026-12"]).toBeDefined();
    expect(por["manutencao:base:2026-12"]).toBeUndefined(); // base mudou há menos de 60 dias
  });

  it("nível e sequência", () => {
    expect(nivelDe(0)).toEqual({ nivel: 1, noNivel: 0, paraProximo: 100 });
    expect(nivelDe(260)).toEqual({ nivel: 3, noNivel: 10, paraProximo: 200 });
    expect(sequencia(["2026-12-14", "2026-12-13", "2026-12-11"], "2026-12-14")).toBe(2);
    expect(sequencia(["2026-12-13", "2026-12-12"], "2026-12-14")).toBe(2); // hoje ainda não conta contra
    expect(sequencia(["2026-12-10"], "2026-12-14")).toBe(0);
  });
});

describe("missões no app", () => {
  it("aprovar de verdade conclui a missão e soma pontos para a Arena", async () => {
    const a = await prisma.aprovacao.create({ data: { agenteId: "financeiro", tipo: "lembrete_mensalidade", titulo: "Lembrete · Carla", texto: "Oi Carla!", referencia: "r1", motivo: "Vence amanhã." } });
    let r = (await pedir("recepcao", "GET", "/jogo/missoes")).json();
    expect(r.abertas.map((m: { titulo: string }) => m.titulo)).toContain("Aprovar: Lembrete · Carla");
    expect((await pedir("dono", "GET", "/jogo/estado")).json()).toMatchObject({ pontos: 0, nivel: 1, sequencia: 0 });

    await pedir("recepcao", "PATCH", `/aprovacoes/${a.id}`, { acao: "aprovar" });
    agora = new Date(agora.getTime() + 10_000);
    r = (await pedir("recepcao", "GET", "/jogo/missoes")).json();
    expect(r.feitasHoje.map((m: { titulo: string }) => m.titulo)).toEqual(["Aprovar: Lembrete · Carla"]);
    expect(r.abertas.map((m: { titulo: string }) => m.titulo)).toContain("Enviar pelo WhatsApp: Lembrete · Carla");
    // a missão de enviar é da recepção, não aparece para o Fabiano
    const doDono = (await pedir("dono", "GET", "/jogo/missoes")).json();
    expect(doDono.abertas.some((m: { origem: string }) => m.origem === "enviar")).toBe(false);
    const estado = (await pedir("dono", "GET", "/jogo/estado")).json();
    expect(estado).toMatchObject({ pontos: 10, pontosHoje: 10, sequencia: 1 });
  });

  it("missão de manutenção se conclui no botão; as outras, não", async () => {
    await prisma.tarefa.create({ data: { titulo: "Comprar toucas", responsavel: "recepcao", criadaPor: "gerente" } });
    const { abertas } = (await pedir("recepcao", "GET", "/jogo/missoes")).json();
    const manut = abertas.find((m: { origem: string }) => m.origem === "manutencao");
    const tarefa = abertas.find((m: { origem: string }) => m.origem === "tarefa");
    expect((await pedir("recepcao", "POST", `/jogo/missoes/${tarefa.id}/feito`)).statusCode).toBe(409);
    expect((await pedir("recepcao", "POST", `/jogo/missoes/${manut.id}/feito`)).json()).toMatchObject({ situacao: "concluida", concluidaPor: "Jaqueline" });
    expect((await pedir("recepcao", "POST", `/jogo/missoes/${manut.id}/feito`)).statusCode).toBe(409);
    expect((await prisma.pontosArena.findFirstOrThrow()).pontos).toBe(10);
    expect((await prisma.diario.findFirstOrThrow()).acao).toBe("concluiu a missão: Conferir os mínimos do estoque");
  });

  it("guarda as preferências de cada pessoa", async () => {
    expect((await pedir("dono", "GET", "/jogo/preferencias")).json()).toMatchObject({ modoJogo: true, som: false, tutorialVisto: false });
    await pedir("dono", "PUT", "/jogo/preferencias", { modoJogo: false, notificacoes: { fila: true } });
    expect((await pedir("dono", "GET", "/jogo/preferencias")).json()).toMatchObject({ modoJogo: false, notificacoes: { fila: true } });
    expect((await pedir("recepcao", "GET", "/jogo/preferencias")).json().modoJogo).toBe(true);
  });
  it("mapa da Arena: só contagens, sem nomes", async () => {
    await prisma.aprovacao.create({ data: { agenteId: "financeiro", tipo: "lembrete_mensalidade", titulo: "Lembrete · Carla Mendes", texto: "Oi Carla!", referencia: "r9", motivo: "Vence amanhã." } });
    await prisma.tarefa.create({ data: { titulo: "Ligar para Carla Mendes", responsavel: "recepcao", criadaPor: "gerente" } });
    await prisma.aviso.create({ data: { agenteId: "operacoes", nivel: "alerta", titulo: "Filtro da piscina", texto: "Conferir pressão.", referencia: "filtro" } });
    await pedir("recepcao", "GET", "/jogo/missoes");
    const r = await pedir("recepcao", "GET", "/jogo/mundo");
    expect(r.statusCode).toBe(200);
    const m = r.json();
    expect(m).toMatchObject({ financeiro: { pendentes: 1, aprovados: 0 }, tarefas: 1, avisos: 1, leituraOk: false });
    expect(typeof m.naAgua).toBe("number");
    expect(typeof m.estoque.baixo).toBe("number");
    expect(m.missoes).toBeGreaterThan(0);
    expect(r.body).not.toMatch(/Carla/);
    expect((await app.inject({ method: "GET", url: "/jogo/mundo" })).statusCode).toBe(401);
  });
});

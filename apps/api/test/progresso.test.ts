import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import bcrypt from "bcryptjs";
import { prisma } from "@arena/db";
import { buildApp } from "../src/app";
import { avaliarConquistas, saudeDaArena, type FatosConquista } from "../src/progresso";

let app: Awaited<ReturnType<typeof buildApp>>;
let agora = new Date("2026-12-14T15:00:00Z"); // segunda, 12h em SP
let ck = "";

beforeAll(async () => {
  if (!process.env.DATABASE_URL?.includes("test")) throw new Error("Use um banco de testes.");
  app = await buildApp({ jwtSecret: "x".repeat(40), loginsPorMinuto: 1000, agora: () => agora, syncJogoMs: 0 });
});

beforeEach(async () => {
  agora = new Date("2026-12-14T15:00:00Z");
  for (const t of ["conquista", "temporada", "configuracao", "missao", "pontosArena", "diaArena", "preferenciasUsuario", "aprovacao", "tarefa", "aviso", "post", "material", "pauta", "diario", "mensalidade", "acesso", "aula", "produto", "leiVersao", "usuario", "itemBase"] as const) {
    await (prisma[t] as unknown as { deleteMany: () => Promise<unknown> }).deleteMany();
  }
  await prisma.itemBase.create({ data: { categoria: "faq", titulo: "Horários", conteudo: "x" } });
  await prisma.usuario.create({ data: { nome: "Fabiano", email: "dono@t.com", papel: "dono", senhaHash: await bcrypt.hash("senha-teste", 4) } });
  const r = await app.inject({ method: "POST", url: "/auth/login", payload: { email: "dono@t.com", senha: "senha-teste" } });
  ck = `arena_sessao=${r.cookies.find((c) => c.name === "arena_sessao")!.value}`;
});
afterAll(async () => { await app.close(); await prisma.$disconnect(); });

const get = (url: string) => app.inject({ method: "GET", url, headers: { cookie: ck } });
const d = (s: string) => new Date(s);

describe("saúde da Arena", () => {
  it("quatro barras só com contagens, e 'sem dados' quando falta", () => {
    const b = saudeDaArena({
      mensalidades: [
        { situacao: "recebido", vencimento: d("2026-12-05T12:00:00Z") }, { situacao: "atrasado", vencimento: d("2026-12-08T12:00:00Z") },
        { situacao: "em_aberto", vencimento: d("2026-12-20T12:00:00Z") }, // ainda não venceu
        { situacao: "recebido", vencimento: d("2026-11-05T12:00:00Z") }, // mês passado
      ],
      aulas: [
        { nome: "Natação adulto", inicio: d("2026-12-12T12:00:00Z"), ocupadas: 8, vagas: 10 },
        { nome: "Hidroginástica", inicio: d("2026-12-13T12:00:00Z"), ocupadas: 4, vagas: 10 },
        { nome: "Jiu-jitsu kids", inicio: d("2026-12-13T12:00:00Z"), ocupadas: 0, vagas: 30 },
      ],
      produtos: [],
      posts: [{ situacao: "publicado", agendadoPara: d("2026-12-03T21:30:00Z") }, { situacao: "agendado", agendadoPara: d("2026-12-10T21:30:00Z") }, { situacao: "cancelado", agendadoPara: d("2026-12-11T21:30:00Z") }],
    }, agora);
    expect(b.map((x) => [x.id, x.pct])).toEqual([["caixa", 50], ["casa", 60], ["despensa", null], ["vitrine", 50]]);
    expect(b[0].texto).toBe("1 de 2 mensalidades do mês em dia.");
    expect(b[2].texto).toBe("Sem dados ainda.");
    expect(JSON.stringify(b)).not.toMatch(/R\$|\d+,\d\d/);
  });
});

describe("conquistas", () => {
  const base: FatosConquista = { mes: "2026-12", dia: 14, pontos: 0, nivel: 1, missoesConcluidas: 0, sequencia: 0, entradas7d: 0, reelsPublicados: 0, produtos: { total: 0, baixo: 0 }, mensalidadesNoMes: 0, atrasadas30: 0 };
  it("só marcos reais; as mensais levam o mês na chave", () => {
    expect(avaliarConquistas(base)).toEqual([]);
    const c = avaliarConquistas({ ...base, missoesConcluidas: 1, produtos: { total: 5, baixo: 0 }, dia: 26, mensalidadesNoMes: 40 });
    expect(c.map((x) => x.chave)).toEqual(["primeira-missao", "despensa-cheia:2026-12", "sem-atraso-30:2026-12"]);
    expect(c[1].titulo).toBe("Despensa cheia (dezembro)");
    expect(avaliarConquistas({ ...base, dia: 20, mensalidadesNoMes: 40 }).some((x) => x.chave.startsWith("sem-atraso"))).toBe(false);
  });

  it("no app: grava uma vez, registra no Diário e não usa nomes", async () => {
    const m = await prisma.missao.create({ data: { chave: "manutencao:x", origem: "manutencao", agenteId: "gerente", titulo: "Conferir mínimos", motivo: "x", pontos: 120, para: "todos", link: "#estoque", situacao: "concluida", concluidaEm: agora } });
    await prisma.pontosArena.create({ data: { pontos: 120, motivo: m.titulo, missaoId: m.id, criadoEm: agora } });
    await prisma.produto.create({ data: { nextfitId: "p1", descricao: "Touca", quantidade: 10, minimo: 3 } });
    await prisma.mensalidade.create({ data: { nextfitId: "m1", clienteNome: "Carla Mendes", vencimento: d("2026-12-02T12:00:00Z"), valorCentavos: 18900, situacao: "recebido" } });

    const r1 = (await get("/jogo/conquistas")).json();
    expect(r1.ganhas.map((g: { chave: string }) => g.chave).sort()).toEqual(["cem-pontos", "despensa-cheia:2026-12", "primeira-missao"]);
    expect(r1.aGanhar.some((a: { chave: string }) => a.chave === "nivel-5")).toBe(true);
    await get("/jogo/conquistas");
    expect(await prisma.conquista.count()).toBe(3);
    const diario = await prisma.diario.findMany({ orderBy: { acao: "asc" } });
    expect(diario.map((x) => x.acao)).toEqual([
      "a Arena chegou ao nível 2",
      "a Arena ganhou a conquista: 100 pontos",
      "a Arena ganhou a conquista: Despensa cheia (dezembro)",
      "a Arena ganhou a conquista: Primeira missão",
    ]);
    expect(JSON.stringify(r1)).not.toMatch(/Carla|189/);

    const s = (await get("/jogo/saude")).json();
    expect(s.find((b: { id: string }) => b.id === "caixa")).toMatchObject({ pct: 100, texto: "1 de 1 mensalidade do mês em dia." });
  });
});

describe("temporada", () => {
  it("mostra o mês parcial e guarda o anterior quando o mês vira", async () => {
    await prisma.pontosArena.create({ data: { pontos: 10, motivo: "Aprovar: x", criadoEm: d("2026-12-10T15:00:00Z") } });
    await prisma.pontosArena.create({ data: { pontos: 20, motivo: "Aprovar: y", criadoEm: d("2026-12-11T15:00:00Z") } });
    await prisma.acesso.create({ data: { nextfitId: "a1", clienteNome: "Carla Mendes", dataHora: d("2026-12-11T12:00:00Z"), liberado: true, contrato: "Natação" } });
    await prisma.acesso.create({ data: { nextfitId: "a2", clienteNome: "Rafa", dataHora: d("2026-12-11T12:00:00Z"), liberado: true, contrato: "Jiu-jitsu" } });
    let t = (await get("/jogo/temporada")).json();
    expect(t).toMatchObject({ mes: "2026-12", parcial: true });
    const carta = (id: string) => t.cartas.find((c: { id: string }) => c.id === id);
    expect(carta("pontos").valor).toBe("30");
    expect(carta("entradas").valor).toBe("1");
    expect(carta("melhor")).toMatchObject({ valor: "11/12", texto: "20 pontos num dia só." });
    expect(JSON.stringify(t)).not.toMatch(/Carla|Rafa/);

    agora = d("2027-01-02T15:00:00Z");
    t = (await get("/jogo/temporada?mes=2026-12")).json();
    expect(t.parcial).toBe(false);
    expect(await prisma.temporada.count()).toBe(1);
    expect(await prisma.diario.count({ where: { acao: "apresentou a temporada de dezembro" } })).toBe(1);
    expect((await get("/jogo/temporada")).json().meses).toEqual(["2027-01", "2026-12"]);
  });
});

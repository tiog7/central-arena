import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import bcrypt from "bcryptjs";
import { prisma } from "@arena/db";
import { buildApp } from "../src/app";

let app: Awaited<ReturnType<typeof buildApp>>;
let cookie = "";

beforeAll(async () => {
  if (!process.env.DATABASE_URL?.includes("test")) throw new Error("Use um banco de testes.");
  app = await buildApp({ jwtSecret: "x".repeat(40), loginsPorMinuto: 1000 });
});

beforeEach(async () => {
  await prisma.diario.deleteMany(); await prisma.leiVersao.deleteMany(); await prisma.usuario.deleteMany();
  await prisma.aprovacao.deleteMany(); await prisma.aviso.deleteMany(); await prisma.recado.deleteMany();
  await prisma.tarefa.deleteMany(); await prisma.execucao.deleteMany();
  await prisma.usuario.create({ data: { nome: "Fabiano", email: "f@teste.com", papel: "dono", senhaHash: await bcrypt.hash("senha-teste", 4) } });
  await prisma.usuario.create({ data: { nome: "Jaqueline", email: "j@teste.com", papel: "recepcao", senhaHash: await bcrypt.hash("senha-teste", 4) } });
  const r = await app.inject({ method: "POST", url: "/auth/login", payload: { email: "j@teste.com", senha: "senha-teste" } });
  cookie = `arena_sessao=${r.cookies.find((c) => c.name === "arena_sessao")!.value}`;
});

afterAll(async () => { await app.close(); await prisma.$disconnect(); });

const pedir = (method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: object) =>
  app.inject({ method, url, headers: { cookie }, payload });

describe("fila de aprovações", () => {
  it("aprova com edição, marca como enviado e registra tudo no diário", async () => {
    const a = await prisma.aprovacao.create({
      data: { agenteId: "financeiro", tipo: "lembrete_mensalidade", titulo: "Lembrete para Carla", texto: "Oi Carla, tudo bem?", referencia: "m1:2026-12-15:vence_em_breve", motivo: "Vence em 1 dia." },
    });
    expect((await pedir("GET", "/aprovacoes")).json()).toHaveLength(1);

    let r = await pedir("PATCH", `/aprovacoes/${a.id}`, { acao: "aprovar", texto: "Oi Carla! Tudo bem?" });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ situacao: "aprovada", texto: "Oi Carla! Tudo bem?", decididoPor: "Jaqueline" });
    expect((await pedir("GET", "/aprovacoes")).json()).toHaveLength(0);

    // não dá para aprovar de novo nem reabrir o que não foi recusado
    expect((await pedir("PATCH", `/aprovacoes/${a.id}`, { acao: "aprovar" })).statusCode).toBe(409);
    expect((await pedir("PATCH", `/aprovacoes/${a.id}`, { acao: "reabrir" })).statusCode).toBe(409);

    r = await pedir("PATCH", `/aprovacoes/${a.id}`, { acao: "enviada" });
    expect(r.json().situacao).toBe("enviada");

    const diario = await prisma.diario.findMany({ orderBy: { criadoEm: "asc" } });
    expect(diario.map((d) => d.acao)).toEqual(["aprovou com edição: Lembrete para Carla", "marcou como enviado: Lembrete para Carla"]);
  });

  it("recusa com motivo e pode reabrir", async () => {
    const a = await prisma.aprovacao.create({ data: { agenteId: "financeiro", tipo: "x", titulo: "T", texto: "Texto longo", referencia: "r", motivo: "m" } });
    expect((await pedir("PATCH", `/aprovacoes/${a.id}`, { acao: "recusar", motivo: "Já pagou no balcão" })).json().situacao).toBe("recusada");
    expect((await prisma.diario.findFirstOrThrow()).motivo).toBe("Já pagou no balcão");
    expect((await pedir("PATCH", `/aprovacoes/${a.id}`, { acao: "reabrir" })).json().situacao).toBe("pendente");
    expect((await pedir("PATCH", `/aprovacoes/nao-existe`, { acao: "aprovar" })).statusCode).toBe(404);
  });
});

describe("avisos", () => {
  it("lista só os abertos e resolve", async () => {
    const a = await prisma.aviso.create({ data: { agenteId: "operacoes", nivel: "alerta", titulo: "Toucas acabaram", texto: "0 no estoque", referencia: "estoque:1" } });
    expect((await pedir("GET", "/avisos")).json()).toHaveLength(1);
    await pedir("PATCH", `/avisos/${a.id}`, { resolvido: true });
    expect((await pedir("GET", "/avisos")).json()).toHaveLength(0);
    expect((await pedir("GET", "/avisos?todos=true")).json()).toHaveLength(1);
    expect((await pedir("GET", "/avisos?todos=false")).json()).toHaveLength(0);
  });
});

describe("recados e tarefas", () => {
  it("deixa recado com autor certo e cria, conclui e apaga tarefa", async () => {
    const r = await pedir("POST", "/recados", { texto: "Fabiano, o aquecedor fez barulho de novo", para: "dono" });
    expect(r.statusCode).toBe(201);
    expect((await pedir("GET", "/recados")).json()[0]).toMatchObject({ autorNome: "Jaqueline", para: "dono" });
    expect((await pedir("POST", "/recados", { texto: "  " })).statusCode).toBe(400);

    const t = (await pedir("POST", "/tarefas", { titulo: "Chamar técnico do aquecedor", responsavel: "dono", prazo: "2026-12-15T10:00:00-03:00" })).json();
    let lista = (await pedir("GET", "/tarefas")).json();
    expect(lista[0]).toMatchObject({ titulo: "Chamar técnico do aquecedor", responsavelNome: "Fabiano" });

    await pedir("PATCH", `/tarefas/${t.id}`, { feita: true });
    expect((await pedir("GET", "/tarefas")).json()).toHaveLength(0);
    lista = (await pedir("GET", "/tarefas?feitas=true")).json();
    expect(lista[0].feita).toBe(true);

    expect((await pedir("DELETE", `/tarefas/${t.id}`)).statusCode).toBe(204);
    expect((await pedir("POST", "/tarefas", { titulo: "x", responsavel: "aluno" })).statusCode).toBe(400);
  });
});

describe("atividade dos agentes", () => {
  it("junta última ação, pendências, avisos e rodadas por agente", async () => {
    await prisma.diario.create({ data: { ator: "financeiro", acao: "preparou 2 lembretes" } });
    await prisma.aprovacao.create({ data: { agenteId: "financeiro", tipo: "x", titulo: "T", texto: "Texto", referencia: "r", motivo: "m" } });
    await prisma.aviso.create({ data: { agenteId: "operacoes", nivel: "aviso", titulo: "A", texto: "B", referencia: "r" } });
    await prisma.execucao.create({ data: { chave: "gerente:recados", ultimaEm: new Date(), ok: true } });
    const r = (await pedir("GET", "/agentes/atividade")).json();
    expect(r.financeiro).toMatchObject({ ultimaAcao: { acao: "preparou 2 lembretes" }, pendentes: 1 });
    expect(r.operacoes.avisos).toBe(1);
    expect(r.gerente.execucoes[0].chave).toBe("gerente:recados");
  });

  it("Agente Next Fit: estado, última leitura de cada fonte e leituras certas de hoje", async () => {
    await prisma.leitura.deleteMany();
    const agora = new Date();
    await prisma.execucao.create({ data: { chave: "batimento:robo", ultimaEm: agora, ok: true } });
    await prisma.leitura.create({ data: { fonte: "acessos", inicio: new Date(+agora - 20_000), fim: new Date(+agora - 15_000), ok: true, itens: 12 } });
    await prisma.leitura.create({ data: { fonte: "aulas", inicio: new Date(+agora - 50_000), fim: new Date(+agora - 45_000), ok: true, itens: 64 } });
    let r = (await pedir("GET", "/agentes/atividade")).json();
    expect(r.nextfit.nextfit).toMatchObject({ estado: "lendo", certasHoje: 2 });
    expect(r.nextfit.nextfit.fontes.map((f: { fonte: string; itens: number }) => [f.fonte, f.itens])).toEqual([["aulas", 64], ["acessos", 12]]);
    await prisma.leitura.create({ data: { fonte: "mensalidades", inicio: new Date(+agora - 5_000), fim: agora, ok: false, itens: 0, erro: "Next Fit pediu login com verificação: o Fabiano precisa entrar uma vez à mão." } });
    r = (await pedir("GET", "/agentes/atividade")).json();
    expect(r.nextfit.nextfit.estado).toBe("esperando_login");
    await prisma.execucao.update({ where: { chave: "batimento:robo" }, data: { ultimaEm: new Date(+agora - 10 * 60_000) } });
    r = (await pedir("GET", "/agentes/atividade")).json();
    expect(r.nextfit.nextfit.estado).toBe("parado");
    expect(JSON.stringify(r.nextfit)).not.toMatch(/Carla|Maria/); // só contagens
    await prisma.leitura.deleteMany();
  });
});

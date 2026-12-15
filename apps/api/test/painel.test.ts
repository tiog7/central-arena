import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import bcrypt from "bcryptjs";
import { prisma } from "@arena/db";
import { buildApp } from "../src/app";
import { ocupacaoPorHorario } from "../src/painel";

let app: Awaited<ReturnType<typeof buildApp>>;
const cookies: Record<string, string> = {};
const agora = new Date("2026-12-16T15:00:00Z"); // quarta, 12h em SP

beforeAll(async () => {
  if (!process.env.DATABASE_URL?.includes("test")) throw new Error("Use um banco de testes.");
  app = await buildApp({ jwtSecret: "x".repeat(40), loginsPorMinuto: 1000, agora: () => agora });
});

beforeEach(async () => {
  await prisma.diario.deleteMany(); await prisma.leiVersao.deleteMany(); await prisma.preferenciasUsuario.deleteMany(); await prisma.inscricaoPush.deleteMany();
  await prisma.usuario.deleteMany(); await prisma.aula.deleteMany(); await prisma.acesso.deleteMany();
  await prisma.mensalidade.deleteMany(); await prisma.produto.deleteMany(); await prisma.tarefa.deleteMany(); await prisma.leitura.deleteMany();
  for (const [email, papel] of [["f@teste.com", "dono"], ["j@teste.com", "recepcao"]] as const) {
    await prisma.usuario.create({ data: { nome: papel, email, papel, senhaHash: await bcrypt.hash("senha-teste", 4) } });
    const r = await app.inject({ method: "POST", url: "/auth/login", payload: { email, senha: "senha-teste" } });
    cookies[papel] = `arena_sessao=${r.cookies.find((c) => c.name === "arena_sessao")!.value}`;
  }
});

afterAll(async () => { await app.close(); await prisma.$disconnect(); });

describe("painel Como a Arena está", () => {
  it("ocupação média por horário, sem jiu-jítsu", () => {
    const h = (hh: number) => new Date(Date.UTC(2026, 11, 16, hh + 3));
    const r = ocupacaoPorHorario([
      { nome: "Hidro", inicio: h(7), ocupadas: 8, vagas: 16 }, { nome: "Hidro", inicio: h(7), ocupadas: 16, vagas: 16 },
      { nome: "Jiu-jitsu", inicio: h(7), ocupadas: 1, vagas: 20 }, { nome: "Natação", inicio: h(19), ocupadas: 9, vagas: 10 },
    ], (d) => (d.getUTCHours() - 3) * 60);
    expect(r).toEqual([{ horario: "07:00", ocupacao: 75, aulas: 2, ocupadas: 24, vagas: 32 }, { horario: "19:00", ocupacao: 90, aulas: 1, ocupadas: 9, vagas: 10 }]);
  });

  it("entradas desta semana × passada, mensalidades e valores só para o dono, sem nomes", async () => {
    await prisma.acesso.createMany({ data: [
      { nextfitId: "a1", clienteNome: "Carla Teste", dataHora: new Date("2026-12-14T11:00:00Z"), liberado: true },
      { nextfitId: "a2", clienteNome: "Carla Teste", dataHora: new Date("2026-12-16T11:00:00Z"), liberado: true },
      { nextfitId: "a3", clienteNome: "Bruno Teste", dataHora: new Date("2026-12-07T11:00:00Z"), liberado: true },
      { nextfitId: "a4", clienteNome: "Bruno Teste", dataHora: new Date("2026-12-16T12:00:00Z"), liberado: false },
    ] });
    await prisma.mensalidade.createMany({ data: [
      { nextfitId: "m1", clienteNome: "Carla Teste", vencimento: new Date("2026-12-05T15:00:00Z"), valorCentavos: 20000, recebidoCentavos: 20000, situacao: "recebido" },
      { nextfitId: "m2", clienteNome: "Bruno Teste", vencimento: new Date("2026-12-10T15:00:00Z"), valorCentavos: 18000, situacao: "atrasado" },
      { nextfitId: "m3", clienteNome: "Dani Teste", vencimento: new Date("2026-12-20T15:00:00Z"), valorCentavos: 22000, situacao: "em_aberto" },
    ] });
    await prisma.produto.createMany({ data: [{ nextfitId: "p1", descricao: "Touca", quantidade: 0 }, { nextfitId: "p2", descricao: "Óculos", quantidade: 2 }, { nextfitId: "p3", descricao: "Squeeze", quantidade: 9 }] });
    await prisma.tarefa.createMany({ data: [{ titulo: "x", responsavel: "dono", prazo: new Date("2026-12-15T12:00:00Z"), criadaPor: "gerente" }, { titulo: "y", responsavel: "recepcao", criadaPor: "gerente" }] });

    const dono = (await app.inject({ url: "/painel", headers: { cookie: cookies.dono } })).json();
    expect(dono.entradas.dias.map((d: { dia: string; estaSemana: number | null; semanaPassada: number }) => [d.dia, d.estaSemana, d.semanaPassada]).slice(0, 4))
      .toEqual([["seg", 1, 1], ["ter", 0, 0], ["qua", 1, 0], ["qui", null, 0]]);
    expect(dono.entradas).toMatchObject({ estaSemana: 2, semanaPassadaMesmoPeriodo: 1 });
    expect(dono.mensalidades).toEqual({ recebidas: { quantidade: 1, centavos: 20000 }, aVencer: { quantidade: 1, centavos: 22000 }, atrasadas: { quantidade: 1, centavos: 18000 } });
    expect(dono.estoque).toEqual({ itens: 3, abaixo: 1, zerados: 1 });
    expect(dono.tarefas).toMatchObject({ abertas: 2, atrasadas: 1 });
    expect(JSON.stringify(dono)).not.toMatch(/Teste|Touca/);

    const recep = (await app.inject({ url: "/painel", headers: { cookie: cookies.recepcao } })).json();
    expect(recep.mensalidades.recebidas).toEqual({ quantidade: 1 });
  });
});

import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@arena/db";
import * as z from "zod/v4";
import { devidas } from "../src/agenda";
import { MODELOS_PADRAO, modeloValido, planejar, preencher, rodarFinanceiro } from "../src/financeiro";
import { avaliar, rodarOperacoes } from "../src/operacoes";
import { enviarResumo, lembrarPrazos, prazoDe, processarRecados } from "../src/gerente";
import type { Redator } from "../src/ia";
import { primeiroNome, semanaIso } from "../src/comum";

// Horários em São Paulo (-03:00).
const sp = (s: string) => new Date(`${s}:00-03:00`);
const AGORA = sp("2026-12-14T09:00"); // segunda

/** Redator falso: devolve o que o teste mandar e guarda os pedidos (para conferir o que saiu da central). */
function redatorFalso(resposta: unknown) {
  const pedidos: string[] = [];
  const r: Redator = { async pedir(_a, pedido, esquema) { pedidos.push(pedido); const p = (esquema as z.ZodType).safeParse(resposta); return (p.success ? p.data : null) as never; } };
  return { r, pedidos };
}

const limpar = async () => {
  await prisma.post.deleteMany(); await prisma.material.deleteMany(); await prisma.pauta.deleteMany(); await prisma.configuracao.deleteMany();
  await prisma.aprovacao.deleteMany(); await prisma.aviso.deleteMany(); await prisma.recado.deleteMany(); await prisma.tarefa.deleteMany();
  await prisma.execucao.deleteMany(); await prisma.diario.deleteMany(); await prisma.mensalidade.deleteMany(); await prisma.produto.deleteMany();
  await prisma.leitura.deleteMany(); await prisma.acesso.deleteMany(); await prisma.aula.deleteMany(); await prisma.cliente.deleteMany();
  await prisma.leiVersao.deleteMany(); await prisma.usuario.deleteMany();
};

beforeEach(async () => {
  if (!process.env.DATABASE_URL?.includes("test")) throw new Error("Use um banco de testes.");
  await limpar();
});
afterAll(async () => { await limpar(); await prisma.$disconnect(); });

describe("Financeiro", () => {
  const m = (id: string, venc: string, situacao: string, extra = {}) =>
    ({ id, clienteNome: `Aluno ${id}`, descricao: "Natação adulto", vencimento: sp(venc), valorCentavos: 18900, situacao, ...extra });

  it("escolhe a etapa certa e passa atraso longo para uma pessoa", () => {
    const { lembretes, encaminhar } = planejar([
      m("a", "2026-12-16T12:00", "em_aberto"), // vence em 2 dias
      m("b", "2026-12-10T12:00", "atrasado"), // 4 dias
      m("c", "2026-11-30T12:00", "atrasado"), // 14 dias
      m("g", "2026-11-25T12:00", "atrasado"), // 19 dias: ainda lembrete
      m("h", "2026-11-24T12:00", "atrasado"), // 20 dias: conversa de pessoa (decisão de 15/12/2026)
      m("d", "2026-11-01T12:00", "atrasado"), // 43 dias
      m("e", "2026-12-25T12:00", "em_aberto"), // longe ainda
      m("f", "2026-12-10T12:00", "atrasado", { descricao: "Jiu-jitsu kids" }),
    ], AGORA);
    expect(lembretes.map((l) => [l.mensalidade.id, l.etapa])).toEqual([["a", "vence_em_breve"], ["b", "atrasada_leve"], ["c", "atrasada"], ["g", "atrasada"]]);
    expect(encaminhar.map((e) => e.mensalidade.id)).toEqual(["h", "d"]);
  });

  it("só aceita modelos com os três marcadores e preenche no tom certo", () => {
    expect(modeloValido(MODELOS_PADRAO.atrasada)).toBe(true);
    expect(modeloValido("Oi {nome}, pague {valor} até {vencimento} ou {multa}")).toBe(false);
    expect(modeloValido("Oi {nome}, sua mensalidade venceu.")).toBe(false);
    const t = preencher(MODELOS_PADRAO.vence_em_breve, m("a", "2026-12-16T12:00", "em_aberto", { clienteNome: "Dona Marta Silva" }));
    expect(t).toContain("Dona Marta");
    expect(t).toContain("R$ 189,00");
    expect(t).toContain("16/12");
    expect(primeiroNome("Carla Mendes")).toBe("Carla");
  });

  it("prepara lembretes uma vez só, sem mandar nome nem valor para o Claude, e retira quem pagou", async () => {
    await prisma.mensalidade.createMany({ data: [
      { nextfitId: "1", ...m("x1", "2026-12-10T12:00", "atrasado", { clienteNome: "Rafael Souza" }) },
      { nextfitId: "2", ...m("x2", "2026-11-01T12:00", "atrasado", { clienteNome: "Pedro Alves" }) },
      { nextfitId: "3", ...m("x3", "2026-11-22T12:00", "atrasado", { clienteNome: "Lia Rocha" }) },
    ].map(({ id, ...r }) => ({ id, ...r })) });
    await prisma.cliente.create({ data: { nome: "Rafael Souza", telefone: "5511999990000" } });
    const ia = { vence_em_breve: MODELOS_PADRAO.vence_em_breve, atrasada_leve: "Olá {nome}! A mensalidade de {vencimento} ({valor}) ficou em aberto. Se já pagou, desconsidere. 💙", atrasada: "sem marcadores" };
    const { r, pedidos } = redatorFalso(ia);

    const res = await rodarFinanceiro(prisma, r, AGORA);
    // a de 01/11 venceu há mais de 30 dias: pela regra do Fabiano (14/12/2026) já não conta, nem vira aviso;
    // a de 22/11 (22 dias) vira aviso de conversar com o aluno (a partir de 20 dias, decisão de 15/12/2026)
    expect(res).toMatchObject({ novos: 1, encaminhados: 1, comIa: true });
    expect(pedidos.join(" ")).not.toMatch(/Rafael|Pedro|Lia|189/);
    const ap = await prisma.aprovacao.findFirstOrThrow();
    expect(ap).toMatchObject({ situacao: "pendente", para: "Rafael Souza", telefone: "5511999990000", agenteId: "financeiro" });
    expect(ap.texto).toBe("Olá Rafael! A mensalidade de 10/12 (R$ 189,00) ficou em aberto. Se já pagou, desconsidere. 💙");
    expect(await prisma.aviso.count({ where: { agenteId: "financeiro", resolvido: false } })).toBe(1);
    expect((await prisma.aviso.findFirstOrThrow()).titulo).toBe("Conversar com Lia Rocha");

    // segunda rodada no mesmo dia não repete
    expect((await rodarFinanceiro(prisma, r, AGORA)).novos).toBe(0);
    expect(await prisma.aprovacao.count()).toBe(1);

    // pagou: o lembrete pendente sai da fila
    await prisma.mensalidade.updateMany({ data: { situacao: "recebido" } });
    const r3 = await rodarFinanceiro(prisma, null, AGORA);
    expect(r3.vencidas).toBe(1);
    expect((await prisma.aprovacao.findFirstOrThrow()).situacao).toBe("vencida");
    expect(await prisma.aviso.count({ where: { resolvido: false } })).toBe(0);
    expect(await prisma.diario.count({ where: { ator: "financeiro" } })).toBeGreaterThanOrEqual(2);
  });
});

describe("Operações", () => {
  it("avisa estoque baixo, leitura parada e sumidos; fecha quando resolve", async () => {
    const planos = avaliar({
      produtos: [{ id: "p1", descricao: "Touca", quantidade: 0, minimo: 5 }, { id: "p2", descricao: "Óculos", quantidade: 9, minimo: 3 }],
      leituras: [{ fonte: "aulas", ultimaOk: sp("2026-12-14T08:50"), ultimaFalhou: false, erro: null }, { fonte: "acessos", ultimaOk: sp("2026-12-14T07:00"), ultimaFalhou: true, erro: "tela mudou" }],
      sumidos: [{ nome: "Ana", dias: 20 }], historicoDias: 30, agora: AGORA,
    });
    expect(planos.map((p) => p.referencia)).toEqual(["estoque:p1", "leitura:acessos", "leitura:mensalidades", "leitura:estoque", `sumidos:${semanaIso(AGORA)}`]);
    expect(planos[0]).toMatchObject({ nivel: "alerta", titulo: "Touca acabou" });
    expect(planos[1].texto).toContain("tela mudou");

    // Arena fechada: leitura parada não vira alerta de madrugada
    expect(avaliar({ produtos: [], leituras: [], sumidos: [], historicoDias: 0, agora: sp("2026-12-14T03:00") })).toEqual([]);

    await prisma.produto.create({ data: { nextfitId: "p1", descricao: "Touca", quantidade: 1, minimo: 5, precoCentavos: 3500 } });
    for (const fonte of ["aulas", "acessos", "mensalidades", "estoque"]) await prisma.leitura.create({ data: { fonte, ok: true, fim: sp("2026-12-14T08:55") } });
    expect((await rodarOperacoes(prisma, AGORA)).novos).toBe(1);
    expect((await rodarOperacoes(prisma, AGORA)).novos).toBe(0);
    await prisma.produto.updateMany({ data: { quantidade: 10 } });
    expect((await rodarOperacoes(prisma, AGORA)).fechados).toBe(1);
    expect(await prisma.aviso.count({ where: { resolvido: false } })).toBe(0);
  });
});

describe("Gerente", () => {
  it("transforma recado em tarefa com prazo, lembra o prazo e resume o dia", async () => {
    const fab = await prisma.usuario.create({ data: { nome: "Fabiano", email: "f@t.com", papel: "dono", senhaHash: "x" } });
    await prisma.usuario.create({ data: { nome: "Jaqueline", email: "j@t.com", papel: "recepcao", senhaHash: "x" } });
    await prisma.recado.create({ data: { autor: fab.id, autorNome: "Fabiano", para: "recepcao", texto: "Jaque, compra 10 toucas até amanhã às 8h", criadoEm: sp("2026-12-14T08:58") } });
    const { r } = redatorFalso({ tarefas: [{ titulo: "Comprar 10 toucas", responsavel: "recepcao", prazo: "2026-12-15T08:00" }] });

    const res = await processarRecados(prisma, r, sp("2026-12-14T08:50"), AGORA);
    expect(res).toEqual({ recados: 1, tarefas: 1 });
    const t = await prisma.tarefa.findFirstOrThrow();
    expect(t).toMatchObject({ titulo: "Comprar 10 toucas", responsavel: "recepcao", criadaPor: "gerente" });
    expect(t.prazo?.toISOString()).toBe("2026-12-15T11:00:00.000Z");
    expect((await prisma.recado.findFirstOrThrow({ where: { autor: "gerente" } })).texto).toContain("Comprar 10 toucas (Jaqueline");

    // o recado do próprio Gerente não vira tarefa de novo
    expect((await processarRecados(prisma, r, AGORA, new Date(AGORA.getTime() + 60_000))).recados).toBe(0);

    expect(await lembrarPrazos(prisma, AGORA)).toBe(1);
    expect(await lembrarPrazos(prisma, new Date(AGORA.getTime() + 3600_000))).toBe(0); // não repete na mesma manhã

    const resumo = await enviarResumo(prisma, "manha", AGORA);
    expect(resumo).toContain("Bom dia!");
    expect(resumo).toContain("Tarefas de Jaqueline: 1");
  });

  it("aceita só prazos no formato combinado", () => {
    expect(prazoDe("2026-12-15", AGORA)?.toISOString()).toBe("2026-12-15T21:00:00.000Z");
    expect(prazoDe("amanhã", AGORA)).toBeNull();
    expect(prazoDe("2020-01-01T10:00", AGORA)).toBeNull();
  });
});

describe("agenda", () => {
  it("roda cada rotina na hora certa e retoma depois de reiniciar", () => {
    const tudo = devidas({ ultimas: {}, agora: AGORA, leituraMensalidades: null });
    expect(tudo).toEqual([
      "operacoes:rodada", "financeiro:rodada", "gerente:recados", "gerente:prazos", "gerente:resumo-manha",
      "pesquisa:semanal", "producao:roteiros", "producao:edicao", "publicacao:agenda",
    ]);
    const depois = devidas({
      ultimas: { "operacoes:rodada": sp("2026-12-14T08:58"), "financeiro:rodada": sp("2026-12-14T08:01"), "gerente:recados": sp("2026-12-14T08:59:30"), "gerente:prazos": sp("2026-12-14T08:45"), "gerente:resumo-manha": sp("2026-12-14T07:00"),
        "pesquisa:semanal": sp("2026-12-14T08:00"), "producao:roteiros": sp("2026-12-14T08:59:30"), "producao:edicao": sp("2026-12-14T08:59:50"), "publicacao:agenda": sp("2026-12-14T08:58") },
      agora: AGORA, leituraMensalidades: sp("2026-12-14T08:30"),
    });
    expect(depois).toEqual(["financeiro:rodada"]); // leitura nova de mensalidades depois da última rodada
    // servidor voltou à tarde: não manda o resumo da manhã atrasado
    expect(devidas({ ultimas: {}, agora: sp("2026-12-14T15:00"), leituraMensalidades: null })).not.toContain("gerente:resumo-manha");
    expect(devidas({ ultimas: {}, agora: sp("2026-12-14T21:05"), leituraMensalidades: null })).toContain("gerente:resumo-noite");
    // pesquisa: uma vez por semana, a partir de segunda às 8h
    expect(devidas({ ultimas: { "pesquisa:semanal": sp("2026-12-14T08:00") }, agora: sp("2026-12-18T10:00"), leituraMensalidades: null })).not.toContain("pesquisa:semanal");
    expect(devidas({ ultimas: { "pesquisa:semanal": sp("2026-12-14T08:00") }, agora: sp("2026-12-21T08:30"), leituraMensalidades: null })).toContain("pesquisa:semanal");
  });
});

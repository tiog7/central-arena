import { describe, expect, it } from "vitest";
import { aulaDaEntrada, ehJiuJitsu, montarPainelAcessos, montarPiscina, montarSemanasRecebidas } from "../src/aoVivo";
import { dataLocal, diaArena, horaLocal } from "../src/hora";

// Horários em São Paulo (-03:00).
const sp = (hhmm: string, dia = "2026-12-14") => new Date(`${dia}T${hhmm}:00-03:00`);
const aula = (id: string, nome: string, ini: string, fim: string, extra = {}) =>
  ({ id, nome, inicio: sp(ini), fim: sp(fim), ocupadas: 8, vagas: 12, professor: "Prof. Ana", ...extra });
const entrada = (id: string, nome: string, hhmm: string, extra = {}) =>
  ({ id, clienteNome: nome, dataHora: sp(hhmm), liberado: true, contrato: "Natação adulto", ...extra });

describe("horário da Arena", () => {
  it("usa America/Sao_Paulo, não o fuso do servidor", () => {
    expect(dataLocal(new Date("2026-12-14T02:30:00Z"))).toBe("2026-12-13");
    expect(horaLocal(new Date("2026-12-14T02:30:00Z"))).toBe(23);
    const { inicio, fim } = diaArena("2026-12-14");
    expect(inicio.toISOString()).toBe("2026-12-14T03:00:00.000Z");
    expect(fim.toISOString()).toBe("2026-12-15T03:00:00.000Z");
  });
});

describe("jiu-jitsu fica de fora", () => {
  it("reconhece variações do nome", () => {
    expect(ehJiuJitsu("Jiu-Jítsu Kids")).toBe(true);
    expect(ehJiuJitsu("BJJ adulto")).toBe(true);
    expect(ehJiuJitsu("Hidroginástica")).toBe(false);
    expect(ehJiuJitsu(null)).toBe(false);
  });
});

describe("piscina ao vivo", () => {
  const aulas = [
    aula("n18", "Natação adulto", "18:00", "18:50"),
    aula("h19", "Hidroginástica", "19:00", "19:50", { ocupadas: 15, vagas: 20 }),
    aula("j18", "Jiu-jitsu", "18:00", "19:00"),
  ];

  it("liga cada entrada à aula certa, com 20 min de tolerância de atraso", () => {
    const ord = aulas.slice(0, 2);
    expect(aulaDaEntrada(sp("17:45"), ord)?.id).toBe("n18");
    expect(aulaDaEntrada(sp("18:15"), ord)?.id).toBe("n18");
    expect(aulaDaEntrada(sp("18:45"), ord)?.id).toBe("h19");
    expect(aulaDaEntrada(sp("15:00"), ord)).toBeNull();
  });

  it("quem tem contrato de hidro e chega durante a natação vai esperar a hidro", () => {
    const ord = aulas.slice(0, 2);
    expect(aulaDaEntrada(sp("18:10"), ord)?.id).toBe("n18");
    expect(aulaDaEntrada(sp("18:10"), ord, "Hidroginástica 2x")?.id).toBe("h19");
  });

  it("mostra quem está na água e quem chegou cedo, do mais cedo para o mais tarde", () => {
    const acessos = [
      entrada("1", "Carla", "17:50"),
      entrada("2", "Bruno", "18:05"),
      entrada("3", "Carla", "18:06"), // segunda passada na catraca não duplica
      entrada("4", "Dona Marta", "18:40", { contrato: "Hidroginástica" }),
      entrada("5", "Seu João", "18:31", { contrato: "Hidroginástica" }),
      entrada("6", "Lutador", "17:55", { contrato: "Jiu-jitsu adulto" }),
      entrada("7", "Bloqueado", "18:35", { liberado: false }),
    ];
    const r = montarPiscina(aulas, acessos, sp("18:42"));
    expect(r.emAndamento.map((a) => a.id)).toEqual(["n18"]);
    expect(r.emAndamento[0].alunos.map((p) => p.nome)).toEqual(["Carla", "Bruno"]);
    expect(r.proxima?.id).toBe("h19");
    expect(r.esperando.map((p) => p.nome)).toEqual(["Seu João", "Dona Marta"]);
    expect(r.esperando[0]).toMatchObject({ aula: "Hidroginástica" });
    expect(r.negadosRecentes.map((p) => p.nome)).toEqual(["Bloqueado"]);
  });

  it("não quebra sem aulas nem acessos", () => {
    const r = montarPiscina([], [], sp("12:00"));
    expect(r).toMatchObject({ emAndamento: [], proxima: null, esperando: [], negadosRecentes: [] });
  });
});

describe("painel de acessos", () => {
  it("conta por hora, compara com a semana passada e lista sumidos há mais de 14 dias", () => {
    const agora = sp("20:00");
    const r = montarPainelAcessos({
      dia: "2026-12-14",
      hoje: [entrada("1", "A", "07:10"), entrada("2", "B", "07:40"), entrada("3", "C", "18:00"), entrada("4", "D", "18:10", { liberado: false }), entrada("5", "J", "18:00", { contrato: "Jiu-jitsu" })],
      semanaPassada: [{ ...entrada("6", "A", "07:05"), dataHora: sp("07:05", "2026-12-07") }],
      ultimas: [
        { clienteNome: "Sumida", ultima: sp("08:00", "2026-11-20") },
        { clienteNome: "Recente", ultima: sp("08:00", "2026-12-10") },
        { clienteNome: "Antiga", ultima: sp("08:00", "2026-06-01") },
      ],
      historicoDesde: sp("08:00", "2026-11-01"),
      agora,
      horaDe: horaLocal,
    });
    expect(r.total).toBe(3);
    expect(r.negados).toBe(1);
    expect(r.porHora.find((h) => h.hora === 7)).toEqual({ hora: 7, hoje: 2, semanaPassada: 1 });
    expect(r.porHora.find((h) => h.hora === 18)).toEqual({ hora: 18, hoje: 1, semanaPassada: 0 });
    expect(r.totalSemanaPassada).toBe(1);
    expect(r.sumidos.map((s) => s.nome)).toEqual(["Sumida"]);
    expect(r.sumidos[0].dias).toBe(24);
  });
});

describe("mensalidades recebidas por semana", () => {
  it("agrupa de segunda a domingo no horário de São Paulo e ignora jiu-jitsu", () => {
    const agora = sp("10:00", "2026-12-16"); // quarta
    const r = (quando: Date, c: number, descricao = "Natação") => ({ recebidoEm: quando, recebidoCentavos: c, situacao: "recebido", descricao });
    const semanas = montarSemanasRecebidas([
      r(sp("00:30", "2026-12-14"), 10000), // segunda desta semana
      r(sp("23:30", "2026-12-13"), 5000), // domingo: semana anterior
      r(sp("09:00", "2026-12-15"), 7000, "Jiu-jitsu adulto"),
      r(sp("09:00", "2026-09-01"), 9999), // fora das 12 semanas
    ], agora, 12);
    expect(semanas).toHaveLength(12);
    expect(semanas[11]).toMatchObject({ inicio: "2026-12-14", recebidoCentavos: 10000, quantidade: 1, atual: true });
    expect(semanas[10]).toMatchObject({ inicio: "2026-12-07", recebidoCentavos: 5000, quantidade: 1, atual: false });
    expect(semanas.reduce((s, w) => s + w.recebidoCentavos, 0)).toBe(15000);
  });
});

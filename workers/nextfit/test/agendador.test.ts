import { describe, expect, it } from "vitest";
import { arenaAberta, comTentativas, esperaAposFalhasMin, fontesVencidas, horaLocal, intervaloMs, msAteProxima, proximaLeituraMin } from "../src/agendador";

describe("agendador", () => {
  it("usa o horário de Brasília", () => {
    expect(horaLocal(new Date("2026-12-13T02:00:00Z"))).toBe(23);
    expect(arenaAberta(new Date("2026-12-13T12:00:00Z"))).toBe(true); // 9h
    expect(arenaAberta(new Date("2026-12-13T04:00:00Z"))).toBe(false); // 1h
  });

  it("lê a cada 4 min aberto e 30 min fechado, e acelera depois de falhas", () => {
    expect(proximaLeituraMin(new Date("2026-12-13T12:00:00Z"), 0)).toBe(4);
    expect(proximaLeituraMin(new Date("2026-12-13T04:00:00Z"), 0)).toBe(30);
    expect(proximaLeituraMin(new Date("2026-12-13T12:00:00Z"), 1)).toBe(1);
    expect(proximaLeituraMin(new Date("2026-12-13T12:00:00Z"), 9)).toBe(4);
  });

  it("tenta de novo até dar certo", async () => {
    let n = 0;
    const r = await comTentativas(async () => { if (++n < 3) throw new Error("falhou"); return "ok"; }, 3, 1);
    expect(r).toBe("ok");
    await expect(comTentativas(async () => { throw new Error("sempre"); }, 2, 1)).rejects.toThrow("sempre");
  });

  it("lê cada fonte no seu intervalo", () => {
    const rotas = [{ fonte: "acessos", intervaloMin: 4 }, { fonte: "mensalidades", intervaloMin: 30 }];
    const aberto = new Date("2026-12-13T12:00:00Z");
    expect(fontesVencidas(rotas, {}, aberto)).toEqual(["acessos", "mensalidades"]);
    const ha5min = new Date(aberto.getTime() - 5 * 60_000);
    expect(fontesVencidas(rotas, { acessos: ha5min, mensalidades: ha5min }, aberto)).toEqual(["acessos"]);
    const fechado = new Date("2026-12-13T04:00:00Z");
    expect(fontesVencidas(rotas, { acessos: new Date(fechado.getTime() - 10 * 60_000), mensalidades: new Date(fechado.getTime() - 10 * 60_000) }, fechado)).toEqual([]);
  });
});

describe("agente em tempo real", () => {
  it("espera 1, 2, 4 e 8 min depois de erros seguidos", () => {
    expect([1, 2, 3, 4, 5, 9].map(esperaAposFalhasMin)).toEqual([1, 2, 4, 8, 8, 8]);
  });

  it("acessos a cada 30 s com a Arena aberta; fechada, tudo a cada 30 min; lentidão impõe um piso", () => {
    const rotas = [{ fonte: "acessos", intervaloMin: 0.5 }, { fonte: "aulas", intervaloMin: 1 }];
    const aberto = new Date("2026-12-14T12:00:00Z"); // 9h
    const ha31s = new Date(aberto.getTime() - 31_000);
    expect(fontesVencidas(rotas, { acessos: ha31s, aulas: ha31s }, aberto)).toEqual(["acessos"]);
    expect(fontesVencidas(rotas, { acessos: ha31s, aulas: ha31s }, aberto, 1)).toEqual([]); // depois de um 429
    expect(intervaloMs(rotas[0], new Date("2026-12-14T04:00:00Z"))).toBe(30 * 60_000);
    expect(msAteProxima(rotas, { acessos: new Date(aberto.getTime() - 10_000), aulas: aberto }, aberto)).toBe(20_000);
    expect(msAteProxima(rotas, {}, aberto)).toBe(0);
  });
});

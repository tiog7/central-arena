import { describe, expect, it } from "vitest";
import { arenaAberta, comTentativas, horaLocal, proximaLeituraMin } from "../src/agendador";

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
});

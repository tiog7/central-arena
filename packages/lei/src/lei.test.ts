import { describe, expect, it } from "vitest";
import { AGENTES, LEI_INICIAL, promptDeSistema, textoDaLei, validarLei } from "./index";

describe("Lei da Arena", () => {
  it("tem 10 regras válidas", () => {
    expect(LEI_INICIAL).toHaveLength(10);
    expect(validarLei(LEI_INICIAL)).toEqual([]);
  });

  it("todo prompt de agente começa pela Lei", () => {
    for (const a of AGENTES) {
      const p = promptDeSistema(a.id);
      expect(p.startsWith("LEI DA ARENA")).toBe(true);
      expect(p).toContain(a.nome);
    }
  });

  it("ordena as regras pelo número", () => {
    const t = textoDaLei([{ numero: 2, titulo: "B", texto: "b" }, { numero: 1, titulo: "A", texto: "a" }]);
    expect(t.indexOf("1. A")).toBeLessThan(t.indexOf("2. B"));
  });

  it("recusa regras repetidas ou vazias", () => {
    expect(validarLei([])).not.toEqual([]);
    expect(validarLei([{ numero: 1, titulo: "x", texto: "y" }, { numero: 1, titulo: "", texto: "" }]).length).toBe(3);
  });

  it("tem os 7 agentes", () => {
    expect(AGENTES).toHaveLength(7);
  });
});

import { CONFIG_CONTEUDO_PADRAO, validarConfigConteudo, vagasDoCalendario } from "./conteudo";

describe("calendário de conteúdo", () => {
  it("espalha a frequência da semana sem dois reels no mesmo dia", () => {
    const de = new Date("2026-12-14T03:00:00Z"), ate = new Date("2026-12-21T02:59:00Z"); // segunda a domingo em SP
    const v = vagasDoCalendario(CONFIG_CONTEUDO_PADRAO, de, ate);
    expect(v.filter((x) => x.formato === "reel")).toHaveLength(3);
    expect(v.filter((x) => x.formato === "post")).toHaveLength(1);
    expect(v.filter((x) => x.formato === "story")).toHaveLength(4);
    const diasFeed = v.filter((x) => x.formato !== "story").map((x) => x.quando.toISOString().slice(0, 10));
    expect(new Set(diasFeed).size).toBe(diasFeed.length);
    expect(v.every((x) => x.quando.getUTCDay() !== 0 || x.quando.getUTCHours() < 3)).toBe(true); // domingo fora
    expect(v.find((x) => x.formato === "reel")!.quando.toISOString()).toMatch(/T21:30:00/); // 18:30 em SP
  });

  it("recusa ajuste sem dia, com horário errado ou peso fora da faixa", () => {
    expect(validarConfigConteudo(CONFIG_CONTEUDO_PADRAO).problemas).toEqual([]);
    const r = validarConfigConteudo({ ...CONFIG_CONTEUDO_PADRAO, dias: [], horario: "25:00", assuntos: [{ nome: "x", peso: 9 }] });
    expect(r.config).toBeNull();
    expect(r.problemas).toHaveLength(3);
  });
});

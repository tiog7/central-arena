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

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { App } from "./App";

afterEach(() => { cleanup(); vi.restoreAllMocks(); location.hash = ""; });

const resposta = {
  lidoEm: "2026-12-15T20:00:00Z",
  caixa: { id: "9", aberto: true, abertura: "2026-12-15T12:00:00Z", fechamento: null, abertoPor: "Recepção", fechadoPor: null, recebimentos: { dinheiro: 1, pix: 1, debito: 0, credito: 0, cheque: 0, outro: 0 } },
  lancamentos: [{ id: "1", dataHora: "2026-12-15T13:00:00Z", tipo: "entrada", forma: "pix", quem: "Aluno Teste", descricao: "Natação mensal" }],
  historico: [], pontos: [], conferencias: [],
};

describe("caixa da recepção", () => {
  it("recepção vê quem pagou e a forma, soma a contagem e envia só as cédulas", async () => {
    location.hash = "caixa";
    const enviados: unknown[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
      const u = String(url);
      if (u.includes("/auth/eu")) return new Response(JSON.stringify({ usuario: { id: "1", nome: "Jaqueline", papel: "recepcao" } }), { status: 200 });
      if (u.includes("/caixa/conferencia")) { enviados.push(JSON.parse(String(init?.body))); return new Response(JSON.stringify({ contadoCentavos: 15050, bateu: true }), { status: 200 }); }
      return new Response(JSON.stringify(resposta), { status: 200 });
    });
    render(<App />);
    expect(await screen.findByText("Aluno Teste")).toBeTruthy();
    expect(screen.getAllByText("PIX ou depósito").length).toBeGreaterThan(0);
    expect(screen.queryByText(/Dinheiro na gaveta/)).toBeNull();
    fireEvent.change(screen.getByLabelText("Quantidade de R$ 100"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Quantidade de R$ 50"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Quantidade de 50 centavos"), { target: { value: "1" } });
    expect(screen.getByText("R$ 150,50")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Registrar contagem" }));
    expect(await screen.findByText(/Bateu com o Next Fit/)).toBeTruthy();
    expect(enviados).toEqual([{ cedulas: { "10000": 1, "5000": 1, "50": 1 } }]);
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { App } from "./App";

afterEach(() => { cleanup(); vi.restoreAllMocks(); location.hash = ""; });

function servidor(modoJogo: boolean) {
  const chamadas: { url: string; metodo: string }[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
    const u = String(url);
    chamadas.push({ url: u, metodo: init?.method ?? "GET" });
    const json = (x: unknown) => new Response(JSON.stringify(x), { status: 200 });
    if (u.includes("/auth/eu")) return json({ usuario: { id: "u1", nome: "Jaqueline", papel: "recepcao" } });
    if (u.includes("/jogo/estado")) return json({ pontos: 260, pontosHoje: 25, nivel: 3, noNivel: 10, paraProximo: 200, sequencia: 2, preferencias: { modoJogo, som: false, tutorialVisto: true, notificacoes: {} } });
    if (u.includes("/jogo/missoes")) return json({
      abertas: [
        { id: "m1", chave: "tarefa:t1", origem: "tarefa", referenciaId: "t1", agenteId: "gerente", titulo: "Comprar 10 toucas", motivo: "Prazo: 15/12 às 18:00.", pontos: 10, para: "recepcao", link: "#recados", situacao: "aberta", concluidaPor: null, concluidaEm: null, criadoEm: "2026-12-14T11:00:00Z" },
        { id: "m2", chave: "aprovar:a1", origem: "aprovar", referenciaId: "a1", agenteId: "financeiro", titulo: "Aprovar: Lembrete · Carla", motivo: "Vence amanhã.", pontos: 10, para: "todos", link: "#mensalidades", situacao: "aberta", concluidaPor: null, concluidaEm: null, criadoEm: "2026-12-14T11:00:00Z" },
      ],
      feitasHoje: [],
    });
    return json([]);
  });
  return chamadas;
}

describe("missões do dia", () => {
  it("no modo jogo mostra quem pediu, a recompensa e resolve a tarefa ali mesmo", async () => {
    location.hash = "missoes";
    const chamadas = servidor(true);
    render(<App />);
    expect(await screen.findByRole("heading", { level: 1, name: "Missões do dia" })).toBeTruthy();
    expect(await screen.findByText("Comprar 10 toucas")).toBeTruthy();
    expect(screen.getByLabelText("10 pontos para a Arena", { selector: ".missao:first-child .moeda" })).toBeTruthy();
    expect(screen.getByText(/dias com a fila zerada/)).toBeTruthy();
    // aprovar exige ver o texto: leva à tela, não aprova no escuro
    expect(screen.getByRole("link", { name: "Resolver" }).getAttribute("href")).toBe("#mensalidades");
    fireEvent.click(screen.getByRole("button", { name: "Feito" }));
    await waitFor(() => expect(chamadas.some((c) => c.metodo === "PATCH" && c.url.endsWith("/tarefas/t1"))).toBe(true));
    expect(await screen.findByText("+10 para a Arena!")).toBeTruthy();
  });

  it("no modo painel vira uma lista de pendências, sem pontos", async () => {
    location.hash = "missoes";
    servidor(false);
    render(<App />);
    expect(await screen.findByRole("heading", { level: 1, name: "Pendências" })).toBeTruthy();
    expect(await screen.findByText("Comprar 10 toucas")).toBeTruthy();
    expect(screen.queryByText("+10")).toBeNull();
    expect(screen.queryByLabelText(/Arena nível/)).toBeNull();
  });
});

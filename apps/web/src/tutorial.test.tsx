import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { App } from "./App";

afterEach(() => { cleanup(); vi.restoreAllMocks(); location.hash = ""; });

function servidor(tutorialVisto: boolean) {
  const chamadas: { url: string; metodo: string; corpo?: string }[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
    const u = String(url);
    chamadas.push({ url: u, metodo: init?.method ?? "GET", corpo: init?.body as string | undefined });
    const json = (x: unknown) => new Response(JSON.stringify(x), { status: 200 });
    if (u.includes("/auth/eu")) return json({ usuario: { id: "u1", nome: "Jaqueline", papel: "recepcao" } });
    if (u.includes("/jogo/estado")) return json({ pontos: 0, pontosHoje: 0, nivel: 1, noNivel: 0, paraProximo: 100, sequencia: 0, preferencias: { modoJogo: true, som: false, tutorialVisto, notificacoes: {} } });
    if (u.includes("/push/chave")) return json({ chave: null });
    return json([]);
  });
  return chamadas;
}

describe("tutorial e app instalável", () => {
  it("abre na primeira vez, avança, pula com Esc e grava que foi visto", async () => {
    const chamadas = servidor(false);
    render(<App />);
    const dialogo = await screen.findByRole("dialog", { name: "Esta é a Arena" });
    expect(dialogo.textContent).toMatch(/Passo 1 de 5/);
    fireEvent.click(screen.getByRole("button", { name: "Próximo" }));
    expect(screen.getByRole("dialog", { name: "Missões do dia" })).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(chamadas.some((c) => c.metodo === "PUT" && c.url.endsWith("/jogo/preferencias") && c.corpo?.includes('"tutorialVisto":true'))).toBe(true));
  });

  it("não abre de novo para quem já viu; a Conta mostra notificações e deixa rever", async () => {
    location.hash = "conta";
    servidor(true);
    render(<App />);
    expect(await screen.findByRole("heading", { name: "App e notificações" })).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(await screen.findByText(/nunca nomes de alunos/)).toBeTruthy();
    expect(await screen.findByText(/Este navegador não recebe notificações|ainda não foram ligadas/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Rever o tutorial" }));
    expect(await screen.findByRole("dialog", { name: "Esta é a Arena" })).toBeTruthy();
  });

  it("sem internet mostra a faixa de cópia offline", async () => {
    servidor(true);
    render(<App />);
    await screen.findByRole("heading", { level: 1 });
    fireEvent(window, new Event("offline"));
    expect(await screen.findByText(/Sem internet: mostrando a última cópia/)).toBeTruthy();
    fireEvent(window, new Event("online"));
    await waitFor(() => expect(screen.queryByText(/Sem internet/)).toBeNull());
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { App } from "./App";

afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); });

describe("App", () => {
  it("não quebra quando o servidor devolve dados inesperados", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      new Response(JSON.stringify({ usuario: { id: "1", nome: "Fabiano", papel: "dono" } }), { status: 200 }));
    render(<App />);
    // tela inicial (mapa): avisa e continua de pé
    expect(await screen.findByText(/Não deu para buscar o estado da Arena/)).toBeTruthy();
    cleanup();
    location.hash = "piscina";
    render(<App />);
    expect(await screen.findByText("Leitura do Next Fit")).toBeTruthy();
    location.hash = "";
  });

  it("mostra a tela de login quando não há sessão", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ erro: "Faça login" }), { status: 401 }));
    render(<App />);
    expect(await screen.findByRole("button", { name: "Entrar" })).toBeTruthy();
  });

  it("sem internet, abre com a pessoa que já estava conectada neste aparelho", async () => {
    localStorage.setItem("arena-usuario", JSON.stringify({ id: "1", nome: "Jaqueline", papel: "recepcao" }));
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));
    render(<App />);
    expect(await screen.findByText("Jaqueline")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Entrar" })).toBeNull();
  });

  it("não quebra quando o servidor está fora do ar", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));
    render(<App />);
    expect(await screen.findByRole("button", { name: "Entrar" })).toBeTruthy();
  });

  it("abre o painel com o menu quando há sessão", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url) =>
      String(url).includes("/auth/eu")
        ? new Response(JSON.stringify({ usuario: { id: "1", nome: "Fabiano", papel: "dono" } }), { status: 200 })
        : new Response(JSON.stringify([]), { status: 200 }));
    render(<App />);
    expect(await screen.findByText("Lei da Arena")).toBeTruthy();
    expect(screen.getByText("Fabiano")).toBeTruthy();
  });
});

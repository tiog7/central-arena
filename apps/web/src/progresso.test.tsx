import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { App } from "./App";

afterEach(() => { cleanup(); vi.restoreAllMocks(); location.hash = ""; });

function servidor(modoJogo: boolean) {
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
    const u = String(url);
    const json = (x: unknown) => new Response(JSON.stringify(x), { status: 200 });
    if (u.includes("/auth/eu")) return json({ usuario: { id: "u1", nome: "Jaqueline", papel: "recepcao" } });
    if (u.includes("/jogo/estado")) return json({ pontos: 260, pontosHoje: 25, nivel: 3, noNivel: 10, paraProximo: 200, sequencia: 2, preferencias: { modoJogo, som: false, tutorialVisto: true, notificacoes: {} } });
    if (u.includes("/jogo/saude")) return json([
      { id: "caixa", nome: "Caixa", pct: 90, texto: "18 de 20 mensalidades do mês em dia." },
      { id: "casa", nome: "Casa cheia", pct: null, texto: "Sem dados ainda." },
    ]);
    if (u.includes("/jogo/conquistas")) return json({
      ganhas: [{ id: "c1", chave: "primeira-missao", titulo: "Primeira missão", como: "Concluir a primeira missão do dia.", icone: "estrela", conquistadaEm: "2026-12-13T13:00:00Z" }],
      aGanhar: [{ chave: "nivel-5", titulo: "Nível 5", criterio: "A Arena chegar ao nível 5.", icone: "trofeu", porMes: false }],
    });
    if (u.includes("/jogo/temporada")) return json({ mes: "2026-12", parcial: true, meses: ["2026-12"], cartas: [{ id: "pontos", titulo: "Pontos do time", valor: "260", texto: "Somados por todo mundo, sem ranking." }] });
    return json([]);
  });
}

describe("progresso da Arena", () => {
  it("modo jogo: saúde com texto, nível com desbloqueios só visuais, medalhas e cartas", async () => {
    location.hash = "progresso";
    servidor(true);
    render(<App />);
    expect(await screen.findByRole("heading", { level: 1, name: "Progresso da Arena" })).toBeTruthy();
    const caixa = await screen.findByRole("meter", { name: "Caixa" });
    expect(caixa.getAttribute("aria-valuetext")).toBe("90%. 18 de 20 mensalidades do mês em dia.");
    expect(screen.getByRole("meter", { name: "Casa cheia" }).getAttribute("aria-valuetext")).toBe("Sem dados ainda");
    expect(screen.getByText("Arena nível 3")).toBeTruthy();
    expect(screen.getByText(/Nenhum nível bloqueia função/)).toBeTruthy();
    expect(await screen.findByText("Primeira missão")).toBeTruthy();
    expect(screen.getByText("A Arena chegar ao nível 5.")).toBeTruthy();
    expect(await screen.findByText("Pontos do time")).toBeTruthy();
    expect(screen.queryByText(/R\$/)).toBeNull();
  });

  it("modo painel: Indicadores, com marcos em tabela", async () => {
    location.hash = "progresso";
    servidor(false);
    render(<App />);
    expect(await screen.findByRole("heading", { level: 1, name: "Indicadores" })).toBeTruthy();
    const tabelas = await screen.findAllByRole("table");
    expect(within(tabelas[0]).getByText("Ganha")).toBeTruthy();
    expect(within(tabelas[0]).getByText("A ganhar")).toBeTruthy();
  });
});

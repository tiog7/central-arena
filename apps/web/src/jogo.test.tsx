import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { App } from "./App";
import { estadoDaSala, SALAS, type Mundo } from "./mapa/salas";

afterEach(() => { cleanup(); vi.restoreAllMocks(); location.hash = ""; });

function servidor(modoJogo: boolean) {
  const chamadas: { url: string; metodo: string }[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
    const u = String(url);
    chamadas.push({ url: u, metodo: init?.method ?? "GET" });
    const json = (x: unknown) => new Response(JSON.stringify(x), { status: 200 });
    if (u.includes("/auth/eu")) return json({ usuario: { id: "u1", nome: "Jaqueline", papel: "recepcao" } });
    if (u.includes("/jogo/estado")) return json({ pontos: 260, pontosHoje: 25, nivel: 3, noNivel: 10, paraProximo: 200, sequencia: 2, preferencias: { modoJogo, som: false, tutorialVisto: true, notificacoes: {} } });
    if (u.includes("/jogo/mundo")) return json({
      agora: "2026-12-14T12:00:00Z", naAgua: 8, esperando: 2, turma: { nome: "Natação adulto", ocupadas: 8, vagas: 10 }, entradasRecentes: 3, negadosRecentes: 0,
      estoque: { total: 10, baixo: 2 }, financeiro: { pendentes: 3, aprovados: 0 }, avisos: 0, conteudo: { gravando: 1, videos: 0, postsHoje: 0 }, tarefas: 4, missoes: 6, leituraOk: false,
    });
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

describe("mapa da Arena", () => {
  it("abre como tela inicial e cada sala é um link com o estado em texto", async () => {
    servidor(true);
    render(<App />);
    expect(await screen.findByRole("heading", { level: 1, name: "A Arena agora" })).toBeTruthy();
    const fin = await screen.findByRole("link", { name: /^Financeiro .*3 mensagens esperando aprovação/ }, { timeout: 5000 });
    expect(fin.getAttribute("href")).toBe("#mensalidades");
    expect(screen.getByRole("link", { name: /^Piscina .*Natação adulto: 8 de 10 vagas/ }).getAttribute("href")).toBe("#piscina");
    expect(screen.getByRole("link", { name: /^Estúdio .*1 pauta para gravar/ })).toBeTruthy();
    // sem leitura recente do NextFit: aviso de "voltamos já"
    expect(screen.getByText(/Voltamos já: a última leitura/)).toBeTruthy();
  });

  it("no modo painel vira a visão geral em cartões", async () => {
    servidor(false);
    render(<App />);
    expect(await screen.findByRole("heading", { level: 1, name: "Visão geral" })).toBeTruthy();
    const lista = await screen.findByRole("list", { name: "Salas da Arena" });
    expect(lista.querySelectorAll("li")).toHaveLength(SALAS.length);
    expect(await screen.findByText("2 de 10 itens abaixo do mínimo.")).toBeTruthy();
  });

  it("estado das salas: só contagens, com tom de atenção quando algo espera", () => {
    const m: Mundo = { agora: "", naAgua: 0, esperando: 0, turma: null, entradasRecentes: 0, negadosRecentes: 2, estoque: { total: 0, baixo: 0 }, financeiro: { pendentes: 0, aprovados: 0 }, avisos: 0, conteudo: { gravando: 0, videos: 0, postsHoje: 0 }, tarefas: 0, missoes: 0, leituraOk: true };
    expect(estadoDaSala("piscina", m)).toMatchObject({ selo: "Água livre", tom: "calmo" });
    expect(estadoDaSala("recepcao", m)).toMatchObject({ selo: "2 negados", tom: "atencao" });
    expect(estadoDaSala("financeiro", m).selo).toBe("Fila zerada");
    expect(estadoDaSala("mural", null).selo).toBe("…");
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { App } from "./App";
import { Cena } from "./piscina/cena";
import { exemploPiscina, paraCena } from "./paginas/Piscina";

afterEach(() => { cleanup(); vi.restoreAllMocks(); location.hash = ""; });

const sessao = (corpo: (url: string) => unknown) =>
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url) =>
    String(url).includes("/auth/eu")
      ? new Response(JSON.stringify({ usuario: { id: "1", nome: "Jaqueline", papel: "recepcao" } }), { status: 200 })
      : new Response(JSON.stringify(corpo(String(url))), { status: 200 }));

describe("painéis da fase 3", () => {
  for (const [hash, titulo] of [["mensalidades", "Mensalidades"], ["acessos", "Acessos"], ["estoque", "Estoque"], ["piscina", "Piscina ao vivo"]]) {
    it(`${titulo}: não quebra com dados inesperados`, async () => {
      location.hash = hash;
      sessao(() => ({ qualquer: "coisa" }));
      render(<App />);
      expect(await screen.findByRole("heading", { level: 1, name: titulo })).toBeTruthy();
      expect((await screen.findAllByText(/formato inesperado|Aguardando leitura/)).length).toBeGreaterThan(0);
    });
  }

  it("mensalidades mostra atrasadas com os dias de atraso", async () => {
    location.hash = "mensalidades";
    sessao(() => ({
      resumo: { recebidas: 0, recebidoCentavos: 0, aVencer7Dias: 0, aVencerCentavos: 0, atrasadas: 1, atrasadoCentavos: 18900 },
      atrasadas: [{ id: "1", clienteNome: "Rafael Souza", descricao: "Natação", vencimento: "2026-11-24T03:00:00Z", valorCentavos: 18900, diasAtraso: 18 }],
      aVencer: [],
    }));
    render(<App />);
    expect(await screen.findByText("Rafael Souza")).toBeTruthy();
    expect(screen.getByText("18 dias")).toBeTruthy();
    expect(screen.getByText("24/11/2026")).toBeTruthy();
  });

  it("estoque destaca o que precisa repor", async () => {
    location.hash = "estoque";
    sessao(() => [{ id: "1", descricao: "Touca", quantidade: 1, minimo: 5, precoCentavos: 3500, abaixoDoMinimo: true }]);
    render(<App />);
    expect(await screen.findByText("Touca")).toBeTruthy();
    expect(screen.getByText(/Repor/)).toBeTruthy();
  });

  it("piscina mostra o placar e quem chegou mais cedo", async () => {
    location.hash = "piscina";
    sessao((url) => (url.includes("/ao-vivo/piscina") ? exemploPiscina() : []));
    render(<App />);
    expect(await screen.findByText("Natação adulto")).toBeTruthy();
    expect(screen.getByText("de 10 alunos")).toBeTruthy();
    expect(screen.getByText("Dona Marta")).toBeTruthy();
  });
});

describe("cena da piscina", () => {
  it("anima entradas, mudanças e saídas sem erro", () => {
    const ctx = new Proxy({}, { get: (_t, k) => (k === "measureText" ? () => ({ width: 20 }) : () => undefined), set: () => true });
    const tela = document.createElement("canvas");
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
    const cena = new Cena(tela, document.createElement("canvas"));
    const p = exemploPiscina();
    cena.atualizar(paraCena(p, new Date()));
    for (let i = 0; i < 40; i++) cena.quadro(0.25);
    // chega alguém agora (entra pela porta), a hidro começa e um aluno vai embora
    const agora = new Date().toISOString();
    cena.atualizar({ naAgua: [{ nome: "Carla Mendes", modo: "nado" }, { nome: "Dona Marta", modo: "hidro", chegada: agora }], esperando: [{ nome: "Novo Aluno", chegada: agora }], professor: "Camila", hora: 20 });
    for (let i = 0; i < 200; i++) cena.quadro(0.25);
    cena.atualizar({ naAgua: [], esperando: [], professor: null, hora: 8 });
    for (let i = 0; i < 200; i++) cena.quadro(0.25);
    expect(true).toBe(true);
  });
});

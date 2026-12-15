import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { App } from "./App";
import { Cena, W, separarRotulos } from "./piscina/cena";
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
      expect((await screen.findAllByText(/chegaram incompletos|Aguardando leitura/)).length).toBeGreaterThan(0);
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

/** Contexto 2D falso: aceita tudo e devolve imagens vazias do tamanho pedido. */
function contextoFalso() {
  const imagem = (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h * 4)) });
  const especiais: Record<string, unknown> = {
    measureText: (t: string) => ({ width: t.length * 6 }),
    getImageData: (_x: number, _y: number, w: number, h: number) => imagem(w, h),
    createImageData: (w: number, h: number) => imagem(w, h),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
  };
  return new Proxy({}, { get: (_t, k) => especiais[k as string] ?? (() => undefined), set: () => true });
}

describe("cena da piscina", () => {
  const nova = () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(contextoFalso() as unknown as CanvasRenderingContext2D);
    const nomes = document.createElement("canvas");
    nomes.width = 800; nomes.height = 540;
    const cena = new Cena(document.createElement("canvas"), nomes);
    cena.camera.escala = 800 / W;
    cena.nomesNaAgua = true;
    return cena;
  };

  it("anima entradas, mudanças de papel e saídas sem erro", () => {
    const cena = nova();
    cena.atualizar(paraCena(exemploPiscina(), new Date()));
    for (let i = 0; i < 40; i++) cena.quadro(0.25);
    expect(cena.pessoas().length).toBe(12); // 8 na água, 3 esperando e o professor

    // chega alguém agora, quem esperava entra na hidro e um aluno vai embora
    const agora = new Date().toISOString();
    cena.atualizar({
      naAgua: [{ nome: "Carla Mendes", modo: "nado" }, { nome: "Dona Marta", modo: "hidro", chegada: agora }],
      esperando: [{ nome: "Novo Aluno", chegada: agora }], professor: "Camila", hora: 20,
    });
    const novo = cena.pessoas().find((p) => p.nome === "Novo Aluno")!;
    expect(novo.estado).toBe("andar");
    expect(novo.x).toBeLessThan(1);
    for (let i = 0; i < 200; i++) cena.quadro(0.25);
    const ps = cena.pessoas();
    expect(ps.find((p) => p.nome === "Dona Marta")).toMatchObject({ papel: "agua", estado: "hidro" });
    expect(ps.find((p) => p.nome === "Novo Aluno")).toMatchObject({ estado: "sentado" });
    expect(ps.find((p) => p.nome === "Bruno Lima")).toBeUndefined(); // saiu pela porta

    cena.atualizar({ naAgua: [], esperando: [], professor: null, hora: 8 });
    for (let i = 0; i < 200; i++) cena.quadro(0.25);
    expect(cena.pessoas()).toEqual([]);
  });

  it("balões de nome não se sobrepõem, mesmo com muita gente esperando", () => {
    const cena = nova();
    const m = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
    const esperando = Array.from({ length: 16 }, (_, i) => ({ nome: `Pessoa ${i} Teste`, chegada: m(20 - i) }));
    cena.atualizar({ naAgua: [{ nome: "Ana Paula", modo: "nado" }, { nome: "Rafael Souza", modo: "nado" }], esperando, professor: "Thiago", hora: 15 });
    cena.quadro(0.1);
    const rs = cena.rotulosAtuais();
    expect(rs.length).toBe(19);
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i], b = rs[j];
      const cruza = a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
      expect(cruza, `${a.texto} x ${b.texto}`).toBe(false);
    }
  });

  it("separarRotulos empurra para cima só o que encosta", () => {
    const rs = separarRotulos([{ x: 0, y: 100, w: 50, h: 20 }, { x: 10, y: 105, w: 50, h: 20 }, { x: 200, y: 100, w: 50, h: 20 }], 2);
    const [a, b, c] = [rs.find((r) => r.x === 0)!, rs.find((r) => r.x === 10)!, rs.find((r) => r.x === 200)!];
    expect(c.y).toBe(100);
    expect(a.y + a.h + 2).toBeLessThanOrEqual(b.y + 0.001 + (b.y > a.y ? 0 : 1e9));
  });

  it("separarRotulos não deixa balão sair por cima da tela nem sobrepor", () => {
    const rs = separarRotulos(Array.from({ length: 6 }, (_, i) => ({ x: i * 4, y: 20 - i, w: 60, h: 30 })), 3, 4);
    for (const r of rs) expect(r.y).toBeGreaterThanOrEqual(4);
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i], b = rs[j];
      expect(a.y < b.y + b.h && a.y + a.h > b.y).toBe(false);
    }
  });
});

describe("mapa de calor", () => {
  it("mostra 7 dias x 17 horas e a tabela com os mesmos números", async () => {
    const { MapaCalor } = await import("./visual/MapaCalor");
    const media = Array.from({ length: 7 }, (_, d) => Array.from({ length: 24 }, (_, h) => (h === 19 && d === 0 ? 10.8 : h % 3)));
    const { container, rerender } = render(<MapaCalor mapa={{ media, max: 10.8, dias: 28 }} tabela={false} />);
    expect(container.querySelectorAll(".mapa-grade .mapa-celula").length).toBe(7 * 17);
    expect(screen.getByLabelText("segunda, 19h: média de 10,8 entradas").className).toContain("f5");
    rerender(<MapaCalor mapa={{ media, max: 10.8, dias: 28 }} tabela />);
    expect(screen.getByText("10,8")).toBeTruthy();
  });
});

describe("Como a Arena está", () => {
  const painel = {
    atualizadoEm: null,
    ocupacao: [{ horario: "07:30", ocupacao: 88, aulas: 5, ocupadas: 70, vagas: 80 }, { horario: "09:30", ocupacao: 50, aulas: 5, ocupadas: 15, vagas: 30 }],
    entradas: { dias: ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"].map((dia, i) => ({ dia, data: `2026-12-${14 + i}`, estaSemana: i < 3 ? 40 + i : null, semanaPassada: 38, hoje: i === 2 })), estaSemana: 123, semanaPassadaMesmoPeriodo: 114 },
    mensalidades: { recebidas: { quantidade: 10 }, aVencer: { quantidade: 5 }, atrasadas: { quantidade: 1 } },
    estoque: { itens: 6, abaixo: 1, zerados: 1 },
    tarefas: { abertas: 3, atrasadas: 1, feitasNaSemana: 1 },
    agentes: [{ agente: "gerente", acoes: 4 }, { agente: "nextfit", acoes: 2 }],
  };

  it("cada gráfico tem uma frase e uma versão em tabela; recepção não vê valores", async () => {
    location.hash = "painel";
    sessao((url) => (url.includes("/painel") ? painel : {}));
    render(<App />);
    expect(await screen.findByRole("heading", { level: 1, name: "Como a Arena está" })).toBeTruthy();
    expect(await screen.findByText(/Mais cheio: 07:30 \(88%\)\. Mais vazio: 09:30 \(50%\)/)).toBeTruthy();
    expect(screen.getByText(/123 entradas nesta semana, 8% a mais/)).toBeTruthy();
    expect(screen.getByText(/10 de 16 já recebidas/)).toBeTruthy();
    expect(screen.getByText(/2 itens precisam de reposição/)).toBeTruthy();
    expect(screen.queryByText(/R\$/)).toBeNull();
    const botoes = screen.getAllByRole("button", { name: "Ver tabela" });
    expect(botoes).toHaveLength(4);
    botoes[0]!.click();
    expect(await screen.findByRole("columnheader", { name: "Ocupação" })).toBeTruthy();
  });
});

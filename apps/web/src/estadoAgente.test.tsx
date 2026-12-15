import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { App } from "./App";
import { estadoVivo, fala, type AtividadeAgente } from "./jogo/estadoAgente";

const agora = new Date("2026-12-14T15:00:00Z"); // 12h em SP
const min = (m: number) => new Date(+agora - m * 60_000).toISOString();
const at = (p: Partial<AtividadeAgente> = {}): AtividadeAgente => ({ ultimaAcao: null, pendentes: 0, avisos: 0, execucoes: [{ chave: "x:y", ultimaEm: min(1), ok: true, erro: null }], ...p });

describe("estado ao vivo dos agentes", () => {
  it("cobre cada estado", () => {
    expect(estadoVivo({ id: "atendimento", ativo: true }, undefined, agora, 12)).toBe("futuro");
    expect(estadoVivo({ id: "gerente", ativo: false }, at(), agora, 12)).toBe("pausado");
    expect(estadoVivo({ id: "gerente", ativo: true }, at({ execucoes: [{ chave: "gerente:dia", ultimaEm: min(1), ok: false, erro: "falhou" }] }), agora, 12)).toBe("erro");
    expect(estadoVivo({ id: "financeiro", ativo: true }, at({ pendentes: 2 }), agora, 12)).toBe("esperando");
    expect(estadoVivo({ id: "gerente", ativo: true }, at(), agora, 12)).toBe("trabalhando");
    expect(estadoVivo({ id: "gerente", ativo: true }, at({ execucoes: [{ chave: "g", ultimaEm: min(10), ok: true, erro: null }] }), agora, 12)).toBe("de_olho");
    expect(estadoVivo({ id: "gerente", ativo: true }, at({ execucoes: [{ chave: "g", ultimaEm: min(30), ok: true, erro: null }] }), agora, 12)).toBe("dormindo");
    expect(estadoVivo({ id: "gerente", ativo: true }, undefined, agora, 12)).toBe("dormindo");
  });

  it("à noite descansa; a Pesquisa só cochila depois de 8 dias sem rodar", () => {
    const rodou = at({ execucoes: [{ chave: "g", ultimaEm: min(10), ok: true, erro: null }] });
    expect(estadoVivo({ id: "gerente", ativo: true }, rodou, agora, 23)).toBe("dormindo");
    const pesquisa = at({ execucoes: [{ chave: "pesquisa:semanal", ultimaEm: min(3 * 24 * 60), ok: true, erro: null }] });
    expect(estadoVivo({ id: "pesquisa", ativo: true }, pesquisa, agora, 12)).toBe("de_olho");
  });

  it("falas usam só contagens", () => {
    expect(fala("financeiro", "esperando", at({ pendentes: 1 }))).toBe("Deixei 1 lembrete para vocês aprovarem.");
    expect(fala("financeiro", "esperando", at({ pendentes: 3 }))).toBe("Deixei 3 lembretes para vocês aprovarem.");
    expect(fala("producao", "esperando", at({ pendentes: 2 }))).toBe("2 vídeos prontos para aprovar.");
    expect(fala("operacoes", "de_olho", at({ avisos: 1 }))).toBe("1 aviso de manutenção em aberto.");
    expect(fala("gerente", "dormindo")).toMatch(/descansando/);
    const comNome = at({ pendentes: 1, ultimaAcao: { acao: "preparou lembrete para Carla Mendes", motivo: null, criadoEm: min(1) } });
    for (const id of ["gerente", "financeiro", "operacoes", "pesquisa", "producao", "publicacao"]) {
      for (const e of ["trabalhando", "esperando", "de_olho"] as const) expect(fala(id, e, comNome)).not.toMatch(/Carla/);
    }
  });
});

describe("tela Agentes", () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); location.hash = ""; });
  const servidor = (modoJogo: boolean) => vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
    const u = String(url);
    const json = (x: unknown) => new Response(JSON.stringify(x), { status: 200 });
    if (u.includes("/auth/eu")) return json({ usuario: { id: "u1", nome: "Fabiano", papel: "dono" } });
    if (u.includes("/jogo/estado")) return json({ pontos: 0, pontosHoje: 0, nivel: 1, noNivel: 0, paraProximo: 100, sequencia: 0, preferencias: { modoJogo, som: false, tutorialVisto: true, notificacoes: {} } });
    if (u.endsWith("/agentes")) return json([{ id: "financeiro", nome: "Financeiro", quandoEntra: "A cada 10 min", faz: "Prepara lembretes.", naoFaz: "Não envia nada.", exigeAprovacao: true, ativo: true }]);
    if (u.includes("/agentes/atividade")) return json({ financeiro: { ultimaAcao: null, pendentes: 2, avisos: 0, execucoes: [{ chave: "financeiro:lembretes", ultimaEm: new Date().toISOString(), ok: true, erro: null }] } });
    return json([]);
  });

  it("no modo jogo mostra a ficha com a fala do personagem", async () => {
    location.hash = "agentes";
    servidor(true);
    render(<App />);
    expect(await screen.findByText("Deixei 2 lembretes para vocês aprovarem.")).toBeTruthy();
    expect(screen.getAllByText("Esperando vocês").length).toBeGreaterThan(0);
  });

  it("no modo painel fica só o texto de sempre", async () => {
    location.hash = "agentes";
    servidor(false);
    render(<App />);
    expect(await screen.findByText("Trabalhando")).toBeTruthy();
    expect(screen.queryByText(/Deixei 2 lembretes/)).toBeNull();
  });
});

describe("Agente Next Fit", () => {
  const nf = (estado: "lendo" | "de_olho" | "esperando_login" | "erro" | "parado") => ({
    ultimaAcao: null, pendentes: 0, avisos: 0, execucoes: [],
    nextfit: { estado, certasHoje: 37, fontes: [
      { fonte: "aulas", ultimaEm: "2026-12-14T12:00:00Z", ok: true, itens: 64 },
      { fonte: "acessos", ultimaEm: "2026-12-14T12:00:00Z", ok: true, itens: 12 },
      { fonte: "mensalidades", ultimaEm: "2026-12-14T11:50:00Z", ok: estado !== "erro", itens: 900 },
      { fonte: "estoque", ultimaEm: "2026-12-14T11:50:00Z", ok: true, itens: 5 },
    ] },
  });
  const agora = new Date("2026-12-14T12:00:30Z");
  it("mostra o estado da leitura", () => {
    expect(estadoVivo({ id: "nextfit", ativo: true }, nf("lendo"), agora, 9)).toBe("trabalhando");
    expect(estadoVivo({ id: "nextfit", ativo: true }, nf("de_olho"), agora, 9)).toBe("de_olho");
    expect(estadoVivo({ id: "nextfit", ativo: true }, nf("de_olho"), agora, 23)).toBe("dormindo");
    expect(estadoVivo({ id: "nextfit", ativo: true }, nf("esperando_login"), agora, 9)).toBe("esperando");
    expect(estadoVivo({ id: "nextfit", ativo: true }, nf("parado"), agora, 9)).toBe("erro");
    expect(estadoVivo({ id: "nextfit", ativo: true }, undefined, agora, 9)).toBe("erro");
  });
  it("fala só com contagens, nunca com nomes", () => {
    expect(fala("nextfit", "trabalhando", nf("lendo"))).toBe("Trazendo o Next Fit: 4 de 4 leituras em dia.");
    expect(fala("nextfit", "de_olho", nf("de_olho"))).toBe("De olho no Next Fit. 37 leituras certas hoje.");
    expect(fala("nextfit", "erro", nf("erro"))).toMatch(/^3 leituras em dia de 4/);
    expect(fala("nextfit", "esperando", nf("esperando_login"))).toMatch(/entrar-nextfit\.cmd/);
  });
});

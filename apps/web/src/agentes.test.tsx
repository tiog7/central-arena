import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { App } from "./App";
import { linkWhatsapp } from "./paginas/FilaAprovacoes";

afterEach(() => { cleanup(); vi.restoreAllMocks(); location.hash = ""; });

type Chamada = { url: string; metodo: string; corpo: unknown };
function servidor(rotas: (url: string) => unknown) {
  const chamadas: Chamada[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
    const u = String(url);
    chamadas.push({ url: u, metodo: init?.method ?? "GET", corpo: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (u.includes("/auth/eu")) return new Response(JSON.stringify({ usuario: { id: "u-jaque", nome: "Jaqueline", papel: "recepcao" } }), { status: 200 });
    return new Response(JSON.stringify(rotas(u) ?? {}), { status: 200 });
  });
  return chamadas;
}

const lembrete = (extra = {}) => ({
  id: "a1", agenteId: "financeiro", tipo: "lembrete_mensalidade", titulo: "Vence em breve · Carla Mendes", texto: "Oi Carla! Sua mensalidade de R$ 189,00 vence amanhã.",
  para: "Carla Mendes", telefone: "(24) 99999-1234", motivo: "Vence em 1 dia.", situacao: "pendente", decididoPor: null, decididoEm: null, criadoEm: "2026-12-14T11:00:00Z", ...extra,
});

describe("fila de aprovação", () => {
  it("mostra o lembrete com o motivo e aprova com um toque", async () => {
    location.hash = "agentes";
    const chamadas = servidor((u) => (u.endsWith("/aprovacoes") ? [lembrete()] : u.includes("/agentes/atividade") ? {} : []));
    render(<App />);
    expect(await screen.findByText("Vence em breve · Carla Mendes")).toBeTruthy();
    expect(screen.getByText("Vence em 1 dia.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Aprovar" }));
    await waitFor(() => expect(chamadas.some((c) => c.metodo === "PATCH" && c.url.endsWith("/aprovacoes/a1"))).toBe(true));
    expect(chamadas.find((c) => c.metodo === "PATCH")!.corpo).toEqual({ acao: "aprovar" });
  });

  it("aprovado vira texto pronto para copiar e abrir no WhatsApp, sem envio automático", async () => {
    location.hash = "mensalidades";
    servidor((u) => (u.includes("situacao=aprovada") ? [lembrete({ situacao: "aprovada", decididoPor: "Jaqueline" })] : u.endsWith("/aprovacoes") ? [] : u.endsWith("/dados/mensalidades") ? { resumo: { recebidas: 0, recebidoCentavos: 0, aVencer7Dias: 1, aVencerCentavos: 18900, atrasadas: 0, atrasadoCentavos: 0 }, atrasadas: [], aVencer: [] } : []));
    render(<App />);
    expect(await screen.findByText("Lembretes prontos para aprovar")).toBeTruthy();
    const link = await screen.findByRole("link", { name: "Abrir no WhatsApp" });
    expect(link.getAttribute("href")).toContain("https://wa.me/5524999991234?text=Oi%20Carla");
    expect(screen.getByRole("button", { name: "Já enviei" })).toBeTruthy();
  });

  it("monta o link do WhatsApp só com telefone válido", () => {
    expect(linkWhatsapp("24 99999-1234", "oi")).toBe("https://wa.me/5524999991234?text=oi");
    expect(linkWhatsapp("+55 (24) 3333-1234", "oi")).toBe("https://wa.me/552433331234?text=oi");
    expect(linkWhatsapp("123", "oi")).toBeNull();
    expect(linkWhatsapp(null, "oi")).toBeNull();
  });
});

describe("recados", () => {
  it("mostra a conversa com o Gerente e envia recado", async () => {
    location.hash = "recados";
    const chamadas = servidor((u) => u.includes("/recados")
      ? [
        { id: "r1", autor: "u-fab", autorNome: "Fabiano", para: "recepcao", texto: "Jaque, compra 10 toucas até sexta", criadoEm: "2026-12-14T11:58:00Z" },
        { id: "r2", autor: "gerente", autorNome: "Gerente", para: "todos", texto: "Anotei a tarefa do recado de Fabiano", criadoEm: "2026-12-14T11:59:00Z" },
      ]
      : u.includes("/tarefas")
        ? [{ id: "t1", titulo: "Comprar 10 toucas", responsavel: "recepcao", responsavelNome: "Jaqueline", prazo: null, feita: false, criadaPor: "gerente" }]
        : []);
    render(<App />);
    expect(await screen.findByText("Jaque, compra 10 toucas até sexta")).toBeTruthy();
    expect(screen.getByText("Gerente (agente)")).toBeTruthy();
    expect(await screen.findByText("Comprar 10 toucas")).toBeTruthy();
    expect(screen.getByText("pelo Gerente")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Escreva um recado"), { target: { value: "Toucas compradas!" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(chamadas.some((c) => c.metodo === "POST" && c.url.endsWith("/recados"))).toBe(true));
    expect(chamadas.find((c) => c.metodo === "POST" && c.url.endsWith("/recados"))!.corpo).toEqual({ texto: "Toucas compradas!", para: "dono" });
  });
});

describe("conteúdo", () => {
  const pauta = (extra = {}) => ({
    id: "p1", titulo: "3 erros na respiração do crawl", formato: "reel", assunto: "Técnica", ideia: "Mostrar os erros.", porque: "Tema em alta.",
    inspiracoes: [{ titulo: "Referência", url: "https://exemplo.com" }], situacao: "sugerida", roteiro: null, motivo: null, criadaPor: "pesquisa", criadoEm: "2026-12-14T11:00:00Z", materiais: [], posts: [], ...extra,
  });

  it("aprova a pauta sugerida", async () => {
    location.hash = "conteudo";
    const chamadas = servidor((u) => (u.includes("/conteudo/pautas") ? [pauta()] : []));
    render(<App />);
    expect(await screen.findByText("3 erros na respiração do crawl")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Referência" }).getAttribute("href")).toBe("https://exemplo.com");
    fireEvent.click(screen.getByRole("button", { name: "Aprovar pauta" }));
    await waitFor(() => expect(chamadas.find((c) => c.metodo === "PATCH")?.corpo).toEqual({ acao: "aprovar" }));
  });

  it("mostra a prévia do vídeo editado para aprovar", async () => {
    location.hash = "conteudo";
    const material = { id: "m1", tipo: "video", original: "a.mp4", nomeOriginal: "IMG_1.MOV", editado: "m1-editado.mp4", capa: "m1-capa.jpg", legendas: "1\n00:00:00,000 --> 00:00:02,000\nOi\n", duracaoSeg: 31.2, situacao: "pronto", erro: null, observacao: null, enviadoPor: "Fabiano", criadoEm: "2026-12-14T11:00:00Z" };
    servidor((u) => (u.includes("/conteudo/pautas") ? [pauta({ situacao: "editando", materiais: [material], roteiro: { gancho: "G", cenas: [{ mostrar: "M", fala: "F", segundos: 3 }], legenda: "L", hashtags: [], dicas: "D" } })] : []));
    render(<App />);
    fireEvent.click(await screen.findByRole("tab", { name: /Produção/ }));
    expect((await screen.findByLabelText("Prévia: 3 erros na respiração do crawl")).getAttribute("src")).toBe("/api/conteudo/arquivos/m1-editado.mp4");
    expect(screen.getByText(/31 s depois dos cortes/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ajustar legendas" }));
    expect((screen.getByLabelText(/Legendas do vídeo/) as HTMLTextAreaElement).value).toContain("00:00:00,000");
  });
});

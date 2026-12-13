import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { prisma } from "@arena/db";
import * as z from "zod/v4";
import type { Redator } from "../src/ia";
import { legendasDoRoteiro, lerSilencios, linhasDaCapa, sondar, srtValido, trechosParaManter } from "../src/edicao";
import { agendarPublicacoes, editarMateriais, escreverRoteiros, roteiroPadrao, rodarPesquisa } from "../src/conteudo";

const sp = (s: string) => new Date(`${s}:00-03:00`);
const AGORA = sp("2026-12-14T09:00"); // segunda

const temFfmpeg = (() => { try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); return true; } catch { return false; } })();

function redatorFalso(resposta: unknown) {
  const pedidos: { pedido: string; opcoes?: { pesquisarNaWeb?: boolean } }[] = [];
  const r: Redator = {
    async pedir(_a, pedido, esquema, _extra, opcoes) {
      pedidos.push({ pedido, opcoes });
      const p = (esquema as z.ZodType).safeParse(resposta);
      return (p.success ? p.data : null) as never;
    },
  };
  return { r, pedidos };
}

const limpar = async () => {
  await prisma.post.deleteMany(); await prisma.material.deleteMany(); await prisma.pauta.deleteMany(); await prisma.configuracao.deleteMany();
  await prisma.recado.deleteMany(); await prisma.diario.deleteMany(); await prisma.cliente.deleteMany(); await prisma.itemBase.deleteMany();
};

beforeEach(async () => {
  if (!process.env.DATABASE_URL?.includes("test")) throw new Error("Use um banco de testes.");
  await limpar();
});
afterAll(async () => { await limpar(); await prisma.$disconnect(); });

describe("edição: cortes, legendas e capa", () => {
  it("lê os silêncios do FFmpeg e corta mantendo uma folga", () => {
    const saida = "[silencedetect] silence_start: 2.1\n[silencedetect] silence_end: 4.6 | silence_duration: 2.5\n[silencedetect] silence_start: 9.2\n";
    const sil = lerSilencios(saida);
    expect(sil).toEqual([{ ini: 2.1, fim: 4.6 }, { ini: 9.2, fim: Infinity }]);
    expect(trechosParaManter(10, sil)).toEqual([{ ini: 0, fim: 2.35 }, { ini: 4.35, fim: 9.45 }]);
    // limite do formato
    const longo = trechosParaManter(200, [], { maximo: 60 });
    expect(longo).toEqual([{ ini: 0, fim: 60 }]);
    // vídeo todo em silêncio: usa inteiro
    expect(trechosParaManter(8, [{ ini: 0, fim: Infinity }])).toEqual([{ ini: 0, fim: 8 }]);
  });

  it("legendas do roteiro em blocos curtos e dentro da duração", () => {
    const srt = legendasDoRoteiro(["Você sabia que a respiração lateral muda tudo no crawl?", "Faz assim."], 6);
    expect(srtValido(srt)).toBe(true);
    const blocos = srt.trim().split("\n\n");
    expect(blocos).toHaveLength(3);
    expect(blocos.every((b) => b.split("\n")[2].split(" ").length <= 6)).toBe(true);
    expect(blocos[2]).toMatch(/--> 00:00:05,9/);
    expect(srtValido("isso não é legenda")).toBe(false);
    expect(linhasDaCapa("3 erros na respiração do crawl")).toEqual(["3 erros na", "respiração do", "crawl"]);
  });

  it.skipIf(!temFfmpeg)("edita um vídeo deitado para 9:16, corta o silêncio e faz a capa", async () => {
    const pasta = mkdtempSync(path.join(tmpdir(), "arena-video-"));
    execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "testsrc=size=640x360:rate=30:duration=7",
      "-f", "lavfi", "-i", "aevalsrc='if(between(t,2,4.5),0,0.4*sin(2*PI*440*t))':s=44100:d=7", "-c:v", "libx264", "-preset", "ultrafast", "-c:a", "aac", "-shortest", path.join(pasta, "bruto.mp4")]);

    const pauta = await prisma.pauta.create({ data: { titulo: "3 erros na respiração do crawl", formato: "reel", assunto: "Técnica", ideia: "x", porque: "y", semana: "2026-W51", criadaPor: "pesquisa", situacao: "editando", roteiro: roteiroPadrao({ titulo: "3 erros na respiração do crawl", ideia: "Mostrar a respiração lateral.", formato: "reel" }) } });
    const m = await prisma.material.create({ data: { pautaId: pauta.id, tipo: "video", original: "bruto.mp4", nomeOriginal: "IMG_0001.MOV", enviadoPor: "u" } });

    expect(await editarMateriais(prisma, pasta, AGORA)).toBe(1);
    const pronto = await prisma.material.findUniqueOrThrow({ where: { id: m.id } });
    expect(pronto.erro).toBeNull();
    expect(pronto.situacao).toBe("pronto");
    expect(pronto.duracaoSeg).toBeGreaterThan(4);
    expect(pronto.duracaoSeg).toBeLessThan(5.5); // ~2 s de silêncio cortados
    expect(srtValido(pronto.legendas!)).toBe(true);
    const s = await sondar(path.join(pasta, pronto.editado!));
    expect([s.largura, s.altura, s.temAudio]).toEqual([1080, 1920, true]);
    expect(existsSync(path.join(pasta, pronto.capa!))).toBe(true);
    expect((await prisma.recado.findFirstOrThrow()).texto).toContain("está editado");
    // sem o modelo do whisper neste ambiente: plano B, legendas do roteiro, anotado no Diário
    expect((await prisma.diario.findFirstOrThrow({ where: { ator: "producao" } })).motivo).toMatch(/Legendas (tiradas do roteiro|transcritas da fala)/);
    expect(await editarMateriais(prisma, pasta, AGORA)).toBe(0); // nada mais na fila
  }, 60_000);

  it.skipIf(!temFfmpeg)("marca erro sem travar a fila quando o arquivo não é vídeo", async () => {
    const pasta = mkdtempSync(path.join(tmpdir(), "arena-video-"));
    const pauta = await prisma.pauta.create({ data: { titulo: "T", formato: "reel", assunto: "A", ideia: "x", porque: "y", semana: "2026-W51", criadaPor: "u", situacao: "editando" } });
    const m = await prisma.material.create({ data: { pautaId: pauta.id, tipo: "video", original: "nao-existe.mp4", nomeOriginal: "x.mp4", enviadoPor: "u" } });
    await editarMateriais(prisma, pasta, AGORA);
    expect((await prisma.material.findUniqueOrThrow({ where: { id: m.id } })).situacao).toBe("erro");
  });
});

describe("Pesquisa de conteúdo", () => {
  it("sem a IA, sugere pautas da lista própria uma vez por semana", async () => {
    const r = await rodarPesquisa(prisma, null, AGORA);
    expect(r).toEqual({ novas: 5, comIa: false }); // 3 reels + 1 post + 1 extra
    expect(await rodarPesquisa(prisma, null, AGORA)).toEqual({ novas: 0, comIa: false });
    const pautas = await prisma.pauta.findMany();
    expect(new Set(pautas.map((p) => p.titulo)).size).toBe(5);
    expect((await prisma.recado.findFirstOrThrow()).para).toBe("dono");
  });

  it("com a IA, pesquisa na web sem mandar dado de aluno e evita repetir assunto", async () => {
    await prisma.cliente.create({ data: { nome: "Carla Mendes" } });
    await prisma.pauta.create({ data: { titulo: "Como virar na parede", formato: "reel", assunto: "Técnica", ideia: "x", porque: "y", semana: "2026-W40", criadaPor: "pesquisa", situacao: "publicada" } });
    const { r, pedidos } = redatorFalso({
      pautas: [{ titulo: "Treino de pernada com prancha", formato: "reel", assunto: "Dicas de técnica de nado", ideia: "i", porque: "p", inspiracoes: [{ titulo: "Ref", url: "https://exemplo.com/a" }, { titulo: "ruim", url: "javascript:alert(1)" }] }],
    });
    const res = await rodarPesquisa(prisma, r, AGORA);
    expect(res).toEqual({ novas: 1, comIa: true });
    expect(pedidos[0].opcoes?.pesquisarNaWeb).toBe(true);
    expect(pedidos[0].pedido).toContain("Como virar na parede");
    expect(pedidos[0].pedido).not.toContain("Carla");
    const p = await prisma.pauta.findFirstOrThrow({ where: { criadaPor: "pesquisa", semana: "2026-W51" } });
    expect(p.inspiracoes).toEqual([{ titulo: "Ref", url: "https://exemplo.com/a" }]);
  });
});

describe("Produção e Publicação", () => {
  it("pauta aprovada ganha roteiro e vai para o Fabiano gravar", async () => {
    await prisma.pauta.create({ data: { titulo: "Por que a água protege as articulações", formato: "reel", assunto: "Hidro", ideia: "Explicar flutuação.", porque: "p", semana: "2026-W51", criadaPor: "pesquisa", situacao: "aprovada" } });
    expect(await escreverRoteiros(prisma, null)).toBe(1);
    const p = await prisma.pauta.findFirstOrThrow();
    expect(p.situacao).toBe("gravando");
    expect((p.roteiro as { cenas: unknown[] }).cenas.length).toBeGreaterThan(2);
    const recado = await prisma.recado.findFirstOrThrow();
    expect(recado).toMatchObject({ autor: "producao", para: "dono" });
    expect(recado.texto).toContain("Roteiro: Por que a água protege as articulações");
  });

  it("agenda o que está pronto nas vagas do calendário e avisa na hora de postar", async () => {
    const pauta = await prisma.pauta.create({ data: { titulo: "Um minuto da hidro", formato: "reel", assunto: "Hidro", ideia: "i", porque: "p", semana: "2026-W51", criadaPor: "pesquisa", situacao: "pronta", roteiro: roteiroPadrao({ titulo: "Um minuto da hidro", ideia: "i", formato: "reel" }) } });
    await prisma.material.create({ data: { pautaId: pauta.id, tipo: "video", original: "a.mp4", nomeOriginal: "a.mp4", enviadoPor: "u", situacao: "aprovado", editado: "a-editado.mp4" } });

    const r = await agendarPublicacoes(prisma, AGORA);
    expect(r.agendados).toBeGreaterThan(5); // o reel + os stories das 2 semanas
    const reel = await prisma.post.findFirstOrThrow({ where: { pautaId: pauta.id } });
    expect(reel.formato).toBe("reel");
    expect(reel.legenda).toContain("#arenapetrovale");
    expect(reel.agendadoPara.toISOString()).toMatch(/T21:30:00/); // 18:30 em São Paulo
    expect((await prisma.pauta.findUniqueOrThrow({ where: { id: pauta.id } })).situacao).toBe("agendada");

    // rodar de novo não duplica
    expect((await agendarPublicacoes(prisma, AGORA)).agendados).toBe(0);

    // na hora do reel, avisa a equipe uma vez só (publicar no Instagram ainda é manual)
    const naHora = new Date(reel.agendadoPara.getTime() - 5 * 60_000);
    await agendarPublicacoes(prisma, naHora);
    expect((await prisma.post.findUniqueOrThrow({ where: { id: reel.id } })).situacao).toBe("avisado");
    const aviso = await prisma.recado.findFirstOrThrow({ where: { autor: "publicacao", texto: { contains: "Um minuto da hidro" } } });
    expect(aviso.texto).toContain("Hora de postar");
  });
});


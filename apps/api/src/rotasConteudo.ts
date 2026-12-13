import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import multipart from "@fastify/multipart";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rm, stat } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma } from "@arena/db";
import { CONFIG_CONTEUDO_PADRAO, validarConfigConteudo, vagasDoCalendario, type ConfigConteudo } from "@arena/lei";

/**
 * Fase 6: fábrica de conteúdo. Pautas, envio de vídeos, prévia editada, calendário e memória de conteúdo.
 * Nada é publicado no Instagram daqui: a equipe posta à mão e marca "Publicado" até a integração (fase 5).
 */

type Guarda = (req: FastifyRequest, reply: FastifyReply) => Promise<unknown>;
type Registrar = (req: FastifyRequest, acao: string, motivo?: string, dados?: unknown) => Promise<unknown>;

export const PASTA_VIDEOS_PADRAO = process.env.PASTA_VIDEOS ?? fileURLToPath(new URL("../../../dados/videos", import.meta.url));
const LIMITE_ARQUIVO = 1024 * 1024 * 1024; // 1 GB
const TIPOS = { "video/mp4": ".mp4", "video/quicktime": ".mov", "video/webm": ".webm", "video/x-m4v": ".m4v", "image/jpeg": ".jpg", "image/png": ".png", "image/heic": ".heic", "image/webp": ".webp" } as Record<string, string>;
const SRT = /^\d+\n\d{2}:\d{2}:\d{2},\d{3} --> \d{2}:\d{2}:\d{2},\d{3}\n.{1,200}/s;
const srtValido = (s: string) => s.replace(/\r/g, "").trim().split(/\n\s*\n/).every((b) => SRT.test(b.trim()));

async function lerConfig(): Promise<ConfigConteudo> {
  const c = await prisma.configuracao.findUnique({ where: { chave: "conteudo" } });
  return validarConfigConteudo(c?.valor).config ?? CONFIG_CONTEUDO_PADRAO;
}

export async function rotasConteudo(app: FastifyInstance, ctx: { autenticar: Guarda; soDono: Guarda; registrar: Registrar; agora: () => Date; pasta?: string }) {
  const { autenticar, soDono, registrar, agora } = ctx;
  const pasta = ctx.pasta ?? PASTA_VIDEOS_PADRAO;
  const avisar = () => app.tempoReal.avisar(["agentes"]);
  await app.register(multipart, { limits: { fileSize: LIMITE_ARQUIVO, files: 1, fields: 5 } });

  // ---------- Pautas ----------
  app.get("/conteudo/pautas", { preHandler: autenticar }, async (req) => {
    const { ver } = z.object({ ver: z.enum(["ativas", "todas"]).default("ativas") }).parse(req.query);
    return prisma.pauta.findMany({
      where: ver === "ativas" ? { situacao: { notIn: ["recusada", "publicada"] } } : {},
      orderBy: [{ criadoEm: "desc" }],
      include: { materiais: { orderBy: { criadoEm: "desc" } }, posts: { where: { situacao: { not: "cancelado" } }, orderBy: { agendadoPara: "asc" } } },
      take: 150,
    });
  });

  app.post("/conteudo/pautas", { preHandler: autenticar }, async (req, reply) => {
    const d = z.object({
      titulo: z.string().trim().min(3).max(120),
      formato: z.enum(["reel", "post", "story"]),
      assunto: z.string().trim().min(2).max(80),
      ideia: z.string().trim().min(3).max(1000),
    }).parse(req.body);
    const t = agora();
    const semana = semanaIso(t);
    const dono = req.user.papel === "dono";
    const p = await prisma.pauta.create({ data: { ...d, porque: dono ? "Ideia do Fabiano." : `Ideia de ${req.user.nome}.`, semana, criadaPor: req.user.id, situacao: dono ? "aprovada" : "sugerida" } });
    await registrar(req, `criou a pauta: ${p.titulo}`);
    avisar();
    return reply.code(201).send(p);
  });

  app.patch("/conteudo/pautas/:id", { preHandler: autenticar }, async (req, reply) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    const corpo = z.object({ acao: z.enum(["aprovar", "recusar", "reabrir"]), motivo: z.string().trim().max(300).optional() }).parse(req.body);
    const atual = await prisma.pauta.findUniqueOrThrow({ where: { id } });
    const permitido = { aprovar: ["sugerida"], recusar: ["sugerida", "aprovada", "gravando"], reabrir: ["recusada"] }[corpo.acao];
    if (!permitido.includes(atual.situacao)) return reply.code(409).send({ erro: `Esta pauta está "${atual.situacao}" e não pode ser marcada assim.` });
    const situacao = { aprovar: "aprovada", recusar: "recusada", reabrir: "sugerida" }[corpo.acao];
    const p = await prisma.pauta.update({ where: { id }, data: { situacao, motivo: corpo.acao === "recusar" ? corpo.motivo ?? null : atual.motivo } });
    await registrar(req, `${{ aprovar: "aprovou", recusar: "recusou", reabrir: "reabriu" }[corpo.acao]} a pauta: ${atual.titulo}`, corpo.motivo);
    avisar();
    return p;
  });

  // ---------- Envio do material gravado ----------
  app.post("/conteudo/pautas/:id/material", { preHandler: autenticar }, async (req, reply) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    const pauta = await prisma.pauta.findUniqueOrThrow({ where: { id } });
    if (!["aprovada", "gravando", "editando", "pronta"].includes(pauta.situacao)) {
      return reply.code(409).send({ erro: "Só dá para enviar vídeo de pauta aprovada." });
    }
    const arquivo = await req.file();
    if (!arquivo) return reply.code(400).send({ erro: "Escolha um vídeo ou foto." });
    const ext = TIPOS[arquivo.mimetype];
    if (!ext) { arquivo.file.resume(); return reply.code(400).send({ erro: "Formato não aceito. Envie vídeo (MP4, MOV) ou foto (JPG, PNG)." }); }
    await mkdir(pasta, { recursive: true });
    const nome = `${randomUUID()}-original${ext}`;
    const destino = path.join(pasta, nome);
    await pipeline(arquivo.file, createWriteStream(destino));
    if (arquivo.file.truncated) { await rm(destino, { force: true }); return reply.code(413).send({ erro: "Arquivo maior que 1 GB." }); }
    const tipo = arquivo.mimetype.startsWith("image/") ? "foto" : "video";
    const m = await prisma.material.create({ data: { pautaId: id, tipo, original: nome, nomeOriginal: arquivo.filename.slice(0, 200), enviadoPor: req.user.nome } });
    await prisma.pauta.update({ where: { id }, data: { situacao: "editando" } });
    await registrar(req, `enviou o ${tipo === "foto" ? "material" : "vídeo"} de "${pauta.titulo}"`, undefined, { materialId: m.id });
    avisar();
    return reply.code(201).send(m);
  });

  // Arquivos (vídeo original, editado e capa). Aceita pedido por partes para o player do celular avançar o vídeo.
  app.get("/conteudo/arquivos/:nome", { preHandler: autenticar }, async (req, reply) => {
    const { nome } = z.object({ nome: z.string().regex(/^[\w-]+\.(mp4|mov|webm|m4v|jpg|png|heic|webp)$/) }).parse(req.params);
    const arquivo = path.join(pasta, nome);
    const info = await stat(arquivo).catch(() => null);
    if (!info) return reply.code(404).send({ erro: "Arquivo não encontrado." });
    const tipo = Object.entries(TIPOS).find(([, e]) => nome.endsWith(e))?.[0] ?? "application/octet-stream";
    reply.header("Content-Type", tipo).header("Accept-Ranges", "bytes").header("Cache-Control", "private, max-age=3600");
    const faixa = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
    if (faixa && (faixa[1] || faixa[2])) {
      const ini = faixa[1] ? Number(faixa[1]) : Math.max(0, info.size - Number(faixa[2]));
      const fim = faixa[1] && faixa[2] ? Math.min(Number(faixa[2]), info.size - 1) : info.size - 1;
      if (ini > fim || ini >= info.size) return reply.code(416).header("Content-Range", `bytes */${info.size}`).send();
      reply.code(206).header("Content-Range", `bytes ${ini}-${fim}/${info.size}`).header("Content-Length", fim - ini + 1);
      return reply.send(createReadStream(arquivo, { start: ini, end: fim }));
    }
    reply.header("Content-Length", info.size);
    if (req.query && (req.query as { baixar?: string }).baixar) reply.header("Content-Disposition", `attachment; filename="${nome}"`);
    return reply.send(createReadStream(arquivo));
  });

  // ---------- Aprovação do vídeo editado ----------
  app.patch("/conteudo/materiais/:id", { preHandler: autenticar }, async (req, reply) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    const corpo = z.object({
      acao: z.enum(["aprovar", "recusar", "refazer"]),
      legendas: z.string().max(20000).optional(),
      observacao: z.string().trim().max(500).optional(),
    }).parse(req.body);
    const m = await prisma.material.findUniqueOrThrow({ where: { id }, include: { pauta: true } });
    const permitido = { aprovar: ["pronto"], recusar: ["pronto", "erro"], refazer: ["pronto", "erro"] }[corpo.acao];
    if (!permitido.includes(m.situacao)) return reply.code(409).send({ erro: `Este vídeo está "${m.situacao}" e não pode ser marcado assim.` });
    if (corpo.legendas !== undefined && corpo.legendas.trim() && !srtValido(corpo.legendas)) {
      return reply.code(400).send({ erro: "As legendas precisam manter o número e o tempo de cada bloco (00:00:01,000 --> 00:00:03,000)." });
    }
    if (corpo.acao === "aprovar") {
      await prisma.material.update({ where: { id }, data: { situacao: "aprovado", observacao: corpo.observacao ?? null } });
      await prisma.pauta.update({ where: { id: m.pautaId }, data: { situacao: "pronta" } });
    } else if (corpo.acao === "recusar") {
      await prisma.material.update({ where: { id }, data: { situacao: "recusado", observacao: corpo.observacao ?? null } });
      await prisma.pauta.update({ where: { id: m.pautaId }, data: { situacao: "gravando" } });
    } else {
      await prisma.material.update({ where: { id }, data: { situacao: "enviado", erro: null, legendas: corpo.legendas?.trim() ? corpo.legendas.replace(/\r/g, "") : m.legendas, observacao: corpo.observacao ?? null } });
      await prisma.pauta.update({ where: { id: m.pautaId }, data: { situacao: "editando" } });
    }
    const verbo = { aprovar: "aprovou o vídeo", recusar: "pediu para regravar o vídeo", refazer: "pediu nova edição do vídeo" }[corpo.acao];
    await registrar(req, `${verbo} de "${m.pauta.titulo}"`, corpo.observacao);
    avisar();
    return prisma.material.findUniqueOrThrow({ where: { id } });
  });

  // ---------- Ajustes de frequência e assuntos (só o Fabiano) ----------
  app.get("/conteudo/config", { preHandler: autenticar }, async () => lerConfig());

  app.put("/conteudo/config", { preHandler: [autenticar, soDono] }, async (req, reply) => {
    const { config, problemas } = validarConfigConteudo(req.body);
    if (!config) return reply.code(400).send({ erro: "Confira os ajustes.", detalhes: problemas });
    const antes = await lerConfig();
    await prisma.configuracao.upsert({ where: { chave: "conteudo" }, update: { valor: config as object, atualizadoPor: req.user.nome }, create: { chave: "conteudo", valor: config as object, atualizadoPor: req.user.nome } });
    // Calendário refeito: o que estava agendado e ainda não saiu volta para a fila da Publicação.
    const futuros = await prisma.post.findMany({ where: { situacao: "agendado", agendadoPara: { gt: agora() } } });
    const pautas = futuros.map((p) => p.pautaId).filter((x): x is string => !!x);
    await prisma.post.deleteMany({ where: { id: { in: futuros.map((p) => p.id) } } });
    if (pautas.length) await prisma.pauta.updateMany({ where: { id: { in: pautas } }, data: { situacao: "pronta" } });
    await registrar(req, "mudou a frequência e os assuntos do conteúdo", undefined, { antes, depois: config });
    avisar();
    return config;
  });

  // ---------- Calendário e memória de conteúdo ----------
  app.get("/conteudo/calendario", { preHandler: autenticar }, async (req) => {
    const q = z.object({ de: z.string().datetime({ offset: true }).optional(), dias: z.coerce.number().int().min(1).max(42).default(14) }).parse(req.query);
    const de = q.de ? new Date(q.de) : new Date(agora().getTime() - 86400_000);
    const ate = new Date(de.getTime() + q.dias * 86400_000);
    const [posts, cfg] = await Promise.all([
      prisma.post.findMany({ where: { agendadoPara: { gte: de, lte: ate }, situacao: { not: "cancelado" } }, orderBy: { agendadoPara: "asc" }, include: { pauta: { include: { materiais: { where: { situacao: "aprovado" }, orderBy: { atualizadoEm: "desc" }, take: 1 } } } } }),
      lerConfig(),
    ]);
    const ocupadas = new Set(posts.map((p) => `${p.formato}:${p.agendadoPara.toISOString()}`));
    const vagas = vagasDoCalendario(cfg, new Date(Math.max(de.getTime(), agora().getTime())), ate).filter((v) => !ocupadas.has(`${v.formato}:${v.quando.toISOString()}`));
    return { posts: posts.map(({ pauta, ...p }) => ({ ...p, material: pauta?.materiais[0] ?? null })), vagas, config: cfg };
  });

  app.patch("/conteudo/posts/:id", { preHandler: autenticar }, async (req, reply) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    const n = z.coerce.number().int().min(0).max(100_000_000).optional();
    const corpo = z.object({
      acao: z.enum(["publicado", "cancelar", "desempenho"]),
      desempenho: z.object({ visualizacoes: n, curtidas: n, comentarios: n, salvos: n, compartilhamentos: n }).optional(),
    }).parse(req.body);
    const p = await prisma.post.findUniqueOrThrow({ where: { id } });
    const permitido = { publicado: ["agendado", "avisado"], cancelar: ["agendado", "avisado"], desempenho: ["publicado"] }[corpo.acao];
    if (!permitido.includes(p.situacao)) return reply.code(409).send({ erro: `Este post está "${p.situacao}" e não pode ser marcado assim.` });
    let novo;
    if (corpo.acao === "publicado") {
      novo = await prisma.post.update({ where: { id }, data: { situacao: "publicado", publicadoEm: agora() } });
      if (p.pautaId) await prisma.pauta.update({ where: { id: p.pautaId }, data: { situacao: "publicada" } });
    } else if (corpo.acao === "cancelar") {
      novo = await prisma.post.update({ where: { id }, data: { situacao: "cancelado" } });
      if (p.pautaId) await prisma.pauta.update({ where: { id: p.pautaId }, data: { situacao: "pronta" } });
    } else {
      novo = await prisma.post.update({ where: { id }, data: { desempenho: corpo.desempenho ?? {} } });
    }
    const verbo = { publicado: "marcou como publicado", cancelar: "tirou do calendário", desempenho: "anotou o desempenho de" }[corpo.acao];
    await registrar(req, `${verbo}: ${p.tema}`);
    avisar();
    return novo;
  });

  app.get("/conteudo/memoria", { preHandler: autenticar }, async () =>
    prisma.post.findMany({ where: { situacao: "publicado" }, orderBy: { publicadoEm: "desc" }, take: 200 }));
}

/** Semana ISO no fuso da Arena (igual à dos agentes). */
function semanaIso(d: Date) {
  const [a, m, dia] = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d).split("-").map(Number);
  const t = new Date(Date.UTC(a, m - 1, dia));
  const dow = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dow);
  const inicio = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const n = Math.ceil(((t.getTime() - inicio.getTime()) / 86400_000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(n).padStart(2, "0")}`;
}

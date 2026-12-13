import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { prisma } from "@arena/db";
import { avaliarProgresso, CATALOGO, cartasDoMes, chaveDe, mesSP, saudeAgora } from "./progresso";

/**
 * Jogo da Arena, etapa 1: missões do dia, pontos do time e sequência gentil.
 * As missões nascem dos dados que já existem e se concluem sozinhas quando a ação original é feita
 * (aprovar, marcar tarefa, resolver aviso, publicar…). Os pontos são da Arena como time (Lei, regra 1):
 * não há ranking entre pessoas nem ponto por volume de mensagens.
 */

type Guarda = (req: FastifyRequest, reply: FastifyReply) => Promise<unknown>;
type Registrar = (req: FastifyRequest, acao: string, motivo?: string, dados?: unknown) => Promise<unknown>;
type Para = "todos" | "dono" | "recepcao";

export interface MissaoPlano {
  chave: string; origem: string; referenciaId: string | null; agenteId: string;
  titulo: string; motivo: string; pontos: number; para: Para; link: string;
}

/** Retrato do que está pendente agora (só o necessário para montar as missões). */
export interface Retrato {
  aprovacoes: { id: string; titulo: string; motivo: string; situacao: string; agenteId: string }[];
  tarefas: { id: string; titulo: string; responsavel: string; prazo: Date | null; criadaPor: string }[];
  avisos: { id: string; agenteId: string; nivel: string; titulo: string; texto: string }[];
  pautas: { id: string; titulo: string; situacao: string; materialPronto: boolean }[];
  posts: { id: string; tema: string; formato: string; situacao: string; agendadoPara: Date; publicadoEm: Date | null; temDesempenho: boolean }[];
  baseMudouEm: Date | null;
}

const dataSP = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d);
const horaSP = (d: Date) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }).format(d);
const NOME_FORMATO: Record<string, string> = { reel: "reel", post: "post", story: "story" };

/** Quais missões deveriam estar abertas agora. Função pura, testada sem banco. */
export function planejarMissoes(r: Retrato, agora: Date): MissaoPlano[] {
  const out: MissaoPlano[] = [];
  for (const a of r.aprovacoes) {
    if (a.situacao === "pendente") out.push({ chave: `aprovar:${a.id}`, origem: "aprovar", referenciaId: a.id, agenteId: a.agenteId, titulo: `Aprovar: ${a.titulo}`, motivo: a.motivo, pontos: 10, para: "todos", link: "#mensalidades" });
    if (a.situacao === "aprovada") out.push({ chave: `enviar:${a.id}`, origem: "enviar", referenciaId: a.id, agenteId: a.agenteId, titulo: `Enviar pelo WhatsApp: ${a.titulo}`, motivo: "Já foi aprovado; falta mandar e tocar em \"Já enviei\".", pontos: 5, para: "recepcao", link: "#mensalidades" });
  }
  for (const t of r.tarefas) {
    const atrasada = t.prazo && t.prazo < agora;
    out.push({
      chave: `tarefa:${t.id}`, origem: "tarefa", referenciaId: t.id, agenteId: "gerente", titulo: t.titulo,
      motivo: t.prazo ? `${atrasada ? "Prazo passou" : "Prazo"}: ${dataSP(t.prazo).split("-").reverse().slice(0, 2).join("/")} às ${horaSP(t.prazo)}.` : t.criadaPor === "gerente" ? "Tarefa anotada pelo Gerente a partir de um recado." : "Tarefa da equipe.",
      pontos: 10, para: t.responsavel === "dono" ? "dono" : "recepcao", link: "#recados",
    });
  }
  for (const a of r.avisos) {
    if (a.nivel === "info") continue;
    const estoque = a.agenteId === "operacoes" && /acab|estoque|repor/i.test(a.titulo);
    out.push({
      chave: `aviso:${a.id}`, origem: "aviso", referenciaId: a.id, agenteId: a.agenteId === "sistema" ? "gerente" : a.agenteId,
      titulo: a.agenteId === "financeiro" ? a.titulo : `Resolver: ${a.titulo}`, motivo: a.texto.slice(0, 160), pontos: 15,
      para: a.agenteId === "sistema" ? "dono" : estoque ? "recepcao" : "todos", link: a.agenteId === "financeiro" ? "#mensalidades" : estoque ? "#estoque" : "#agentes",
    });
  }
  for (const p of r.pautas) {
    if (p.situacao === "sugerida") out.push({ chave: `pauta:${p.id}`, origem: "pauta", referenciaId: p.id, agenteId: "pesquisa", titulo: `Escolher pauta: ${p.titulo}`, motivo: "Aprove ou recuse; a recusa com motivo ensina a Pesquisa.", pontos: 5, para: "dono", link: "#conteudo" });
    if (p.situacao === "gravando") out.push({ chave: `gravar:${p.id}`, origem: "gravar", referenciaId: p.id, agenteId: "producao", titulo: `Gravar: ${p.titulo}`, motivo: "O roteiro está pronto; grave e envie o vídeo pela tela Conteúdo.", pontos: 20, para: "dono", link: "#conteudo" });
    if (p.materialPronto) out.push({ chave: `video:${p.id}`, origem: "video", referenciaId: p.id, agenteId: "producao", titulo: `Aprovar vídeo: ${p.titulo}`, motivo: "A edição terminou; confira a prévia.", pontos: 10, para: "dono", link: "#conteudo" });
  }
  for (const p of r.posts) {
    const naHora = p.situacao === "avisado" || (p.situacao === "agendado" && p.agendadoPara.getTime() - agora.getTime() < 60 * 60_000);
    if (naHora) out.push({ chave: `postar:${p.id}`, origem: "postar", referenciaId: p.id, agenteId: "publicacao", titulo: `Postar ${NOME_FORMATO[p.formato] ?? p.formato}: ${p.tema}`, motivo: `Marcado para ${horaSP(p.agendadoPara)}. Poste e marque "Publicado".`, pontos: 15, para: "todos", link: "#conteudo" });
    if (p.situacao === "publicado" && !p.temDesempenho && p.publicadoEm) {
      const dias = (agora.getTime() - p.publicadoEm.getTime()) / 86400_000;
      if (dias >= 3 && dias <= 30) out.push({ chave: `desempenho:${p.id}`, origem: "desempenho", referenciaId: p.id, agenteId: "publicacao", titulo: `Anotar desempenho: ${p.tema}`, motivo: "Os números do Instagram ajudam a Pesquisa a acertar as próximas pautas.", pontos: 5, para: "todos", link: "#conteudo" });
    }
  }
  // Manutenção da casa (regras simples, sem IA). Concluídas no botão "Feito" ou quando a Base muda.
  const mes = dataSP(agora).slice(0, 7);
  out.push({ chave: `manutencao:estoque:${mes}`, origem: "manutencao", referenciaId: null, agenteId: "operacoes", titulo: "Conferir os mínimos do estoque", motivo: "Uma vez por mês: os mínimos certos evitam faltar touca e óculos.", pontos: 10, para: "recepcao", link: "#estoque" });
  if (!r.baseMudouEm || agora.getTime() - r.baseMudouEm.getTime() > 60 * 86400_000) {
    out.push({ chave: `manutencao:base:${mes}`, origem: "manutencao", referenciaId: null, agenteId: "gerente", titulo: "Revisar a Base da Arena", motivo: "Faz mais de 60 dias sem mudança em turmas, preços ou perguntas frequentes.", pontos: 15, para: "dono", link: "#base" });
  }
  return out;
}

async function retrato(): Promise<Retrato> {
  const [aprovacoes, tarefas, avisos, pautas, posts, base] = await Promise.all([
    prisma.aprovacao.findMany({ where: { situacao: { in: ["pendente", "aprovada"] } }, select: { id: true, titulo: true, motivo: true, situacao: true, agenteId: true } }),
    prisma.tarefa.findMany({ where: { feita: false }, select: { id: true, titulo: true, responsavel: true, prazo: true, criadaPor: true } }),
    prisma.aviso.findMany({ where: { resolvido: false }, select: { id: true, agenteId: true, nivel: true, titulo: true, texto: true } }),
    prisma.pauta.findMany({ where: { situacao: { in: ["sugerida", "gravando", "editando"] } }, select: { id: true, titulo: true, situacao: true, materiais: { where: { situacao: "pronto" }, select: { id: true }, take: 1 } } }),
    prisma.post.findMany({ where: { OR: [{ situacao: { in: ["agendado", "avisado"] }, agendadoPara: { lte: new Date(Date.now() + 2 * 86400_000) } }, { situacao: "publicado", publicadoEm: { gte: new Date(Date.now() - 31 * 86400_000) } }] }, select: { id: true, tema: true, formato: true, situacao: true, agendadoPara: true, publicadoEm: true, desempenho: true }, take: 300 }),
    Promise.all([prisma.itemBase.aggregate({ _max: { atualizadoEm: true } }), prisma.turma.aggregate({ _max: { atualizadoEm: true } }), prisma.preco.aggregate({ _max: { atualizadoEm: true } })]),
  ]);
  const datas = base.map((b) => b._max.atualizadoEm).filter((d): d is Date => !!d);
  return {
    aprovacoes, tarefas, avisos,
    pautas: pautas.map((p) => ({ id: p.id, titulo: p.titulo, situacao: p.situacao, materialPronto: p.materiais.length > 0 })),
    posts: posts.map((p) => ({ ...p, temDesempenho: !!p.desempenho && Object.keys(p.desempenho as object).length > 0 })),
    baseMudouEm: datas.length ? new Date(Math.max(...datas.map((d) => d.getTime()))) : null,
  };
}

/** Situação final de uma missão que saiu do plano: concluída (a pessoa resolveu) ou expirada (perdeu o sentido). */
async function desfecho(m: { origem: string; referenciaId: string | null }): Promise<"concluida" | "expirada"> {
  if (!m.referenciaId) return "concluida";
  switch (m.origem) {
    case "aprovar": {
      const a = await prisma.aprovacao.findUnique({ where: { id: m.referenciaId }, select: { situacao: true } });
      return a && ["aprovada", "recusada", "enviada"].includes(a.situacao) ? "concluida" : "expirada";
    }
    case "enviar": return (await prisma.aprovacao.findUnique({ where: { id: m.referenciaId }, select: { situacao: true } }))?.situacao === "enviada" ? "concluida" : "expirada";
    case "tarefa": return (await prisma.tarefa.findUnique({ where: { id: m.referenciaId }, select: { feita: true } }))?.feita ? "concluida" : "expirada";
    case "aviso": return (await prisma.aviso.findUnique({ where: { id: m.referenciaId }, select: { resolvido: true } }))?.resolvido ? "concluida" : "expirada";
    case "pauta": return (await prisma.pauta.findUnique({ where: { id: m.referenciaId } })) ? "concluida" : "expirada";
    case "gravar": {
      const p = await prisma.pauta.findUnique({ where: { id: m.referenciaId }, select: { situacao: true } });
      return p && ["editando", "pronta", "agendada", "publicada"].includes(p.situacao) ? "concluida" : "expirada";
    }
    case "video": {
      const p = await prisma.pauta.findUnique({ where: { id: m.referenciaId }, select: { situacao: true } });
      return p && ["pronta", "agendada", "publicada", "gravando"].includes(p.situacao) ? "concluida" : "expirada";
    }
    case "postar": return (await prisma.post.findUnique({ where: { id: m.referenciaId }, select: { situacao: true } }))?.situacao === "publicado" ? "concluida" : "expirada";
    case "desempenho": {
      const p = await prisma.post.findUnique({ where: { id: m.referenciaId }, select: { desempenho: true } });
      return p?.desempenho && Object.keys(p.desempenho as object).length ? "concluida" : "expirada";
    }
    default: return "expirada";
  }
}

/** Abre as missões novas e fecha as que saíram do plano (com pontos quando a pessoa resolveu). */
export async function sincronizarMissoes(agora: Date) {
  const plano = planejarMissoes(await retrato(), agora);
  const chaves = new Set(plano.map((p) => p.chave));
  const abertas = await prisma.missao.findMany({ where: { situacao: "aberta" } });
  let mudou = false;
  for (const m of abertas) {
    if (chaves.has(m.chave)) continue;
    if (m.origem === "manutencao") {
      // manutenção da Base some do plano quando a Base muda: conta como feita; a do mês passado expira
      const desteMes = m.chave.endsWith(dataSP(agora).slice(0, 7));
      await fechar(m, desteMes ? "concluida" : "expirada", null, agora);
    } else {
      await fechar(m, await desfecho(m), null, agora);
    }
    mudou = true;
  }
  const existentes = new Set((await prisma.missao.findMany({ where: { chave: { in: [...chaves] } }, select: { chave: true } })).map((m) => m.chave));
  for (const p of plano) {
    if (existentes.has(p.chave)) continue;
    await prisma.missao.create({ data: p }).catch(() => undefined); // outra chamada pode ter criado ao mesmo tempo
    mudou = true;
  }
  // sequência gentil: o dia conta se em algum momento a fila de aprovação ficou zerada
  if (!plano.some((p) => p.origem === "aprovar")) {
    const dia = dataSP(agora);
    await prisma.diaArena.upsert({ where: { dia }, update: { filaZerada: true }, create: { dia, filaZerada: true } });
  }
  return mudou;
}

async function fechar(m: { id: string; titulo: string; pontos: number }, situacao: "concluida" | "expirada", por: string | null, agora: Date) {
  const r = await prisma.missao.updateMany({ where: { id: m.id, situacao: "aberta" }, data: { situacao, concluidaPor: por, concluidaEm: agora } });
  if (r.count && situacao === "concluida") await prisma.pontosArena.create({ data: { pontos: m.pontos, motivo: m.titulo, missaoId: m.id, criadoEm: agora } });
}

/** Nível da Arena: cada nível pede um pouco mais que o anterior (100, 250, 450, 700…). */
export function nivelDe(pontos: number) {
  let nivel = 1, precisa = 100, base = 0;
  while (pontos >= base + precisa) { base += precisa; nivel++; precisa += 50; }
  return { nivel, noNivel: pontos - base, paraProximo: precisa };
}

/** Dias seguidos (até hoje ou ontem) em que a fila de aprovação ficou zerada. */
export function sequencia(dias: string[], hoje: string) {
  const set = new Set(dias);
  const menos = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() - n); return x.toISOString().slice(0, 10); };
  let d = set.has(hoje) ? hoje : menos(hoje, 1);
  let n = 0;
  while (set.has(d)) { n++; d = menos(d, 1); }
  return n;
}

async function sequenciaAgora(agora: Date) {
  const dias = await prisma.diaArena.findMany({ where: { filaZerada: true }, orderBy: { dia: "desc" }, take: 400, select: { dia: true } });
  return sequencia(dias.map((d) => d.dia), dataSP(agora));
}

export function rotasJogo(app: FastifyInstance, ctx: { autenticar: Guarda; registrar: Registrar; agora: () => Date; intervaloSyncMs?: number }) {
  const intervalo = ctx.intervaloSyncMs ?? 3000;
  const { autenticar, registrar, agora } = ctx;
  let ultimaSync = 0;
  let emCurso: Promise<boolean> | null = null;
  // várias telas pedem ao mesmo tempo: sincroniza no máximo a cada 3 s
  const sync = async () => {
    if (emCurso) return emCurso;
    if (Date.now() - ultimaSync < intervalo) return false;
    emCurso = (async () => {
      const t = agora();
      const missoes = await sincronizarMissoes(t);
      const progresso = await avaliarProgresso(t, await sequenciaAgora(t));
      return missoes || progresso;
    })().finally(() => { ultimaSync = Date.now(); emCurso = null; });
    const mudou = await emCurso;
    if (mudou) app.tempoReal.avisar(["jogo"]);
    return mudou;
  };

  const preferencias = async (usuarioId: string) =>
    (await prisma.preferenciasUsuario.findUnique({ where: { usuarioId } })) ?? { usuarioId, modoJogo: true, som: false, notificacoes: {}, tutorialVisto: false };

  app.get("/jogo/estado", { preHandler: autenticar }, async (req) => {
    await sync();
    const hoje = dataSP(agora());
    const inicioHoje = new Date(`${hoje}T00:00:00-03:00`);
    const [total, deHoje, dias, prefs] = await Promise.all([
      prisma.pontosArena.aggregate({ _sum: { pontos: true } }),
      prisma.pontosArena.aggregate({ _sum: { pontos: true }, where: { criadoEm: { gte: inicioHoje } } }),
      prisma.diaArena.findMany({ where: { filaZerada: true }, orderBy: { dia: "desc" }, take: 400, select: { dia: true } }),
      preferencias(req.user.id),
    ]);
    const pontos = total._sum.pontos ?? 0;
    return { pontos, pontosHoje: deHoje._sum.pontos ?? 0, ...nivelDe(pontos), sequencia: sequencia(dias.map((d) => d.dia), hoje), preferencias: prefs };
  });

  app.get("/jogo/missoes", { preHandler: autenticar }, async (req) => {
    await sync();
    const { de } = z.object({ de: z.enum(["minhas", "todas"]).default("minhas") }).parse(req.query);
    const para = de === "todas" ? undefined : { in: ["todos", req.user.papel] };
    const inicioHoje = new Date(`${dataSP(agora())}T00:00:00-03:00`);
    const [abertas, feitasHoje] = await Promise.all([
      prisma.missao.findMany({ where: { situacao: "aberta", ...(para ? { para } : {}) }, orderBy: [{ pontos: "desc" }, { criadoEm: "asc" }] }),
      prisma.missao.findMany({ where: { situacao: "concluida", concluidaEm: { gte: inicioHoje }, ...(para ? { para } : {}) }, orderBy: { concluidaEm: "desc" }, take: 30 }),
    ]);
    return { abertas, feitasHoje };
  });

  // Só missões de manutenção se concluem no próprio botão; as outras, fazendo a ação de verdade.
  app.post("/jogo/missoes/:id/feito", { preHandler: autenticar }, async (req, reply) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    const m = await prisma.missao.findUniqueOrThrow({ where: { id } });
    if (m.origem !== "manutencao") return reply.code(409).send({ erro: "Esta missão se conclui fazendo a ação dela." });
    if (m.situacao !== "aberta") return reply.code(409).send({ erro: "Esta missão já foi fechada." });
    await fechar(m, "concluida", req.user.nome, agora());
    await registrar(req, `concluiu a missão: ${m.titulo}`);
    app.tempoReal.avisar(["jogo", "agentes"]);
    return prisma.missao.findUniqueOrThrow({ where: { id } });
  });

  app.get("/jogo/preferencias", { preHandler: autenticar }, async (req) => preferencias(req.user.id));

  // ---------- Progresso (etapa 4): só contagens e porcentagens ----------
  app.get("/jogo/saude", { preHandler: autenticar }, async () => saudeAgora(agora()));

  app.get("/jogo/conquistas", { preHandler: autenticar }, async () => {
    await sync();
    const mes = mesSP(agora());
    const ganhas = await prisma.conquista.findMany({ orderBy: { conquistadaEm: "desc" } });
    const chaves = new Set(ganhas.map((g) => g.chave));
    const aGanhar = CATALOGO.filter((c) => !chaves.has(chaveDe(c, mes))).map((c) => ({ chave: chaveDe(c, mes), titulo: c.titulo, criterio: c.criterio, icone: c.icone, porMes: !!c.porMes }));
    return { ganhas, aGanhar };
  });

  app.get("/jogo/temporada", { preHandler: autenticar }, async (req) => {
    await sync();
    const atual = mesSP(agora());
    const { mes } = z.object({ mes: z.string().regex(/^\d{4}-\d{2}$/).default(atual) }).parse(req.query);
    const guardada = await prisma.temporada.findUnique({ where: { mes } });
    const meses = (await prisma.temporada.findMany({ select: { mes: true }, orderBy: { mes: "desc" }, take: 24 })).map((t) => t.mes);
    return { mes, parcial: !guardada && mes === atual, cartas: guardada ? guardada.cartas : await cartasDoMes(mes), meses: [atual, ...meses.filter((m) => m !== atual)] };
  });

  app.put("/jogo/preferencias", { preHandler: autenticar }, async (req) => {
    const d = z.object({
      modoJogo: z.boolean().optional(), som: z.boolean().optional(), tutorialVisto: z.boolean().optional(),
      notificacoes: z.record(z.boolean()).optional(),
    }).parse(req.body);
    return prisma.preferenciasUsuario.upsert({ where: { usuarioId: req.user.id }, update: d, create: { usuarioId: req.user.id, ...d } });
  });
}

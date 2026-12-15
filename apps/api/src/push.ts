import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import * as webpush from "web-push";
import { prisma } from "@arena/db";

/**
 * Notificações no celular (Web Push, gratuito). O texto passa pelos servidores de push do
 * Google, da Apple ou da Mozilla, por isso leva SÓ contagens e nomes de serviço: nunca
 * nome de aluno, valor ou mensagem (Lei, regra 9). Tocar na notificação abre a tela certa.
 */

type Guarda = (req: FastifyRequest, reply: FastifyReply) => Promise<unknown>;
export type TipoAviso = "fila" | "conquistas" | "servicos";
export type Mensagem = { titulo: string; corpo: string; link: string; tipo: TipoAviso };
export type Inscricao = { endpoint: string; p256dh: string; auth: string };
/** Envia uma notificação; devolve o status HTTP do serviço de push. Trocável nos testes. */
export type Envio = (i: Inscricao, corpo: string) => Promise<number>;

export const chavePublica = () => process.env.VAPID_PUBLICA || null;

const envioReal: Envio = async (i, corpo) => {
  const pub = process.env.VAPID_PUBLICA, priv = process.env.VAPID_PRIVADA;
  if (!pub || !priv) return 0;
  try {
    const r = await webpush.sendNotification({ endpoint: i.endpoint, keys: { p256dh: i.p256dh, auth: i.auth } }, corpo, {
      TTL: 6 * 3600,
      vapidDetails: { subject: process.env.VAPID_CONTATO || (process.env.EMAIL_FABIANO ? `mailto:${process.env.EMAIL_FABIANO}` : "mailto:central@localhost"), publicKey: pub, privateKey: priv },
    });
    return r.statusCode;
  } catch (e) {
    return (e as { statusCode?: number }).statusCode ?? 500;
  }
};

/** Manda para quem quer esse tipo de aviso (e só para o papel indicado, se houver). Apaga inscrições vencidas. */
export async function avisarPush(m: Mensagem, papeis: ("dono" | "recepcao")[] | null, enviar: Envio = envioReal) {
  const usuarios = await prisma.usuario.findMany({ where: { ativo: true, ...(papeis ? { papel: { in: papeis } } : {}) }, select: { id: true } });
  const prefs = await prisma.preferenciasUsuario.findMany({ where: { usuarioId: { in: usuarios.map((u) => u.id) } } });
  const quer = new Set(usuarios.map((u) => u.id).filter((id) => {
    const n = prefs.find((p) => p.usuarioId === id)?.notificacoes as Record<string, boolean> | undefined;
    return n?.[m.tipo] !== false;
  }));
  const inscricoes = await prisma.inscricaoPush.findMany({ where: { usuarioId: { in: [...quer] } } });
  const corpo = JSON.stringify({ titulo: m.titulo, corpo: m.corpo, link: m.link, tag: m.tipo });
  let enviados = 0;
  for (const i of inscricoes) {
    const status = await enviar(i, corpo);
    if (status === 404 || status === 410) await prisma.inscricaoPush.delete({ where: { id: i.id } }).catch(() => undefined);
    else if (status >= 200 && status < 300) enviados++;
  }
  return enviados;
}

type Marcador = { aprovacoes: string; conquistas: string; servicos: string };

/** Confere o que é novo desde a última vez e avisa. Na primeira vez só marca (sem enxurrada de avisos antigos). */
export async function conferirAvisosPush(agora: Date, enviar: Envio = envioReal) {
  const cfg = await prisma.configuracao.findUnique({ where: { chave: "push:marcador" } });
  const salvar = (v: Marcador) => prisma.configuracao.upsert({ where: { chave: "push:marcador" }, update: { valor: v }, create: { chave: "push:marcador", valor: v } });
  if (!cfg) { const iso = agora.toISOString(); await salvar({ aprovacoes: iso, conquistas: iso, servicos: iso }); return 0; }
  const m = cfg.valor as Marcador;
  let enviados = 0;

  const novas = await prisma.aprovacao.count({ where: { situacao: "pendente", criadoEm: { gt: new Date(m.aprovacoes), lte: agora } } });
  if (novas) {
    const total = await prisma.aprovacao.count({ where: { situacao: "pendente" } });
    enviados += await avisarPush({ tipo: "fila", titulo: "Fila de aprovação", corpo: `${novas} ${novas === 1 ? "item novo" : "itens novos"} para aprovar (${total} no total).`, link: "/#missoes" }, null, enviar);
  }

  const conquistas = await prisma.conquista.findMany({ where: { conquistadaEm: { gt: new Date(m.conquistas), lte: agora } }, select: { titulo: true } });
  if (conquistas.length) {
    enviados += await avisarPush({ tipo: "conquistas", titulo: "Conquista da Arena!", corpo: conquistas.map((c) => c.titulo).join(", "), link: "/#progresso" }, null, enviar);
  }

  const parados = await prisma.aviso.findMany({ where: { agenteId: "sistema", resolvido: false, nivel: "alerta", atualizadoEm: { gt: new Date(m.servicos), lte: agora } }, select: { titulo: true } });
  if (parados.length) {
    enviados += await avisarPush({ tipo: "servicos", titulo: "Central Arena: atenção", corpo: parados.map((p) => p.titulo).join(", ") + ".", link: "/#agentes" }, ["dono"], enviar);
  }

  const iso = agora.toISOString();
  await salvar({ aprovacoes: iso, conquistas: iso, servicos: iso });
  return enviados;
}

export function iniciarAvisosPush(app: FastifyInstance, intervaloMs = 60_000) {
  if (!chavePublica()) return () => undefined; // sem chaves VAPID, o push fica desligado (o ntfy segue valendo)
  const t = setInterval(() => { conferirAvisosPush(new Date()).catch((e) => app.log.warn({ err: e }, "aviso por push falhou")); }, intervaloMs);
  t.unref?.();
  return () => clearInterval(t);
}

export function rotasPush(app: FastifyInstance, ctx: { autenticar: Guarda; chave?: () => string | null }) {
  const chave = ctx.chave ?? chavePublica;
  app.get("/push/chave", { preHandler: ctx.autenticar }, async () => ({ chave: chave() }));

  app.post("/push/inscricao", { preHandler: ctx.autenticar }, async (req, reply) => {
    if (!chave()) return reply.code(409).send({ erro: "As notificações ainda não foram ligadas no servidor." });
    const d = z.object({ endpoint: z.string().url().max(1000), keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(5).max(100) }) }).parse(req.body);
    await prisma.inscricaoPush.upsert({
      where: { endpoint: d.endpoint },
      update: { usuarioId: req.user.id, p256dh: d.keys.p256dh, auth: d.keys.auth },
      create: { usuarioId: req.user.id, endpoint: d.endpoint, p256dh: d.keys.p256dh, auth: d.keys.auth },
    });
    return reply.code(201).send({ ok: true });
  });

  app.delete("/push/inscricao", { preHandler: ctx.autenticar }, async (req, reply) => {
    const { endpoint } = z.object({ endpoint: z.string() }).parse(req.body ?? {});
    await prisma.inscricaoPush.deleteMany({ where: { endpoint, usuarioId: req.user.id } });
    return reply.code(204).send();
  });
}

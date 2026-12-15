import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { prisma } from "@arena/db";
import { dataLocal, diaArena, horaLocal } from "./hora";

/**
 * Canal #central-arena no Slack (uso interno: só o Fabiano e a Jaqueline).
 * A Central posta por um webhook de entrada (SLACK_WEBHOOK_URL no .env), que só escreve no canal escolhido
 * ao criar e não lê nada. As mensagens levam SÓ contagens e nomes de serviço: nunca nome de aluno, valor
 * ou telefone (Lei, regra 9). Nada sai antes de o Fabiano aprovar a primeira mensagem na tela Minha conta.
 */

type Guarda = (req: FastifyRequest, reply: FastifyReply) => Promise<unknown>;
type Registrar = (req: FastifyRequest, acao: string, motivo?: string, dados?: unknown) => Promise<unknown>;
/** Posta um texto no canal; devolve o status HTTP. Trocável nos testes. */
export type EnvioSlack = (texto: string) => Promise<number>;
export type ConfigSlack = { ligado: boolean; aprovadoEm: string | null; aprovadoPor: string | null };
type Marcador = { aprovacoes: string; conquistas: string; servicos: string; estoque: string; resumos: string[] };

const CHAVE = "slack:config", MARCADOR = "slack:marcador";
export const HORAS_RESUMO = [7, 21];

/** Só aceita o endereço oficial de webhooks do Slack: a Central nunca posta em outro lugar. */
export const webhookValido = (u: string | undefined) => !!u && /^https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9/_-]+$/.test(u);

const envioReal: EnvioSlack = async (texto) => {
  const url = process.env.SLACK_WEBHOOK_URL;
  if (!webhookValido(url)) return 0;
  try {
    const r = await fetch(url!, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: texto }) });
    return r.status;
  } catch {
    return 0;
  }
};

export async function lerConfigSlack(): Promise<ConfigSlack> {
  const c = await prisma.configuracao.findUnique({ where: { chave: CHAVE } });
  return { ligado: false, aprovadoEm: null, aprovadoPor: null, ...((c?.valor as Partial<ConfigSlack>) ?? {}) };
}
const salvarConfig = (v: ConfigSlack) => prisma.configuracao.upsert({ where: { chave: CHAVE }, update: { valor: v }, create: { chave: CHAVE, valor: v } });

const n = (q: number, um: string, varios: string) => `${q} ${q === 1 ? um : varios}`;

/** A primeira mensagem, que o Fabiano lê e aprova antes de qualquer envio. */
export const PRIMEIRA_MENSAGEM = [
  ":wave: Olá! Aqui é a *Central Arena*.",
  "Neste canal chegam só avisos internos para o Fabiano e a Jaqueline: o resumo das 7h e das 21h, a fila de aprovação, serviço parado, Next Fit pedindo login, estoque baixo e conquistas da equipe.",
  "Por regra da Arena, aqui só aparecem números: nunca nomes de alunos, valores ou telefones. Os detalhes ficam na Central.",
].join("\n");

/** Resumo do dia só com contagens (aulas, entradas, fila, tarefas e avisos). */
export async function textoResumo(agora: Date): Promise<string> {
  const { inicio, fim } = diaArena(undefined, agora);
  const [aulas, entradas, fila, tarefas, avisos] = await Promise.all([
    prisma.aula.count({ where: { inicio: { gte: inicio, lt: fim } } }),
    prisma.acesso.count({ where: { dataHora: { gte: inicio, lt: fim }, liberado: true } }),
    prisma.aprovacao.count({ where: { situacao: "pendente" } }),
    prisma.tarefa.count({ where: { feita: false } }),
    prisma.aviso.count({ where: { resolvido: false } }),
  ]);
  const manha = horaLocal(agora) < 12;
  return [
    manha ? ":sunrise: *Bom dia, Arena!*" : ":night_with_stars: *Fechamento do dia, Arena!*",
    `• ${n(aulas, "aula", "aulas")} ${manha ? "hoje" : "no dia"} · ${n(entradas, "entrada", "entradas")} na catraca até agora`,
    `• ${n(fila, "item", "itens")} na fila de aprovação · ${n(tarefas, "tarefa aberta", "tarefas abertas")} · ${n(avisos, "aviso aberto", "avisos abertos")}`,
    "Detalhes na Central: http://localhost:8080",
  ].join("\n");
}

/** Confere o que é novo e posta no canal. Sem aprovação, sem webhook ou desligado: não faz nada. */
export async function conferirAvisosSlack(agora: Date, enviar: EnvioSlack = envioReal): Promise<number> {
  const cfg = await lerConfigSlack();
  if (!cfg.ligado || !cfg.aprovadoEm) return 0;
  const salvo = await prisma.configuracao.findUnique({ where: { chave: MARCADOR } });
  const iso = agora.toISOString();
  const salvar = (v: Marcador) => prisma.configuracao.upsert({ where: { chave: MARCADOR }, update: { valor: v }, create: { chave: MARCADOR, valor: v } });
  if (!salvo) { await salvar({ aprovacoes: iso, conquistas: iso, servicos: iso, estoque: iso, resumos: [] }); return 0; }
  const m = salvo.valor as Marcador;
  const mensagens: string[] = [];

  const novas = await prisma.aprovacao.count({ where: { situacao: "pendente", criadoEm: { gt: new Date(m.aprovacoes), lte: agora } } });
  if (novas) {
    const total = await prisma.aprovacao.count({ where: { situacao: "pendente" } });
    mensagens.push(`:inbox_tray: *Fila de aprovação:* ${n(novas, "item novo", "itens novos")} (${total} no total). Aprove na Central.`);
  }
  const parados = await prisma.aviso.findMany({ where: { agenteId: "sistema", resolvido: false, nivel: "alerta", atualizadoEm: { gt: new Date(m.servicos), lte: agora } }, select: { titulo: true } });
  if (parados.length) mensagens.push(`:rotating_light: *Atenção:* ${parados.map((p) => p.titulo).join(", ")}. Veja a tela Agentes ou rode status.cmd no PC.`);
  const login = await prisma.leitura.count({ where: { ok: false, erro: { contains: "login" }, inicio: { gt: new Date(m.servicos), lte: agora } } });
  if (login) mensagens.push(":key: *Next Fit pediu login.* No PC, rode deploy\\pc\\entrar-nextfit.cmd, entre e feche a janela.");
  const estoque = await prisma.aviso.count({ where: { agenteId: "operacoes", resolvido: false, referencia: { startsWith: "estoque:" }, atualizadoEm: { gt: new Date(m.estoque), lte: agora } } });
  if (estoque) mensagens.push(`:package: *Estoque baixo:* ${n(estoque, "item", "itens")} precisando de reposição. Lista na Central (Estoque).`);
  const conquistas = await prisma.conquista.findMany({ where: { conquistadaEm: { gt: new Date(m.conquistas), lte: agora } }, select: { titulo: true } });
  if (conquistas.length) mensagens.push(`:trophy: *Conquista da equipe:* ${conquistas.map((c) => c.titulo).join(", ")}!`);

  // Resumo das 7h e das 21h: uma vez por dia em cada horário (se o PC estava desligado na hora, não manda atrasado).
  const resumos = m.resumos.filter((r) => r.startsWith(dataLocal(agora)));
  const h = horaLocal(agora);
  for (const hr of HORAS_RESUMO) {
    const id = `${dataLocal(agora)}:${hr}`;
    if (h === hr && !resumos.includes(id)) { mensagens.push(await textoResumo(agora)); resumos.push(id); }
  }

  let enviados = 0;
  for (const t of mensagens) {
    const s = await enviar(t);
    if (s >= 200 && s < 300) enviados++;
  }
  await salvar({ aprovacoes: iso, conquistas: iso, servicos: iso, estoque: iso, resumos });
  return enviados;
}

export function iniciarAvisosSlack(app: FastifyInstance, intervaloMs = 60_000) {
  const t = setInterval(() => { conferirAvisosSlack(new Date()).catch((e) => app.log.warn({ err: e }, "aviso no Slack falhou")); }, intervaloMs);
  t.unref?.();
  return () => clearInterval(t);
}

export function rotasSlack(app: FastifyInstance, ctx: { autenticar: Guarda; soDono: Guarda; registrar: Registrar; agora: () => Date; enviar?: EnvioSlack }) {
  const enviar = ctx.enviar ?? envioReal;
  const guarda = { preHandler: [ctx.autenticar, ctx.soDono] };

  app.get("/slack", guarda, async () => {
    const cfg = await lerConfigSlack();
    return { configurado: webhookValido(process.env.SLACK_WEBHOOK_URL), ...cfg, rascunho: PRIMEIRA_MENSAGEM, exemploResumo: await textoResumo(ctx.agora()) };
  });

  // O Fabiano leu o rascunho e aprovou: sai a primeira mensagem e o canal fica ligado.
  app.post("/slack/aprovar", guarda, async (req, reply) => {
    if (!webhookValido(process.env.SLACK_WEBHOOK_URL)) return reply.code(409).send({ erro: "Falta o endereço do Slack (SLACK_WEBHOOK_URL) no .env. Veja o GUIA, seção Ferramentas." });
    const status = await enviar(PRIMEIRA_MENSAGEM);
    if (status < 200 || status >= 300) return reply.code(502).send({ erro: `O Slack não aceitou a mensagem (código ${status}). Confira o endereço no .env.` });
    const cfg: ConfigSlack = { ligado: true, aprovadoEm: ctx.agora().toISOString(), aprovadoPor: req.user.nome };
    await salvarConfig(cfg);
    await registrar(req, "aprovou e enviou a primeira mensagem no Slack");
    return cfg;
  });

  app.patch("/slack", guarda, async (req, reply) => {
    const { ligado } = z.object({ ligado: z.boolean() }).parse(req.body);
    const cfg = await lerConfigSlack();
    if (ligado && !cfg.aprovadoEm) return reply.code(409).send({ erro: "Primeiro aprove a mensagem de boas-vindas." });
    await salvarConfig({ ...cfg, ligado });
    await registrar(req, ligado ? "ligou os avisos no Slack" : "desligou os avisos no Slack");
    return { ...cfg, ligado };
  });

  async function registrar(req: FastifyRequest, acao: string) { await ctx.registrar(req, acao); }
}

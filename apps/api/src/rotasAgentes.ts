import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { prisma } from "@arena/db";
import { falhaCurta } from "./falhas";

/**
 * Fase 4: fila de aprovações, avisos dos agentes, recados e tarefas.
 * Nada aqui envia mensagem para cliente: aprovar um lembrete deixa o texto pronto para a recepção mandar
 * pelo WhatsApp dela (o envio automático só chega com a integração do WhatsApp, e só se o Fabiano liberar).
 */

type Guarda = (req: FastifyRequest, reply: FastifyReply) => Promise<unknown>;
type Registrar = (req: FastifyRequest, acao: string, motivo?: string, dados?: unknown) => Promise<unknown>;

const Papel = z.enum(["dono", "recepcao"]);
const Para = z.enum(["todos", "dono", "recepcao"]);

export function rotasAgentes(app: FastifyInstance, ctx: { autenticar: Guarda; soDono: Guarda; registrar: Registrar; agora: () => Date }) {
  const { autenticar, registrar, agora } = ctx;
  const avisar = () => app.tempoReal.avisar(["agentes"]);

  // ---------- Aprovações ----------
  app.get("/aprovacoes", { preHandler: autenticar }, async (req) => {
    const { situacao } = z.object({ situacao: z.enum(["pendente", "aprovada", "recusada", "enviada", "vencida", "todas"]).default("pendente") }).parse(req.query);
    return prisma.aprovacao.findMany({
      where: situacao === "todas" ? {} : { situacao },
      orderBy: { criadoEm: situacao === "pendente" ? "asc" : "desc" },
      take: 200,
    });
  });

  app.patch("/aprovacoes/:id", { preHandler: autenticar }, async (req, reply) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    const corpo = z.object({
      acao: z.enum(["aprovar", "recusar", "enviada", "reabrir"]),
      texto: z.string().trim().min(5).max(2000).optional(),
      motivo: z.string().trim().max(300).optional(),
    }).parse(req.body);
    const atual = await prisma.aprovacao.findUniqueOrThrow({ where: { id } });
    const permitido: Record<typeof corpo.acao, string[]> = {
      aprovar: ["pendente"], recusar: ["pendente", "aprovada"], enviada: ["aprovada"], reabrir: ["recusada"],
    };
    if (!permitido[corpo.acao].includes(atual.situacao)) {
      return reply.code(409).send({ erro: `Este item está "${atual.situacao}" e não pode ser marcado assim.` });
    }
    const situacao = { aprovar: "aprovada", recusar: "recusada", enviada: "enviada", reabrir: "pendente" }[corpo.acao];
    const editou = corpo.texto !== undefined && corpo.texto !== atual.texto;
    const nova = await prisma.aprovacao.update({
      where: { id },
      data: { situacao, texto: corpo.texto ?? atual.texto, decididoPor: req.user.nome, decididoEm: agora() },
    });
    const verbo = { aprovar: editou ? "aprovou com edição" : "aprovou", recusar: "recusou", enviada: "marcou como enviado", reabrir: "reabriu" }[corpo.acao];
    await registrar(req, `${verbo}: ${atual.titulo}`, corpo.motivo, { aprovacaoId: id, agenteId: atual.agenteId, editou });
    avisar();
    return nova;
  });

  // ---------- Avisos dos agentes ----------
  app.get("/avisos", { preHandler: autenticar }, async (req) => {
    const { todos } = z.object({ todos: z.enum(["true", "false"]).default("false").transform((v) => v === "true") }).parse(req.query);
    return prisma.aviso.findMany({ where: todos ? {} : { resolvido: false }, orderBy: { criadoEm: "desc" }, take: 100 });
  });

  app.patch("/avisos/:id", { preHandler: autenticar }, async (req) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    const { resolvido } = z.object({ resolvido: z.boolean() }).parse(req.body);
    const a = await prisma.aviso.update({ where: { id }, data: { resolvido, resolvidoEm: resolvido ? agora() : null } });
    await registrar(req, `${resolvido ? "resolveu" : "reabriu"} o aviso: ${a.titulo}`);
    avisar();
    return a;
  });

  // ---------- Recados (Fabiano, Jaqueline e o Gerente) ----------
  app.get("/recados", { preHandler: autenticar }, async (req) => {
    const { limite } = z.object({ limite: z.coerce.number().int().min(1).max(200).default(80) }).parse(req.query);
    const lista = await prisma.recado.findMany({ orderBy: { criadoEm: "desc" }, take: limite });
    return lista.reverse();
  });

  app.post("/recados", { preHandler: autenticar }, async (req, reply) => {
    const { texto, para } = z.object({ texto: z.string().trim().min(1).max(2000), para: Para.default("todos") }).parse(req.body);
    const r = await prisma.recado.create({ data: { autor: req.user.id, autorNome: req.user.nome, para, texto } });
    await registrar(req, "deixou um recado", undefined, { recadoId: r.id, para });
    avisar();
    return reply.code(201).send(r);
  });

  // ---------- Tarefas ----------
  const pessoas = async () => {
    const us = await prisma.usuario.findMany({ select: { nome: true, papel: true } });
    return Object.fromEntries(us.map((u) => [u.papel, u.nome])) as Partial<Record<"dono" | "recepcao", string>>;
  };

  app.get("/tarefas", { preHandler: autenticar }, async (req) => {
    const { feitas } = z.object({ feitas: z.enum(["true", "false"]).default("false").transform((v) => v === "true") }).parse(req.query);
    const [lista, nomes] = await Promise.all([
      prisma.tarefa.findMany({
        where: feitas ? {} : { feita: false },
        orderBy: [{ feita: "asc" }, { prazo: { sort: "asc", nulls: "last" } }, { criadoEm: "asc" }],
        take: 200,
      }),
      pessoas(),
    ]);
    return lista.map((t) => ({ ...t, responsavelNome: nomes[t.responsavel as "dono" | "recepcao"] ?? t.responsavel }));
  });

  app.post("/tarefas", { preHandler: autenticar }, async (req, reply) => {
    const d = z.object({
      titulo: z.string().trim().min(2).max(200),
      responsavel: Papel,
      prazo: z.string().datetime({ offset: true }).optional().nullable(),
    }).parse(req.body);
    const t = await prisma.tarefa.create({ data: { titulo: d.titulo, responsavel: d.responsavel, prazo: d.prazo ? new Date(d.prazo) : null, criadaPor: req.user.id } });
    await registrar(req, `criou a tarefa: ${t.titulo}`);
    avisar();
    return reply.code(201).send(t);
  });

  app.patch("/tarefas/:id", { preHandler: autenticar }, async (req) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    const { feita } = z.object({ feita: z.boolean() }).parse(req.body);
    const t = await prisma.tarefa.update({ where: { id }, data: { feita, feitaEm: feita ? agora() : null } });
    await registrar(req, `${feita ? "concluiu" : "reabriu"} a tarefa: ${t.titulo}`);
    avisar();
    return t;
  });

  app.delete("/tarefas/:id", { preHandler: autenticar }, async (req, reply) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    const t = await prisma.tarefa.delete({ where: { id } });
    await registrar(req, `apagou a tarefa: ${t.titulo}`);
    avisar();
    return reply.code(204).send();
  });

  // ---------- Resumo dos agentes (tela Agentes) ----------
  /**
   * Agente Next Fit: estado, última leitura de cada fonte e leituras certas de hoje. Só contagens, nunca nomes.
   * O batimento ("batimento:robo") diz se ele está ligado; as leituras vêm da tabela Leitura.
   */
  async function atividadeNextFit() {
    const agora = ctx.agora();
    const local = new Date(agora.getTime() - 3 * 3600_000);
    const meiaNoite = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) + 3 * 3600_000);
    const fontes = ["aulas", "acessos", "mensalidades", "estoque", "clientes", "turmas", "indicadores", "operacional", "vendas", "caixa", "caixas"] as const;
    const [ultimas, certasHoje, batimento] = await Promise.all([
      Promise.all(fontes.map((f) => prisma.leitura.findFirst({ where: { fonte: f, fim: { not: null } }, orderBy: { inicio: "desc" } }))),
      prisma.leitura.count({ where: { ok: true, inicio: { gte: meiaNoite } } }),
      prisma.execucao.findUnique({ where: { chave: "batimento:robo" } }),
    ]);
    const lidas = ultimas.flatMap((l, i) => (l ? [{ fonte: fontes[i], ultimaEm: l.fim ?? l.inicio, ok: l.ok, itens: l.itens, erro: l.erro }] : []));
    const ligado = !!batimento && agora.getTime() - batimento.ultimaEm.getTime() < 3 * 60_000;
    const esperandoLogin = lidas.some((l) => !l.ok && /login/i.test(l.erro ?? ""));
    const comErro = lidas.some((l) => !l.ok);
    const recente = lidas.some((l) => l.ok && agora.getTime() - l.ultimaEm.getTime() < 60_000);
    const estado = !ligado ? "parado" : esperandoLogin ? "esperando_login" : comErro ? "erro" : recente ? "lendo" : "de_olho";
    return {
      // A tela Agentes usa as execuções para o estado geral; o batimento conta como a última rodada.
      execucoes: [
        ...lidas.map((l) => ({ chave: `nextfit:${l.fonte}`, ultimaEm: ligado && l.ok ? batimento!.ultimaEm : l.ultimaEm, ok: l.ok, erro: l.ok ? null : falhaCurta(l.erro) })),
      ],
      nextfit: { estado, certasHoje, fontes: lidas.map(({ fonte, ultimaEm, ok, itens }) => ({ fonte, ultimaEm, ok, itens })) },
    };
  }

  app.get("/agentes/atividade", { preHandler: autenticar }, async () => {
    const [ultimas, pendentes, avisos, execucoes] = await Promise.all([
      prisma.diario.findMany({ where: { NOT: { ator: "usuario" } }, orderBy: { criadoEm: "desc" }, take: 60 }),
      prisma.aprovacao.groupBy({ by: ["agenteId"], where: { situacao: "pendente" }, _count: true }),
      prisma.aviso.groupBy({ by: ["agenteId"], where: { resolvido: false }, _count: true }),
      prisma.execucao.findMany({ where: { NOT: { chave: { startsWith: "batimento:" } } } }),
    ]);
    const porAgente: Record<string, { ultimaAcao: { acao: string; motivo: string | null; criadoEm: Date } | null; pendentes: number; avisos: number; execucoes: typeof execucoes }> = {};
    const de = (id: string) => (porAgente[id] ??= { ultimaAcao: null, pendentes: 0, avisos: 0, execucoes: [] });
    for (const d of ultimas) if (!de(d.ator).ultimaAcao) de(d.ator).ultimaAcao = { acao: d.acao, motivo: d.motivo, criadoEm: d.criadoEm };
    for (const p of pendentes) de(p.agenteId).pendentes = p._count;
    for (const a of avisos) de(a.agenteId).avisos = a._count;
    for (const e of execucoes) de(e.chave.split(":")[0]).execucoes.push(e);
    porAgente.nextfit = { ...de("nextfit"), ...(await atividadeNextFit()) };
    return porAgente;
  });
}

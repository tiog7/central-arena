import { rotasPush } from "./push";
import { rotasSlack, type EnvioSlack } from "./slack";
import { rotaPainel } from "./painel";
import { rotasCaixa } from "./caixa";

import { falhaCurta } from "./falhas";
export { falhaCurta };
import Fastify, { FastifyReply, FastifyRequest } from "fastify";
import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import rateLimit from "@fastify/rate-limit";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { mensalidadesQueContam, prisma, Prisma } from "@arena/db";
import { AGENTES, LEI_INICIAL, Regra, validarLei } from "@arena/lei";
import { diaArena, horaLocal } from "./hora";
import { ehJiuJitsu, montarPainelAcessos, montarPiscina, montarSemanasRecebidas } from "./aoVivo";
import { criarTempoReal, TempoReal } from "./tempoReal";
import { rotasAgentes } from "./rotasAgentes";
import { rotasConteudo } from "./rotasConteudo";
import { rotaSaudeServicos } from "./vigiaServicos";
import { rotasJogo } from "./jogo";

type Sessao = { id: string; nome: string; papel: "dono" | "recepcao" };

declare module "fastify" {
  interface FastifyInstance { tempoReal: TempoReal }
}

declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: Sessao;
    user: Sessao;
  }
}

const COOKIE = "arena_sessao";

export async function buildApp(opts: { jwtSecret: string; origemWeb?: string; logger?: boolean; loginsPorMinuto?: number; vigiaMs?: number; agora?: () => Date; pastaVideos?: string; syncJogoMs?: number; chavePush?: () => string | null; enviarSlack?: EnvioSlack }) {
  const app = Fastify({ logger: opts.logger ?? false });
  const agora = opts.agora ?? (() => new Date());

  const tempoReal = criarTempoReal({
    intervaloMs: opts.vigiaMs,
    ultimasLeituras: async () => {
      const [linhas, diario, pontos] = await Promise.all([
        prisma.leitura.groupBy({ by: ["fonte"], where: { ok: true }, _max: { fim: true } }),
        // Os agentes rodam em outro processo e registram tudo no diário: a última entrada marca a versão.
        prisma.diario.aggregate({ _max: { criadoEm: true } }),
        prisma.pontosArena.aggregate({ _max: { criadoEm: true } }),
      ]);
      const por = Object.fromEntries(linhas.map((l) => [l.fonte, l._max.fim])) as Record<string, Date | null | undefined>;
      // a situação dos alunos muda as mensalidades que contam: avisa as telas de mensalidades também
      const maior = (a?: Date | null, b?: Date | null) => (!a ? b ?? null : !b ? a : a > b ? a : b);
      return { ...por, mensalidades: maior(por.mensalidades, por.clientes), caixa: maior(por.caixa, por.caixas), agentes: diario._max.criadoEm, jogo: pontos._max.criadoEm };
    },
    onErro: (e) => app.log.warn({ err: e }, "vigia do tempo real falhou; tenta de novo"),
  });
  // Ao desligar, fecha os canais abertos primeiro; senão o servidor ficaria esperando por eles para sempre.
  // Os apps percebem e reconectam sozinhos no servidor novo.
  app.addHook("preClose", async () => tempoReal.parar());
  app.decorate("tempoReal", tempoReal);

  await app.register(cors, { origin: opts.origemWeb ?? true, credentials: true });
  await app.register(cookie);
  await app.register(jwt, { secret: opts.jwtSecret, cookie: { cookieName: COOKIE, signed: false } });
  await app.register(rateLimit, { global: false });

  // Erros de validação viram 400 com mensagem em português, nunca 500.
  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof z.ZodError) {
      return reply.code(400).send({ erro: "Dados inválidos", detalhes: err.issues.map((i) => `${i.path.join(".")}: ${i.message}`) });
    }
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025") {
      return reply.code(404).send({ erro: "Não encontrado" });
    }
    if ((err as { statusCode?: number }).statusCode && (err as { statusCode: number }).statusCode < 500) {
      return reply.code((err as { statusCode: number }).statusCode).send({ erro: (err as Error).message });
    }
    app.log.error(err);
    return reply.code(500).send({ erro: "Erro interno. Já foi registrado." });
  });

  const autenticar = async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      await req.jwtVerify();
    } catch {
      return reply.code(401).send({ erro: "Faça login para continuar." });
    }
  };
  const soDono = async (req: FastifyRequest, reply: FastifyReply) => {
    if (req.user?.papel !== "dono") return reply.code(403).send({ erro: "Só o Fabiano pode fazer isso." });
  };

  const registrar = (req: FastifyRequest, acao: string, motivo?: string, dados?: unknown) =>
    prisma.diario.create({
      data: { ator: "usuario", usuarioId: req.user.id, acao, motivo, dados: (dados ?? undefined) as Prisma.InputJsonValue | undefined },
    });

  // ---------- Saúde ----------
  app.get("/saude", async () => {
    await prisma.$queryRaw`SELECT 1`;
    return { ok: true, hora: new Date().toISOString() };
  });
  rotaSaudeServicos(app, new Date(), agora);

  // ---------- Autenticação ----------
  app.post("/auth/login", { config: { rateLimit: { max: opts.loginsPorMinuto ?? 10, timeWindow: "1 minute" } } }, async (req, reply) => {
    const { email, senha } = z.object({ email: z.string().email(), senha: z.string().min(1) }).parse(req.body);
    const u = await prisma.usuario.findUnique({ where: { email: email.toLowerCase() } });
    if (!u || !u.ativo || !(await bcrypt.compare(senha, u.senhaHash))) {
      return reply.code(401).send({ erro: "E-mail ou senha incorretos." });
    }
    const sessao: Sessao = { id: u.id, nome: u.nome, papel: u.papel };
    const token = app.jwt.sign(sessao, { expiresIn: "7d" });
    reply.setCookie(COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return { usuario: sessao };
  });

  app.post("/auth/logout", async (_req, reply) => {
    reply.clearCookie(COOKIE, { path: "/" });
    return { ok: true };
  });

  app.get("/auth/eu", { preHandler: autenticar }, async (req) => ({ usuario: req.user }));

  app.post("/auth/trocar-senha", { preHandler: autenticar }, async (req, reply) => {
    const { atual, nova } = z.object({ atual: z.string().min(1), nova: z.string().min(8, "mínimo de 8 caracteres") }).parse(req.body);
    const u = await prisma.usuario.findUniqueOrThrow({ where: { id: req.user.id } });
    if (!(await bcrypt.compare(atual, u.senhaHash))) return reply.code(400).send({ erro: "Senha atual incorreta." });
    await prisma.usuario.update({ where: { id: u.id }, data: { senhaHash: await bcrypt.hash(nova, 12) } });
    await registrar(req, "trocou a senha");
    return { ok: true };
  });

  // ---------- Lei da Arena ----------
  const leiVigente = async () => {
    const v = await prisma.leiVersao.findFirst({ orderBy: { versao: "desc" }, include: { autor: { select: { nome: true } } } });
    return v
      ? { versao: v.versao, regras: v.regras as unknown as Regra[], motivo: v.motivo, autor: v.autor.nome, criadaEm: v.criadaEm }
      : { versao: 0, regras: LEI_INICIAL, motivo: "Padrão", autor: "Sistema", criadaEm: null };
  };

  app.get("/lei", { preHandler: autenticar }, leiVigente);

  app.get("/lei/historico", { preHandler: autenticar }, async () =>
    prisma.leiVersao.findMany({ orderBy: { versao: "desc" }, select: { versao: true, motivo: true, criadaEm: true, autor: { select: { nome: true } } } }),
  );

  const RegraZ = z.object({ numero: z.number().int(), titulo: z.string(), texto: z.string() });
  app.post("/lei", { preHandler: [autenticar, soDono] }, async (req, reply) => {
    const { regras, motivo } = z.object({ regras: z.array(RegraZ), motivo: z.string().min(3, "explique o motivo da mudança") }).parse(req.body);
    const erros = validarLei(regras);
    if (erros.length) return reply.code(400).send({ erro: "Lei inválida", detalhes: erros });
    const atual = await leiVigente();
    const nova = await prisma.leiVersao.create({
      data: { versao: atual.versao + 1, regras: regras as unknown as Prisma.InputJsonValue, motivo, autorId: req.user.id },
    });
    await registrar(req, `publicou a Lei v${nova.versao}`, motivo);
    return reply.code(201).send({ versao: nova.versao });
  });

  // ---------- Agentes e permissões ----------
  app.get("/agentes", { preHandler: autenticar }, async () => {
    const perms = await prisma.permissaoAgente.findMany();
    return AGENTES.map((a) => {
      const p = perms.find((x) => x.agenteId === a.id);
      // O Agente Next Fit só lê: não tem o que aprovar e não pode ser liberado nem pausado pela tela.
      if (a.id === "nextfit") return { ...a, exigeAprovacao: true, ativo: true, soLeitura: true };
      return { ...a, exigeAprovacao: p?.exigeAprovacao ?? true, ativo: p?.ativo ?? true };
    });
  });

  app.patch("/agentes/:id", { preHandler: [autenticar, soDono] }, async (req, reply) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    if (!AGENTES.some((a) => a.id === id)) return reply.code(404).send({ erro: "Agente não encontrado" });
    if (id === "nextfit") return reply.code(400).send({ erro: "O Agente Next Fit só lê o Next Fit: não pode ser liberado para agir sozinho nem pausado por aqui." });
    const dados = z.object({ exigeAprovacao: z.boolean().optional(), ativo: z.boolean().optional() }).parse(req.body);
    const p = await prisma.permissaoAgente.upsert({ where: { agenteId: id }, update: dados, create: { agenteId: id, ...dados } });
    await registrar(req, `alterou permissões do agente ${id}`, undefined, dados);
    return p;
  });

  // ---------- Fila de aprovações, avisos, recados e tarefas (fase 4) ----------
  rotasAgentes(app, { autenticar, soDono, registrar, agora });
  rotasJogo(app, { autenticar, registrar, agora, intervaloSyncMs: opts.syncJogoMs });
  rotasPush(app, { autenticar, chave: opts.chavePush });
  rotasSlack(app, { autenticar, soDono, registrar, agora, enviar: opts.enviarSlack });
  rotaPainel(app, { autenticar, agora });
  rotasCaixa(app, { autenticar, soDono, registrar, agora });
  await rotasConteudo(app, { autenticar, soDono, registrar, agora, pasta: opts.pastaVideos });

  // ---------- Base da Arena (CRUD genérico) ----------
  const crud = <T extends z.ZodRawShape>(rota: string, nome: string, delegate: any, shape: T, ordem: object) => {
    const Criar = z.object(shape);
    const Editar = Criar.partial();
    app.get(`/base/${rota}`, { preHandler: autenticar }, async () => delegate.findMany({ orderBy: ordem }));
    app.post(`/base/${rota}`, { preHandler: autenticar }, async (req, reply) => {
      const item = await delegate.create({ data: Criar.parse(req.body) });
      await registrar(req, `criou ${nome}`, undefined, item);
      return reply.code(201).send(item);
    });
    app.patch(`/base/${rota}/:id`, { preHandler: autenticar }, async (req) => {
      const { id } = z.object({ id: z.string() }).parse(req.params);
      const item = await delegate.update({ where: { id }, data: Editar.parse(req.body) });
      await registrar(req, `editou ${nome}`, undefined, item);
      return item;
    });
    app.delete(`/base/${rota}/:id`, { preHandler: autenticar }, async (req) => {
      const { id } = z.object({ id: z.string() }).parse(req.params);
      const item = await delegate.delete({ where: { id } });
      await registrar(req, `removeu ${nome}`, undefined, item);
      return { ok: true };
    });
  };

  const texto = z.string().trim().min(1);
  crud("turmas", "turma", prisma.turma, {
    nome: texto,
    modalidade: texto,
    diasSemana: z.string().regex(/^(seg|ter|qua|qui|sex|sab|dom)(,(seg|ter|qua|qui|sex|sab|dom))*$/, "use dias como seg,qua,sex"),
    horario: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "use HH:MM"),
    duracaoMin: z.number().int().min(10).max(240).optional(),
    professor: z.string().trim().optional().nullable(),
    vagas: z.number().int().min(0).optional().nullable(),
    ativa: z.boolean().optional(),
  }, [{ horario: "asc" }]);

  crud("precos", "preço", prisma.preco, {
    plano: texto,
    modalidade: texto,
    valorCentavos: z.number().int().min(0),
    periodicidade: texto,
    observacao: z.string().trim().optional().nullable(),
    ativo: z.boolean().optional(),
  }, [{ modalidade: "asc" }, { valorCentavos: "asc" }]);

  crud("itens", "item da base", prisma.itemBase, {
    categoria: z.enum(["regra_piscina", "faq", "tom_de_voz", "outro"]),
    titulo: texto,
    conteudo: texto,
  }, [{ categoria: "asc" }, { titulo: "asc" }]);

  // ---------- Diário ----------
  app.get("/diario", { preHandler: autenticar }, async (req) => {
    const { limite } = z.object({ limite: z.coerce.number().int().min(1).max(200).default(50) }).parse(req.query);
    return prisma.diario.findMany({ orderBy: { criadoEm: "desc" }, take: limite, include: { usuario: { select: { nome: true } } } });
  });

  // ---------- Dados lidos do Next Fit ----------
  app.get("/nextfit/status", { preHandler: autenticar }, async () => {
    const fontes = ["aulas", "acessos", "mensalidades", "estoque", "clientes", "turmas", "indicadores", "operacional", "vendas", "caixa", "caixas"] as const;
    // alunos e turmas são lidos de hora em hora: só avisa depois de duas leituras perdidas
    const limiteMin = (f: string) => (f === "indicadores" || f === "operacional" ? 15 * 60 : f === "clientes" || f === "turmas" || f === "caixas" || f === "vendas" ? 150 : 40);
    const agora = Date.now();
    return Promise.all(fontes.map(async (fonte) => {
      const ultima = await prisma.leitura.findFirst({ where: { fonte }, orderBy: { inicio: "desc" } });
      const ultimaOk = await prisma.leitura.findFirst({ where: { fonte, ok: true }, orderBy: { inicio: "desc" } });
      const minutosDesdeOk = ultimaOk?.fim ? Math.round((agora - ultimaOk.fim.getTime()) / 60000) : null;
      const alerta = !ultimaOk ? "Aguardando a primeira leitura." : ultima && !ultima.ok ? falhaCurta(ultima.erro) : minutosDesdeOk !== null && minutosDesdeOk > limiteMin(fonte) ? `Sem leitura há ${minutosDesdeOk} minutos.` : null;
      return { fonte, ultimaLeituraOk: ultimaOk?.fim ?? null, minutosDesdeOk, itens: ultimaOk?.itens ?? 0, alerta };
    }));
  });

  app.get("/dados/mensalidades", { preHandler: autenticar }, async () => {
    // Só alunos ativos (regra do Fabiano, 14/12/2026): em aberto de inativo ou vencida há mais de 30 dias fica fora.
    const hoje = agora();
    const [todas, foraDaRegra] = await Promise.all([
      prisma.mensalidade.findMany({ where: mensalidadesQueContam(hoje), orderBy: { vencimento: "asc" } }),
      prisma.mensalidade.count({ where: { NOT: mensalidadesQueContam(hoje) } }),
    ]);
    const lista = todas.filter((m) => !ehJiuJitsu(m.descricao));
    const agoraMs = hoje.getTime();
    const daqui7 = agoraMs + 7 * 86400_000;
    const soma = (xs: typeof lista) => xs.reduce((s, m) => s + m.valorCentavos, 0);
    const atrasadas = lista.filter((m) => m.situacao === "atrasado");
    const aVencer = lista.filter((m) => m.situacao === "em_aberto" && m.vencimento.getTime() <= daqui7);
    const recebidas = lista.filter((m) => m.situacao === "recebido");
    return {
      foraDaRegra,
      resumo: { recebidas: recebidas.length, recebidoCentavos: recebidas.reduce((s, m) => s + m.recebidoCentavos, 0), aVencer7Dias: aVencer.length, aVencerCentavos: soma(aVencer), atrasadas: atrasadas.length, atrasadoCentavos: soma(atrasadas) },
      atrasadas: atrasadas.map((m) => ({ ...m, diasAtraso: Math.floor((agoraMs - m.vencimento.getTime()) / 86400_000) })),
      aVencer,
    };
  });

  // Só leitura: recebimentos por semana para o gráfico de tendência (rota nova; as outras não mudam).
  app.get("/dados/mensalidades/semanas", { preHandler: autenticar }, async () => {
    const desde = new Date(agora().getTime() - 13 * 7 * 86400_000);
    const lista = await prisma.mensalidade.findMany({
      where: { recebidoEm: { gte: desde } },
      select: { recebidoEm: true, recebidoCentavos: true, situacao: true, descricao: true },
    });
    return montarSemanasRecebidas(lista, agora());
  });

  // Lotação das turmas fixas da semana (grade do Next Fit). Só os horários vistos na última leitura.
  app.get("/dados/turmas", { preHandler: autenticar }, async () => {
    const ultima = await prisma.ocupacaoTurma.aggregate({ _max: { atualizadoEm: true } });
    if (!ultima._max.atualizadoEm) return { lidoEm: null, horarios: [] };
    const desde = new Date(ultima._max.atualizadoEm.getTime() - 2 * 3600_000);
    const lista = await prisma.ocupacaoTurma.findMany({ where: { atualizadoEm: { gte: desde } }, orderBy: [{ diaSemana: "asc" }, { inicio: "asc" }] });
    return {
      lidoEm: ultima._max.atualizadoEm,
      horarios: lista.map((t) => ({ id: t.id, turma: t.turma, diaSemana: t.diaSemana, inicio: t.inicio, fim: t.fim, limite: t.limite, matriculados: t.matriculados, vagas: t.limite === null ? null : Math.max(0, t.limite - t.matriculados) })),
    };
  });

  // Indicadores prontos do painel gerencial do Next Fit (último mês fechado, academia inteira). Reais só para o dono.
  app.get("/dados/indicadores", { preHandler: autenticar }, async (req) => {
    const dono = req.user?.papel === "dono";
    const todos = await prisma.indicadorNextFit.findMany({ orderBy: { competencia: "desc" } });
    const doMes = todos.find((i) => i.chave === "evasao") ?? todos[0];
    if (!doMes) return { competencia: null, lidoEm: null, valores: {}, anterior: {} };
    const mes = doMes.competencia;
    const [a, m] = mes.split("-").map(Number);
    const antes = `${m === 1 ? a - 1 : a}-${String(m === 1 ? 12 : m - 1).padStart(2, "0")}`;
    const DINHEIRO = new Set(["ticket_medio", "receita", "vendas"]);
    const pegar = (c: string) => Object.fromEntries(todos.filter((i) => i.competencia === c && (dono || !DINHEIRO.has(i.chave))).map((i) => [i.chave, i.valor]));
    const lidoEm = todos.reduce<Date | null>((x, i) => (!x || i.atualizadoEm > x ? i.atualizadoEm : x), null);
    return { competencia: mes, lidoEm, valores: pegar(mes), anterior: pegar(antes) };
  });

  app.get("/dados/estoque", { preHandler: autenticar }, async () => {
    const lista = await prisma.produto.findMany({ orderBy: { descricao: "asc" } });
    return lista.map((p) => ({ ...p, abaixoDoMinimo: p.quantidade < p.minimo }));
  });

  app.patch("/dados/estoque/:id/minimo", { preHandler: autenticar }, async (req) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    const { minimo } = z.object({ minimo: z.number().int().min(0).max(10000) }).parse(req.body);
    const p = await prisma.produto.update({ where: { id }, data: { minimo } });
    await registrar(req, `definiu estoque mínimo de ${p.descricao} em ${minimo}`);
    tempoReal.avisar(["estoque"]);
    return p;
  });

  const Dia = z.object({ dia: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() });
  // Contrato vazio conta; contrato de jiu-jitsu fica de fora.
  const semJiu = { OR: [{ contrato: null }, { NOT: { contrato: { contains: "jiu", mode: "insensitive" as const } } }] };

  app.get("/dados/acessos", { preHandler: autenticar }, async (req) => {
    const { inicio, fim } = diaArena(Dia.parse(req.query).dia, agora());
    const lista = (await prisma.acesso.findMany({ where: { dataHora: { gte: inicio, lt: fim } }, orderBy: { dataHora: "asc" } })).filter((a) => !ehJiuJitsu(a.contrato));
    return { liberados: lista.filter((a) => a.liberado).length, negados: lista.filter((a) => !a.liberado).length, acessos: lista };
  });

  app.get("/dados/acessos/painel", { preHandler: autenticar }, async (req) => {
    const agoraJa = agora();
    const { dia, inicio, fim } = diaArena(Dia.parse(req.query).dia, agoraJa);
    const semana = 7 * 86400_000;
    const [hoje, semanaPassada, ultimas, primeiro] = await Promise.all([
      prisma.acesso.findMany({ where: { dataHora: { gte: inicio, lt: fim } } }),
      prisma.acesso.findMany({ where: { dataHora: { gte: new Date(+inicio - semana), lt: new Date(+fim - semana) } } }),
      prisma.acesso.groupBy({ by: ["clienteNome"], where: { liberado: true, ...semJiu }, _max: { dataHora: true } }),
      prisma.acesso.findFirst({ orderBy: { dataHora: "asc" }, select: { dataHora: true } }),
    ]);
    return montarPainelAcessos({
      dia, hoje, semanaPassada,
      ultimas: ultimas.filter((u) => u._max.dataHora).map((u) => ({ clienteNome: u.clienteNome, ultima: u._max.dataHora! })),
      historicoDesde: primeiro?.dataHora ?? null,
      agora: agoraJa,
      horaDe: horaLocal,
    });
  });

  app.get("/dados/aulas", { preHandler: autenticar }, async (req) => {
    const { inicio, fim } = diaArena(Dia.parse(req.query).dia, agora());
    const aulas = await prisma.aula.findMany({ where: { inicio: { gte: inicio, lt: fim } }, orderBy: { inicio: "asc" } });
    return aulas.filter((a) => !ehJiuJitsu(a.nome));
  });

  // ---------- Ao vivo ----------
  app.get("/ao-vivo/piscina", { preHandler: autenticar }, async () => {
    const t = agora();
    const { inicio, fim } = diaArena(undefined, t);
    const [aulas, acessos] = await Promise.all([
      prisma.aula.findMany({ where: { fim: { gt: new Date(+t - 3 * 3600_000) }, inicio: { lt: fim } } }),
      prisma.acesso.findMany({ where: { dataHora: { gte: new Date(Math.max(+inicio, +t - 4 * 3600_000)), lte: t } } }),
    ]);
    return montarPiscina(aulas, acessos, t);
  });

  // Mundo do jogo: só contagens (sem nomes), para o mapa da Arena refletir o que está acontecendo.
  app.get("/jogo/mundo", { preHandler: autenticar }, async () => {
    const t = agora();
    const { inicio, fim } = diaArena(undefined, t);
    const [aulas, acessos, produtos, pendentes, aprovados, avisos, gravando, videos, postsHoje, tarefas, leituras, missoes] = await Promise.all([
      prisma.aula.findMany({ where: { fim: { gt: new Date(+t - 3 * 3600_000) }, inicio: { lt: fim } } }),
      prisma.acesso.findMany({ where: { dataHora: { gte: new Date(Math.max(+inicio, +t - 4 * 3600_000)), lte: t } } }),
      prisma.produto.findMany({ select: { quantidade: true, minimo: true } }),
      prisma.aprovacao.count({ where: { situacao: "pendente" } }),
      prisma.aprovacao.count({ where: { situacao: "aprovada" } }),
      prisma.aviso.count({ where: { resolvido: false, nivel: { in: ["aviso", "alerta"] } } }),
      prisma.pauta.count({ where: { situacao: "gravando" } }),
      prisma.material.count({ where: { situacao: { in: ["enviado", "editando", "pronto"] } } }),
      prisma.post.count({ where: { agendadoPara: { gte: inicio, lt: fim }, situacao: { in: ["agendado", "avisado"] } } }),
      prisma.tarefa.count({ where: { feita: false } }),
      prisma.leitura.findMany({ where: { ok: true }, orderBy: { fim: "desc" }, take: 1, select: { fim: true } }),
      prisma.missao.count({ where: { situacao: "aberta" } }),
    ]);
    const p = montarPiscina(aulas, acessos, t);
    const naAgua = p.emAndamento.reduce((s, a) => s + a.alunos.length, 0);
    const ultimaLeitura = leituras[0]?.fim ?? null;
    return {
      agora: t.toISOString(),
      naAgua, esperando: p.esperando.length,
      turma: p.emAndamento[0] ? { nome: p.emAndamento[0].nome, ocupadas: p.emAndamento[0].ocupadas, vagas: p.emAndamento[0].vagas } : null,
      entradasRecentes: acessos.filter((a) => a.liberado && +a.dataHora >= +t - 15 * 60_000).length,
      negadosRecentes: p.negadosRecentes.length,
      estoque: { total: produtos.length, baixo: produtos.filter((x) => x.quantidade < x.minimo).length },
      financeiro: { pendentes, aprovados },
      avisos, conteudo: { gravando, videos, postsHoje }, tarefas, missoes,
      leituraOk: !!ultimaLeitura && +t - +ultimaLeitura < 60 * 60_000,
    };
  });

  app.get("/tempo-real", { preHandler: autenticar }, async (_req, reply) => {
    tempoReal.conectar(reply);
  });

  return app;
}

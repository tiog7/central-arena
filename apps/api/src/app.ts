import Fastify, { FastifyReply, FastifyRequest } from "fastify";
import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import rateLimit from "@fastify/rate-limit";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma, Prisma } from "@arena/db";
import { AGENTES, LEI_INICIAL, Regra, validarLei } from "@arena/lei";

type Sessao = { id: string; nome: string; papel: "dono" | "recepcao" };

declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: Sessao;
    user: Sessao;
  }
}

const COOKIE = "arena_sessao";

export async function buildApp(opts: { jwtSecret: string; origemWeb?: string; logger?: boolean; loginsPorMinuto?: number }) {
  const app = Fastify({ logger: opts.logger ?? false });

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
      return reply.code((err as { statusCode: number }).statusCode).send({ erro: err.message });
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
      return { ...a, exigeAprovacao: p?.exigeAprovacao ?? true, ativo: p?.ativo ?? true };
    });
  });

  app.patch("/agentes/:id", { preHandler: [autenticar, soDono] }, async (req, reply) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    if (!AGENTES.some((a) => a.id === id)) return reply.code(404).send({ erro: "Agente não encontrado" });
    const dados = z.object({ exigeAprovacao: z.boolean().optional(), ativo: z.boolean().optional() }).parse(req.body);
    const p = await prisma.permissaoAgente.upsert({ where: { agenteId: id }, update: dados, create: { agenteId: id, ...dados } });
    await registrar(req, `alterou permissões do agente ${id}`, undefined, dados);
    return p;
  });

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
    const fontes = ["aulas", "acessos", "mensalidades", "estoque"] as const;
    const agora = Date.now();
    return Promise.all(fontes.map(async (fonte) => {
      const ultima = await prisma.leitura.findFirst({ where: { fonte }, orderBy: { inicio: "desc" } });
      const ultimaOk = await prisma.leitura.findFirst({ where: { fonte, ok: true }, orderBy: { inicio: "desc" } });
      const minutosDesdeOk = ultimaOk?.fim ? Math.round((agora - ultimaOk.fim.getTime()) / 60000) : null;
      const alerta = !ultimaOk ? "Aguardando a primeira leitura." : ultima && !ultima.ok ? `Última leitura falhou: ${ultima.erro ?? "erro desconhecido"}` : minutosDesdeOk !== null && minutosDesdeOk > 40 ? `Sem leitura há ${minutosDesdeOk} minutos.` : null;
      return { fonte, ultimaLeituraOk: ultimaOk?.fim ?? null, minutosDesdeOk, itens: ultimaOk?.itens ?? 0, alerta };
    }));
  });

  app.get("/dados/mensalidades", { preHandler: autenticar }, async () => {
    const lista = await prisma.mensalidade.findMany({ orderBy: { vencimento: "asc" } });
    const daqui7 = Date.now() + 7 * 86400_000;
    const soma = (xs: typeof lista) => xs.reduce((s, m) => s + m.valorCentavos, 0);
    const atrasadas = lista.filter((m) => m.situacao === "atrasado");
    const aVencer = lista.filter((m) => m.situacao === "em_aberto" && m.vencimento.getTime() <= daqui7);
    const recebidas = lista.filter((m) => m.situacao === "recebido");
    return {
      resumo: { recebidas: recebidas.length, recebidoCentavos: recebidas.reduce((s, m) => s + m.recebidoCentavos, 0), aVencer7Dias: aVencer.length, aVencerCentavos: soma(aVencer), atrasadas: atrasadas.length, atrasadoCentavos: soma(atrasadas) },
      atrasadas: atrasadas.map((m) => ({ ...m, diasAtraso: Math.floor((Date.now() - m.vencimento.getTime()) / 86400_000) })),
      aVencer,
    };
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
    return p;
  });

  const diaArena = (dia?: string) => {
    const base = dia ?? new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
    const inicio = new Date(`${base}T00:00:00-03:00`);
    return { inicio, fim: new Date(inicio.getTime() + 86400_000) };
  };

  app.get("/dados/acessos", { preHandler: autenticar }, async (req) => {
    const { dia } = z.object({ dia: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }).parse(req.query);
    const { inicio, fim } = diaArena(dia);
    const lista = await prisma.acesso.findMany({ where: { dataHora: { gte: inicio, lt: fim } }, orderBy: { dataHora: "asc" } });
    return { liberados: lista.filter((a) => a.liberado).length, negados: lista.filter((a) => !a.liberado).length, acessos: lista };
  });

  app.get("/dados/aulas", { preHandler: autenticar }, async (req) => {
    const { dia } = z.object({ dia: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }).parse(req.query);
    const base = dia ?? new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
    const inicio = new Date(`${base}T00:00:00-03:00`);
    const fim = new Date(inicio.getTime() + 86400_000);
    return prisma.aula.findMany({ where: { inicio: { gte: inicio, lt: fim } }, orderBy: { inicio: "asc" } });
  });

  return app;
}

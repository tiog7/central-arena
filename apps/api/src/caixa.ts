import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { prisma } from "@arena/db";

/**
 * Caixa da recepção (Etapa G): lido do Next Fit, só leitura, e fechamento conferido na Central.
 * - Valores em reais só vão para o dono. A recepção vê os lançamentos (quem, hora, forma) e se a contagem bateu.
 * - Nada é lançado no Next Fit: a conferência fica só na Central, com quem contou, quando e o que foi decidido.
 */

type Guarda = (req: FastifyRequest, reply: FastifyReply) => Promise<unknown>;
type Registrar = (req: FastifyRequest, acao: string, motivo?: string, dados?: unknown) => Promise<unknown>;

/** Cédulas e moedas aceitas na contagem, em centavos. */
export const CEDULAS = [20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50, 25, 10, 5] as const;
/** Diferença tolerada entre o contado e o Next Fit (arredondamento de moedas). */
export const TOLERANCIA_CENTAVOS = 100;
/** Caixa aberto há mais tempo que isso provavelmente ficou sem fechar. */
export const HORAS_CAIXA_ABERTO = 14;

export type Sessao = { nextfitId: string; abertura: Date; fechamento: Date | null; aberto: boolean; saldoInicialDinheiro: number | null; trocoCentavos: number | null; saidasCentavos: number };
export type Movimento = { nextfitId: string; caixaNextfitId: string; dataHora: Date; tipo: string; forma: string; valorCentavos: number; origem: number };
export type Ponto = { nivel: "info" | "aviso" | "alerta"; titulo: string; texto: string; dinheiro: boolean; caixa?: string };

const reaisBr = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const horaBr = (d: Date) => d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export function somarCedulas(cedulas: Record<string, number>): number {
  return Object.entries(cedulas).reduce((s, [valor, qtd]) => s + Number(valor) * qtd, 0);
}

/**
 * Conferências automáticas do caixa. "dinheiro" = o texto cita valores em reais (só o dono vê).
 * 1. Abriu com troco diferente do que o caixa anterior deixou na gaveta.
 * 2. Caixa aberto há horas demais (esqueceram de fechar).
 * 3. Lançamento fora do comum (nem entrada, nem saída, nem abertura): pode ser estorno.
 * 4. Retiradas de dinheiro (sangria) no caixa aberto.
 */
export function verificarCaixa(sessoes: Sessao[], movimentos: Movimento[], agora: Date): Ponto[] {
  const pontos: Ponto[] = [];
  const ordem = [...sessoes].sort((a, b) => +a.abertura - +b.abertura);
  for (let i = 1; i < ordem.length; i++) {
    const antes = ordem[i - 1]!, depois = ordem[i]!;
    if (antes.trocoCentavos === null || depois.saldoInicialDinheiro === null) continue;
    const dif = depois.saldoInicialDinheiro - antes.trocoCentavos;
    if (Math.abs(dif) > TOLERANCIA_CENTAVOS) {
      pontos.push({ nivel: "alerta", dinheiro: true, caixa: depois.nextfitId, titulo: "Abertura não bate com o fechamento anterior",
        texto: `O caixa de ${horaBr(depois.abertura)} abriu com ${reaisBr(depois.saldoInicialDinheiro)} em dinheiro, mas o anterior deixou ${reaisBr(antes.trocoCentavos)} na gaveta (${dif > 0 ? "sobram" : "faltam"} ${reaisBr(Math.abs(dif))}).` });
    }
  }
  for (const s of sessoes) {
    if (s.aberto && +agora - +s.abertura > HORAS_CAIXA_ABERTO * 3600_000) {
      pontos.push({ nivel: "aviso", dinheiro: false, caixa: s.nextfitId, titulo: "Caixa aberto há muito tempo",
        texto: `O caixa está aberto desde ${horaBr(s.abertura)}. Feche no Next Fit ao fim do turno e confira aqui.` });
    }
  }
  const estranhos = movimentos.filter((m) => m.tipo === "outro");
  if (estranhos.length) {
    pontos.push({ nivel: "aviso", dinheiro: false, titulo: "Lançamento fora do comum",
      texto: `${estranhos.length === 1 ? "1 lançamento não é" : `${estranhos.length} lançamentos não são`} entrada, retirada nem abertura (pode ser estorno). Confira no Next Fit.` });
  }
  const retiradas = movimentos.filter((m) => m.tipo === "saida");
  if (retiradas.length) {
    const total = retiradas.reduce((s, m) => s + m.valorCentavos, 0);
    pontos.push({ nivel: "info", dinheiro: true, titulo: "Retiradas de dinheiro",
      texto: `${retiradas.length === 1 ? "1 retirada" : `${retiradas.length} retiradas`} neste caixa, somando ${reaisBr(total)}.` });
  }
  return pontos;
}

/** Desconto fora do comum: 25% ou mais do preço cheio e pelo menos R$ 20. */
export const DESCONTO_INCOMUM = { fracao: 0.25, minimoCentavos: 2000 };
export type VendaResumo = { nextfitId: string; data: Date; descricao: string; clienteNome: string | null; consultor: string | null; descontoCentavos: number; totalCentavos: number };
export const descontoIncomum = (v: Pick<VendaResumo, "descontoCentavos" | "totalCentavos">) =>
  v.descontoCentavos >= DESCONTO_INCOMUM.minimoCentavos && v.descontoCentavos >= DESCONTO_INCOMUM.fracao * (v.totalCentavos + v.descontoCentavos);

const FORMAS = ["dinheiro", "pix", "debito", "credito", "cheque", "outro"] as const;

export function rotasCaixa(app: FastifyInstance, ctx: { autenticar: Guarda; soDono: Guarda; registrar: Registrar; agora: () => Date }) {
  const { autenticar, soDono, registrar, agora } = ctx;
  const avisar = () => app.tempoReal.avisar(["caixa", "agentes"]);

  app.get("/caixa", { preHandler: autenticar }, async (req) => {
    const dono = req.user?.papel === "dono";
    const hoje = agora();
    const sessoes = await prisma.caixaSessao.findMany({ orderBy: { abertura: "desc" }, take: 30 });
    const aberto = sessoes.find((s) => s.aberto) ?? null;
    // lançamentos: do caixa aberto; sem caixa aberto, do último que fechou
    const daVez = aberto ?? sessoes[0] ?? null;
    const movs = daVez ? await prisma.caixaMovimento.findMany({ where: { caixaNextfitId: daVez.nextfitId }, orderBy: { dataHora: "desc" } }) : [];
    // quem pagou: a entrada de recebimento aponta para a conta a receber, que é a mensalidade lida do Next Fit
    const codigos = movs.map((m) => m.codigoOrigem).filter((c): c is string => !!c);
    const mens = codigos.length ? await prisma.mensalidade.findMany({ where: { nextfitId: { in: codigos } }, select: { nextfitId: true, clienteNome: true, descricao: true } }) : [];
    const porCodigo = new Map(mens.map((m) => [m.nextfitId, m]));
    const ultimaLeitura = await prisma.leitura.findFirst({ where: { fonte: "caixa", ok: true }, orderBy: { fim: "desc" }, select: { fim: true } });

    const contagem = Object.fromEntries(FORMAS.map((f) => [f, movs.filter((m) => m.tipo === "entrada" && m.forma === f).length]));
    const pontos = verificarCaixa(
      sessoes.map((s) => ({ nextfitId: s.nextfitId, abertura: s.abertura, fechamento: s.fechamento, aberto: s.aberto, saldoInicialDinheiro: s.saldoInicialDinheiro, trocoCentavos: s.trocoCentavos, saidasCentavos: s.saidasCentavos })),
      movs, hoje,
    ).filter((p) => dono || !p.dinheiro);

    const conferencias = await prisma.conferenciaCaixa.findMany({ orderBy: { contadoEm: "desc" }, take: 10 });
    // Vendas do mês (só o dono): total, descontos e os descontos fora do comum
    const inicioMes = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), 1, 3));
    const vendas = dono ? await prisma.venda.findMany({ where: { data: { gte: inicioMes } }, orderBy: { data: "desc" } }) : [];
    const incomuns = vendas.filter(descontoIncomum);
    if (dono && incomuns.length) {
      pontos.push({ nivel: "aviso", dinheiro: true, titulo: "Desconto fora do comum",
        texto: `${incomuns.length === 1 ? "1 venda" : `${incomuns.length} vendas`} do mês com desconto de 25% ou mais. Confira a lista em Vendas do mês.` });
    }
    return {
      lidoEm: ultimaLeitura?.fim ?? null,
      caixa: daVez && {
        id: daVez.nextfitId, aberto: daVez.aberto, abertura: daVez.abertura, fechamento: daVez.fechamento, abertoPor: daVez.abertoPor, fechadoPor: daVez.fechadoPor,
        recebimentos: contagem,
        ...(dono ? {
          porForma: daVez.porForma, entradasCentavos: daVez.entradasCentavos, saidasCentavos: daVez.saidasCentavos,
          saldoInicialDinheiro: daVez.saldoInicialDinheiro, saldoDinheiroCentavos: daVez.saldoDinheiroCentavos, trocoCentavos: daVez.trocoCentavos,
        } : {}),
      },
      lancamentos: movs.filter((m) => m.tipo !== "abertura").map((m) => {
        const mensalidade = m.codigoOrigem ? porCodigo.get(m.codigoOrigem) : undefined;
        return {
          id: m.nextfitId, dataHora: m.dataHora, tipo: m.tipo, forma: m.forma,
          quem: m.tipo === "saida" ? "Retirada do caixa" : mensalidade?.clienteNome ?? (m.origem === 7 ? "Conta a receber" : "Outro lançamento"),
          descricao: mensalidade?.descricao ?? null,
          ...(dono ? { valorCentavos: m.valorCentavos } : {}),
        };
      }),
      vendas: dono ? {
        quantidade: vendas.length, totalCentavos: vendas.reduce((s, v) => s + v.totalCentavos, 0), descontoCentavos: vendas.reduce((s, v) => s + v.descontoCentavos, 0),
        comDesconto: vendas.filter((v) => v.descontoCentavos > 0).slice(0, 30).map((v) => ({ id: v.nextfitId, data: v.data, descricao: v.descricao, clienteNome: v.clienteNome, consultor: v.consultor, descontoCentavos: v.descontoCentavos, totalCentavos: v.totalCentavos, incomum: descontoIncomum(v) })),
      } : null,
      historico: dono ? sessoes.map((s) => ({ id: s.nextfitId, abertura: s.abertura, fechamento: s.fechamento, aberto: s.aberto, abertoPor: s.abertoPor, fechadoPor: s.fechadoPor, entradasCentavos: s.entradasCentavos, saidasCentavos: s.saidasCentavos, trocoCentavos: s.trocoCentavos })) : [],
      pontos,
      conferencias: conferencias.map((c) => ({
        id: c.id, contadoEm: c.contadoEm, contadoPorNome: c.contadoPorNome, situacao: c.situacao, comentario: c.comentario, revisadoEm: c.revisadoEm,
        bateu: c.diferencaCentavos === null ? null : Math.abs(c.diferencaCentavos) <= TOLERANCIA_CENTAVOS,
        ...(dono || c.contadoPorId === req.user?.id ? { contadoCentavos: c.contadoCentavos } : {}),
        ...(dono ? { esperadoCentavos: c.esperadoCentavos, diferencaCentavos: c.diferencaCentavos, cedulas: c.cedulas } : {}),
      })),
    };
  });

  const Contagem = z.object({
    cedulas: z.record(z.string(), z.number().int().min(0).max(10_000)).refine((c) => Object.keys(c).every((k) => (CEDULAS as readonly number[]).includes(Number(k))), "Cédula ou moeda desconhecida."),
  });

  app.post("/caixa/conferencia", { preHandler: autenticar }, async (req, reply) => {
    const { cedulas } = Contagem.parse(req.body);
    const contado = somarCedulas(cedulas);
    if (contado <= 0) return reply.code(400).send({ erro: "Informe quantas cédulas e moedas há na gaveta." });
    const hoje = agora();
    // O que o Next Fit diz ter na gaveta: caixa aberto (saldo em dinheiro) ou o troco do que fechou há pouco.
    const aberto = await prisma.caixaSessao.findFirst({ where: { aberto: true }, orderBy: { abertura: "desc" } });
    const fechado = aberto ? null : await prisma.caixaSessao.findFirst({ where: { aberto: false, fechamento: { gte: new Date(+hoje - 3 * 3600_000) } }, orderBy: { fechamento: "desc" } });
    const esperado = aberto?.saldoDinheiroCentavos ?? fechado?.trocoCentavos ?? null;
    const diferenca = esperado === null ? null : contado - esperado;
    const bateu = diferenca === null ? null : Math.abs(diferenca) <= TOLERANCIA_CENTAVOS;
    const nome = req.user!.nome;
    const c = await prisma.conferenciaCaixa.create({ data: {
      caixaNextfitId: (aberto ?? fechado)?.nextfitId ?? null, contadoPorId: req.user!.id, contadoPorNome: nome,
      cedulas, contadoCentavos: contado, esperadoCentavos: esperado, diferencaCentavos: diferenca, situacao: "pendente",
    } });
    const resultado = bateu === null ? "sem o Next Fit para comparar" : bateu ? "bateu com o Next Fit" : `diferença de ${reaisBr(diferenca!)}`;
    await prisma.aviso.create({ data: {
      agenteId: "financeiro", referencia: `conferencia:${c.id}`, nivel: bateu === false ? "alerta" : "info",
      titulo: bateu === false ? `Caixa não bateu: conferido por ${nome}` : `Caixa conferido por ${nome}`,
      texto: `Contagem de ${reaisBr(contado)} às ${horaBr(c.contadoEm)}: ${resultado}. Aprove ou comente na tela Caixa.`,
    } });
    await registrar(req, "conferiu o caixa", bateu === null ? "Sem leitura do Next Fit para comparar." : bateu ? "Bateu com o Next Fit." : "Contagem diferente do Next Fit.", { conferencia: c.id });
    avisar();
    return { id: c.id, contadoCentavos: contado, bateu };
  });

  app.patch("/caixa/conferencia/:id", { preHandler: [autenticar, soDono] }, async (req, reply) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    const { acao, comentario } = z.object({ acao: z.enum(["aprovar", "comentar"]), comentario: z.string().trim().max(500).optional() }).parse(req.body);
    if (acao === "comentar" && !comentario) return reply.code(400).send({ erro: "Escreva o comentário." });
    const c = await prisma.conferenciaCaixa.findUnique({ where: { id } });
    if (!c) return reply.code(404).send({ erro: "Conferência não encontrada." });
    const feita = await prisma.conferenciaCaixa.update({ where: { id }, data: { situacao: acao === "aprovar" ? "aprovada" : "comentada", comentario: comentario ?? c.comentario, revisadoEm: agora() } });
    await prisma.aviso.updateMany({ where: { agenteId: "financeiro", referencia: `conferencia:${id}`, resolvido: false }, data: { resolvido: true, resolvidoEm: agora() } });
    await registrar(req, acao === "aprovar" ? "aprovou a conferência do caixa" : "comentou a conferência do caixa", comentario, { conferencia: id });
    avisar();
    return { id: feita.id, situacao: feita.situacao };
  });
}

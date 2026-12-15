import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { mensalidadeConta, prisma } from "@arena/db";
import { diaArena, dataLocal, horaLocal } from "./hora";

/**
 * "Como a Arena está": a empresa num olhar. Só agregados (contagens e porcentagens), nunca nomes.
 * Valores em reais só vão para o dono.
 */
type Guarda = (req: FastifyRequest, reply: FastifyReply) => Promise<unknown>;
const ehJiu = (t?: string | null) => !!t && /jiu/i.test(t);
const DIA = 86400_000;
const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

/** Ocupação média das aulas por horário de início (últimos 7 dias e próximos 7). */
export function ocupacaoPorHorario(aulas: { nome: string; inicio: Date; ocupadas: number; vagas: number }[], minutosDe: (d: Date) => number) {
  const grupos = new Map<number, { ocupadas: number; vagas: number; aulas: number }>();
  for (const a of aulas) {
    if (ehJiu(a.nome) || a.vagas <= 0) continue;
    const m = minutosDe(a.inicio);
    const g = grupos.get(m) ?? { ocupadas: 0, vagas: 0, aulas: 0 };
    g.ocupadas += a.ocupadas; g.vagas += a.vagas; g.aulas++;
    grupos.set(m, g);
  }
  return [...grupos.entries()].sort((a, b) => a[0] - b[0]).map(([m, g]) => ({
    horario: `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`,
    ocupacao: Math.round((100 * g.ocupadas) / g.vagas), aulas: g.aulas, ocupadas: g.ocupadas, vagas: g.vagas,
  }));
}

export function rotaPainel(app: FastifyInstance, ctx: { autenticar: Guarda; agora: () => Date }) {
  app.get("/painel", { preHandler: ctx.autenticar }, async (req) => {
    const agora = ctx.agora();
    const dono = req.user.papel === "dono";
    const hoje = diaArena(undefined, agora);
    const diaSemana = new Date(hoje.inicio.getTime() + 12 * 3600_000).getUTCDay(); // 0 = domingo
    const inicioSemana = new Date(hoje.inicio.getTime() - ((diaSemana + 6) % 7) * DIA); // segunda
    const inicioPassada = new Date(inicioSemana.getTime() - 7 * DIA);
    const inicioMes = diaArena(`${dataLocal(agora).slice(0, 7)}-01`, agora).inicio;

    const [aulas, acessos, mensalidades, produtos, tarefas, diario, leituras] = await Promise.all([
      prisma.aula.findMany({ where: { inicio: { gte: new Date(+hoje.inicio - 7 * DIA), lt: new Date(+hoje.fim + 7 * DIA) } }, select: { nome: true, inicio: true, ocupadas: true, vagas: true } }),
      prisma.acesso.findMany({ where: { dataHora: { gte: inicioPassada, lt: hoje.fim }, liberado: true }, select: { dataHora: true, contrato: true } }),
      prisma.mensalidade.findMany({ where: { vencimento: { gte: new Date(+inicioMes - 62 * DIA) } }, select: { situacao: true, vencimento: true, valorCentavos: true, recebidoCentavos: true, recebidoEm: true, descricao: true, clienteInativo: true } }),
      prisma.produto.findMany({ select: { quantidade: true, minimo: true } }),
      prisma.tarefa.findMany({ where: { OR: [{ feita: false }, { feitaEm: { gte: inicioSemana } }] }, select: { feita: true, prazo: true, responsavel: true } }),
      prisma.diario.findMany({ where: { criadoEm: { gte: new Date(+agora - 7 * DIA) }, NOT: { ator: { in: ["usuario", "sistema"] } } }, select: { ator: true } }),
      prisma.leitura.findFirst({ where: { ok: true }, orderBy: { fim: "desc" }, select: { fim: true } }),
    ]);

    // Entradas por dia da semana: esta semana × a passada (até hoje).
    const entradas = Array.from({ length: 7 }, (_, i) => {
      const d0 = new Date(+inicioSemana + i * DIA), p0 = new Date(+inicioPassada + i * DIA);
      const conta = (de: Date) => acessos.filter((a) => !ehJiu(a.contrato) && a.dataHora >= de && a.dataHora < new Date(+de + DIA)).length;
      const futuro = d0 >= hoje.fim;
      return { dia: SEMANA[(i + 1) % 7]!, data: dataLocal(d0), estaSemana: futuro ? null : conta(d0), semanaPassada: conta(p0), hoje: +d0 === +hoje.inicio };
    });
    const ateHoje = entradas.filter((e) => e.estaSemana !== null);
    const somaAtual = ateHoje.reduce((s, e) => s + (e.estaSemana ?? 0), 0);
    const somaPassadaMesmoPeriodo = ateHoje.reduce((s, e) => s + e.semanaPassada, 0);

    // Mensalidades do mês (por vencimento), sem jiu-jítsu.
    const doMes = mensalidades.filter((m) => !ehJiu(m.descricao) && mensalidadeConta(m, agora) && m.vencimento >= inicioMes && m.vencimento < new Date(+inicioMes + 32 * DIA) && dataLocal(m.vencimento).slice(0, 7) === dataLocal(agora).slice(0, 7));
    const grupo = (f: (m: (typeof doMes)[number]) => boolean, campo: "valorCentavos" | "recebidoCentavos") => {
      const xs = doMes.filter(f);
      return { quantidade: xs.length, ...(dono ? { centavos: xs.reduce((s, m) => s + m[campo], 0) } : {}) };
    };
    const mens = {
      recebidas: grupo((m) => m.situacao === "recebido", "recebidoCentavos"),
      aVencer: grupo((m) => m.situacao === "em_aberto", "valorCentavos"),
      atrasadas: grupo((m) => m.situacao === "atrasado", "valorCentavos"),
    };

    const porAgente = new Map<string, number>();
    for (const d of diario) porAgente.set(d.ator, (porAgente.get(d.ator) ?? 0) + 1);

    return {
      atualizadoEm: leituras?.fim ?? null,
      ocupacao: ocupacaoPorHorario(aulas, (d) => horaLocal(d) * 60 + Number(new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", minute: "2-digit" }).format(d))),
      entradas: { dias: entradas, estaSemana: somaAtual, semanaPassadaMesmoPeriodo: somaPassadaMesmoPeriodo },
      mensalidades: mens,
      estoque: { itens: produtos.length, abaixo: produtos.filter((p) => p.quantidade > 0 && p.quantidade < p.minimo).length, zerados: produtos.filter((p) => p.quantidade <= 0).length },
      tarefas: {
        abertas: tarefas.filter((t) => !t.feita).length,
        atrasadas: tarefas.filter((t) => !t.feita && t.prazo && t.prazo < agora).length,
        feitasNaSemana: tarefas.filter((t) => t.feita).length,
      },
      agentes: [...porAgente.entries()].map(([agente, acoes]) => ({ agente, acoes })).sort((a, b) => b.acoes - a.acoes),
    };
  });
}

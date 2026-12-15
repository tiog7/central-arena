import type { FastifyInstance } from "fastify";
import { prisma } from "@arena/db";
import { diaArena, horaLocal } from "./hora";

/**
 * Fase 7: vigia dos serviços. O robô do Next Fit e os agentes dão sinal de vida no banco a cada minuto
 * (tabela Execucao, chaves "batimento:robo" e "batimento:agentes"). Se um deles ficar mais de 10 minutos
 * sem sinal, aparece um alerta no app e, se configurado, uma notificação no celular do Fabiano (ntfy).
 * Quem vigia a própria API e o banco é o serviço "vigia" do Docker Compose (deploy/vigia.sh).
 */

export const SERVICOS = { robo: "Robô do Next Fit", agentes: "Agentes", leituras: "Leituras do Next Fit" } as const;
/** Horário em que a Arena está aberta: só aí as leituras do Next Fit precisam chegar a cada poucos minutos. */
export const ARENA_ABRE = 6, ARENA_FECHA = 22;
export type Servico = keyof typeof SERVICOS;
export const LIMITE_MS = 10 * 60_000;

export interface Situacao { servico: Servico; nome: string; ok: boolean; ultimoSinal: Date | null; paradoHaMin: number | null }

/** Situação de cada serviço a partir do último sinal de vida. `desde` é quando a API subiu (não acusa nada nos primeiros 10 min). */
export function avaliarServicos(sinais: Partial<Record<Servico, Date>>, agora: Date, desde: Date): Situacao[] {
  const aberta = horaLocal(agora) >= ARENA_ABRE && horaLocal(agora) < ARENA_FECHA;
  // Abertura do dia: com a Arena fechada o robô lê a cada 30 min, então a conta das leituras começa às 6h.
  const abertura = new Date(diaArena(undefined, agora).inicio.getTime() + ARENA_ABRE * 3600_000);
  return (Object.keys(SERVICOS) as Servico[]).map((s) => {
    const ultimo = sinais[s] ?? null;
    if (s === "leituras" && !aberta) return { servico: s, nome: SERVICOS[s], ok: true, ultimoSinal: ultimo, paradoHaMin: null };
    const base = ultimo ?? desde;
    const referencia = s === "leituras" && base < abertura ? (desde > abertura ? desde : abertura) : base;
    const parado = agora.getTime() - referencia.getTime();
    return { servico: s, nome: SERVICOS[s], ok: parado <= LIMITE_MS, ultimoSinal: ultimo, paradoHaMin: parado > LIMITE_MS ? Math.floor(parado / 60_000) : null };
  });
}

/** Notificação no celular pelo ntfy (gratuito). Sem NTFY_TOPICO, não faz nada. */
export async function notificar(titulo: string, texto: string, prioridade: "default" | "high" = "high") {
  const topico = process.env.NTFY_TOPICO;
  if (!topico) return false;
  const base = (process.env.NTFY_URL ?? "https://ntfy.sh").replace(/\/$/, "");
  try {
    const r = await fetch(`${base}/${encodeURIComponent(topico)}`, {
      method: "POST", body: texto,
      headers: { Title: encodeURIComponent(titulo), Priority: prioridade, Tags: "warning", ...(process.env.NTFY_TOKEN ? { Authorization: `Bearer ${process.env.NTFY_TOKEN}` } : {}) },
    });
    return r.ok;
  } catch {
    return false;
  }
}

async function lerSinais() {
  const [linhas, leitura] = await Promise.all([
    prisma.execucao.findMany({ where: { chave: { startsWith: "batimento:" } } }),
    prisma.leitura.findFirst({ where: { ok: true, fim: { not: null } }, orderBy: { fim: "desc" } }),
  ]);
  const sinais = Object.fromEntries(linhas.map((l) => [l.chave.split(":")[1], l.ultimaEm])) as Partial<Record<Servico, Date>>;
  if (leitura?.fim) sinais.leituras = leitura.fim;
  return sinais;
}

/** Confere uma vez: abre ou fecha o alerta de cada serviço e avisa o Fabiano na mudança. */
export async function conferirServicos(agora: Date, desde: Date, avisarTempoReal: () => void) {
  const situacao = avaliarServicos(await lerSinais(), agora, desde);
  for (const s of situacao) {
    const referencia = `servico:${s.servico}`;
    const aberto = await prisma.aviso.findUnique({ where: { agenteId_referencia: { agenteId: "sistema", referencia } } });
    if (!s.ok && (!aberto || aberto.resolvido)) {
      const texto = s.servico === "leituras"
        ? `Nenhuma leitura certa do Next Fit há ${s.paradoHaMin} min com a Arena aberta. No PC, rode status.cmd; se pedir login, rode entrar-nextfit.cmd.`
        : `${s.nome} sem sinal há ${s.paradoHaMin} min. A Central tenta reiniciar sozinha; se continuar, veja o GUIA.md (seção "Algo parou").`;
      await prisma.aviso.upsert({
        where: { agenteId_referencia: { agenteId: "sistema", referencia } },
        update: { resolvido: false, resolvidoEm: null, nivel: "alerta", titulo: `${s.nome} parado`, texto },
        create: { agenteId: "sistema", referencia, nivel: "alerta", titulo: `${s.nome} parado`, texto },
      });
      await prisma.diario.create({ data: { ator: "sistema", acao: `${s.nome} parado há mais de 10 minutos`, motivo: "Sem sinal de vida no banco." } });
      await notificar(`Central Arena: ${s.nome} parado`, texto);
      avisarTempoReal();
    } else if (s.ok && aberto && !aberto.resolvido) {
      await prisma.aviso.update({ where: { id: aberto.id }, data: { resolvido: true, resolvidoEm: agora } });
      await prisma.diario.create({ data: { ator: "sistema", acao: `${s.nome} voltou a funcionar` } });
      await notificar(`Central Arena: ${s.nome} voltou`, `${s.nome} está funcionando de novo.`, "default");
      avisarTempoReal();
    }
  }
  return situacao;
}

export function rotaSaudeServicos(app: FastifyInstance, desde: Date, agora: () => Date) {
  // Só diz se cada parte está de pé (sem dado de aluno), para o vigia externo e para o app.
  app.get("/saude/servicos", async () => {
    await prisma.$queryRaw`SELECT 1`;
    const s = avaliarServicos(await lerSinais(), agora(), desde);
    return { ok: s.every((x) => x.ok), api: true, banco: true, servicos: s.map(({ servico, nome, ok, ultimoSinal }) => ({ servico, nome, ok, ultimoSinal })) };
  });
}

export function iniciarVigiaServicos(app: FastifyInstance, intervaloMs = 60_000) {
  const desde = new Date();
  const t = setInterval(() => {
    conferirServicos(new Date(), desde, () => app.tempoReal.avisar(["agentes"])).catch((e) => app.log.warn({ err: e }, "vigia dos serviços falhou"));
  }, intervaloMs);
  t.unref?.();
  return () => clearInterval(t);
}

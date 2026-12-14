import * as z from "zod/v4";
import { mensalidadesQueContam, type PrismaClient } from "@arena/db";
import { dataLocal, diaSemanaBr, ehJiuJitsu, horaBr, reais } from "./comum";
import type { Redator } from "./ia";

/**
 * Agente Gerente: ponte entre Fabiano e Jaqueline. Não fala com clientes.
 * - Lê os recados novos e transforma pedidos em tarefas (com o Claude, quando houver credencial).
 * - Lembra prazos de tarefas.
 * - Manda o resumo do dia às 7h e às 21h (números da própria central, sem IA, para não errar conta).
 */

type Papel = "dono" | "recepcao";
const nomes = async (db: PrismaClient) => {
  const us = await db.usuario.findMany({ select: { papel: true, nome: true } });
  const m: Record<Papel, string> = { dono: "Fabiano", recepcao: "Jaqueline" };
  for (const u of us) m[u.papel as Papel] = u.nome.split(" ")[0];
  return m;
};

const falar = (db: PrismaClient, texto: string, para: "todos" | Papel = "todos") =>
  db.recado.create({ data: { autor: "gerente", autorNome: "Gerente", para, texto } });

// ---------- Recados viram tarefas ----------

const EsquemaTarefas = z.object({
  tarefas: z.array(z.object({
    titulo: z.string(),
    responsavel: z.enum(["dono", "recepcao"]),
    prazo: z.string().nullable(),
  })),
});

/** "2026-12-15T18:00" no horário de São Paulo vira Date. Aceita só esse formato (ou só a data, às 18h). */
export function prazoDe(s: string | null, agora: Date): Date | null {
  if (!s) return null;
  const m = s.match(/^(\d{4}-\d{2}-\d{2})(?:T(\d{2}):(\d{2}))?$/);
  if (!m) return null;
  const d = new Date(`${m[1]}T${m[2] ?? "18"}:${m[3] ?? "00"}:00-03:00`);
  if (Number.isNaN(d.getTime())) return null;
  // prazo no passado distante ou daqui a mais de 1 ano é engano de leitura
  if (d.getTime() < agora.getTime() - 86400_000 || d.getTime() > agora.getTime() + 365 * 86400_000) return null;
  return d;
}

export async function processarRecados(db: PrismaClient, redator: Redator | null, desde: Date, agora: Date) {
  const novos = await db.recado.findMany({ where: { criadoEm: { gt: desde, lte: agora }, autor: { notIn: ["gerente", "producao", "publicacao", "pesquisa"] } }, orderBy: { criadoEm: "asc" } });
  if (!novos.length || !redator) return { recados: novos.length, tarefas: 0 };
  const n = await nomes(db);
  let criadas = 0;
  for (const r of novos) {
    const autorPapel = (await db.usuario.findUnique({ where: { id: r.autor }, select: { papel: true } }))?.papel as Papel | undefined;
    const res = await redator.pedir(
      "gerente",
      [
        `Hoje é ${diaSemanaBr(agora)} (${dataLocal(agora)}), ${horaBr(agora)} em São Paulo.`,
        `Equipe: "dono" = ${n.dono} (dono), "recepcao" = ${n.recepcao} (recepção).`,
        `Recado de ${r.autorNome}${autorPapel ? ` (${autorPapel})` : ""} para ${r.para === "todos" ? "todos" : n[r.para as Papel] ?? r.para}:`,
        `"""${r.texto}"""`,
        "",
        "Liste só as tarefas concretas que alguém da equipe precisa fazer por causa deste recado.",
        "Se o recado for só informação, conversa ou agradecimento, devolva a lista vazia.",
        "Título curto, começando por um verbo. Responsável: quem o recado indica; se não indicar, quem recebeu o recado.",
        "Prazo no formato aaaa-mm-ddThh:mm (horário de São Paulo) só se o recado disser quando; senão null. Não invente prazo.",
      ].join("\n"),
      EsquemaTarefas,
      "Você organiza recados internos da equipe. Nunca escreve para clientes.",
    );
    const tarefas = (res?.tarefas ?? []).filter((t) => t.titulo.trim().length >= 3).slice(0, 5);
    for (const t of tarefas) {
      await db.tarefa.create({ data: { titulo: t.titulo.trim().slice(0, 200), responsavel: t.responsavel, prazo: prazoDe(t.prazo, agora), criadaPor: "gerente", recadoId: r.id } });
      criadas++;
    }
    if (tarefas.length) {
      const linhas = tarefas.map((t) => {
        const p = prazoDe(t.prazo, agora);
        return `• ${t.titulo} (${n[t.responsavel]}${p ? `, até ${diaSemanaBr(p)} às ${horaBr(p)}` : ""})`;
      });
      await falar(db, `Anotei ${tarefas.length === 1 ? "a tarefa" : "as tarefas"} do recado de ${r.autorNome}:\n${linhas.join("\n")}`);
      await db.diario.create({ data: { ator: "gerente", acao: `criou ${tarefas.length} ${tarefas.length === 1 ? "tarefa" : "tarefas"} a partir de um recado`, motivo: `Recado de ${r.autorNome}.` } });
    }
  }
  return { recados: novos.length, tarefas: criadas };
}

// ---------- Lembrete de prazos ----------

export async function lembrarPrazos(db: PrismaClient, agora: Date) {
  const em24h = new Date(agora.getTime() + 24 * 3600_000);
  const lista = await db.tarefa.findMany({
    where: { feita: false, prazo: { lte: em24h }, OR: [{ lembradaEm: null }, { lembradaEm: { lt: new Date(agora.getTime() - 20 * 3600_000) } }] },
    orderBy: { prazo: "asc" },
  });
  if (!lista.length) return 0;
  const n = await nomes(db);
  for (const papel of ["dono", "recepcao"] as Papel[]) {
    const minhas = lista.filter((t) => t.responsavel === papel);
    if (!minhas.length) continue;
    const linhas = minhas.map((t) => `• ${t.titulo} (${t.prazo! < agora ? "atrasada desde" : "até"} ${diaSemanaBr(t.prazo!)} às ${horaBr(t.prazo!)})`);
    await falar(db, `${n[papel]}, lembrete de prazo:\n${linhas.join("\n")}`, papel);
  }
  await db.tarefa.updateMany({ where: { id: { in: lista.map((t) => t.id) } }, data: { lembradaEm: agora } });
  await db.diario.create({ data: { ator: "gerente", acao: `lembrou ${lista.length} ${lista.length === 1 ? "prazo" : "prazos"} de tarefa` } });
  return lista.length;
}

// ---------- Resumo do dia ----------

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export async function montarResumo(db: PrismaClient, periodo: "manha" | "noite", agora: Date) {
  const hoje = dataLocal(agora);
  const inicio = new Date(`${hoje}T00:00:00-03:00`), fim = new Date(inicio.getTime() + 86400_000);
  const semanaPassada = (d: Date) => new Date(d.getTime() - 7 * 86400_000);
  const [aulas, acessosHoje, acessosSemana, atrasadas, pendentes, aprovadas, avisos, tarefas, n] = await Promise.all([
    db.aula.findMany({ where: { inicio: { gte: inicio, lt: fim } }, select: { nome: true, inicio: true, ocupadas: true, vagas: true } }),
    db.acesso.findMany({ where: { dataHora: { gte: inicio, lt: periodo === "noite" ? fim : agora }, liberado: true }, select: { contrato: true } }),
    db.acesso.findMany({ where: { dataHora: { gte: semanaPassada(inicio), lt: semanaPassada(periodo === "noite" ? fim : agora) }, liberado: true }, select: { contrato: true } }),
    db.mensalidade.findMany({ where: { AND: [mensalidadesQueContam(agora), { situacao: "atrasado" }] }, select: { valorCentavos: true, descricao: true } }),
    db.aprovacao.count({ where: { situacao: "pendente" } }),
    db.aprovacao.count({ where: { situacao: "aprovada" } }),
    db.aviso.findMany({ where: { resolvido: false, nivel: { in: ["aviso", "alerta"] } }, orderBy: { criadoEm: "desc" }, take: 6, select: { titulo: true } }),
    db.tarefa.findMany({ where: { feita: false }, orderBy: { prazo: { sort: "asc", nulls: "last" } }, take: 30 }),
    nomes(db),
  ]);
  const aulasArena = aulas.filter((a) => !ehJiuJitsu(a.nome));
  const atr = atrasadas.filter((m) => !ehJiuJitsu(m.descricao));
  const ent = acessosHoje.filter((a) => !ehJiuJitsu(a.contrato)).length;
  const entPassada = acessosSemana.filter((a) => !ehJiuJitsu(a.contrato)).length;
  const linhas: string[] = [];
  linhas.push(periodo === "manha" ? `Bom dia! Resumo de ${diaSemanaBr(agora)}.` : `Boa noite! Fechamento de ${diaSemanaBr(agora)}.`);
  if (periodo === "manha") {
    if (aulasArena.length) {
      const vagas = aulasArena.reduce((s, a) => s + Math.max(0, a.vagas - a.ocupadas), 0);
      linhas.push(`• Aulas hoje: ${aulasArena.length}, a primeira às ${horaBr(aulasArena.sort((a, b) => +a.inicio - +b.inicio)[0].inicio)}${vagas ? `, ${plural(vagas, "vaga livre", "vagas livres")} no total` : ""}.`);
    } else linhas.push("• Nenhuma aula de natação ou hidro na agenda de hoje (ou a agenda ainda não foi lida).");
  } else {
    linhas.push(`• Entradas hoje: ${ent} (mesmo dia da semana passada: ${entPassada}).`);
  }
  linhas.push(atr.length ? `• Mensalidades atrasadas: ${atr.length}, somando ${reais(atr.reduce((s, m) => s + m.valorCentavos, 0))}.` : "• Nenhuma mensalidade atrasada.");
  if (pendentes) linhas.push(`• ${plural(pendentes, "lembrete esperando aprovação", "lembretes esperando aprovação")} na tela Agentes.`);
  if (aprovadas) linhas.push(`• ${plural(aprovadas, "lembrete aprovado ainda não foi enviado", "lembretes aprovados ainda não foram enviados")}.`);
  if (avisos.length) linhas.push(`• Avisos abertos: ${avisos.map((a) => a.titulo).join("; ")}.`);
  for (const papel of ["dono", "recepcao"] as Papel[]) {
    const minhas = tarefas.filter((t) => t.responsavel === papel);
    if (!minhas.length) continue;
    const hojeOuAtras = minhas.filter((t) => t.prazo && t.prazo < fim);
    linhas.push(`• Tarefas de ${n[papel]}: ${minhas.length}${hojeOuAtras.length ? ` (${hojeOuAtras.length} para hoje ou atrasadas: ${hojeOuAtras.slice(0, 3).map((t) => t.titulo).join("; ")})` : ""}.`);
  }
  return linhas.join("\n");
}

export async function enviarResumo(db: PrismaClient, periodo: "manha" | "noite", agora: Date) {
  const texto = await montarResumo(db, periodo, agora);
  await falar(db, texto);
  await db.diario.create({ data: { ator: "gerente", acao: `enviou o resumo ${periodo === "manha" ? "da manhã" : "da noite"}` } });
  return texto;
}

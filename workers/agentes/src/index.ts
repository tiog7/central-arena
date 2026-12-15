import { prisma } from "@arena/db";
import { LEI_INICIAL, type Regra } from "@arena/lei";
import { ROTINAS, agenteDa, devidas, type Rotina } from "./agenda";
import { criarRedator, temCredencial } from "./ia";
import { rodarFinanceiro } from "./financeiro";
import { rodarOperacoes } from "./operacoes";
import { enviarResumo, lembrarPrazos, processarRecados } from "./gerente";
import { agendarPublicacoes, editarMateriais, escreverRoteiros, rodarPesquisa } from "./conteudo";

/**
 * Processo dos agentes: gestão (Gerente, Financeiro e Operações) e fábrica de conteúdo (Pesquisa, Produção e Publicação).
 * Confere a agenda a cada 30 segundos e roda o que estiver na hora. Se cair, o Docker reinicia
 * e ele retoma de onde parou (a última execução de cada rotina fica no banco).
 */

const log = (msg: string, e?: unknown) =>
  console.log(JSON.stringify({ hora: new Date().toISOString(), servico: "agentes", msg, erro: e ? String((e as Error)?.message ?? e) : undefined }));

const leiVigente = async (): Promise<Regra[]> => {
  const v = await prisma.leiVersao.findFirst({ orderBy: { versao: "desc" } });
  return (v?.regras as unknown as Regra[] | undefined) ?? LEI_INICIAL;
};

const redator = criarRedator(leiVigente, log);

async function rodar(r: Rotina, agora: Date, ultima: Date | undefined) {
  switch (r) {
    case "operacoes:rodada": return rodarOperacoes(prisma, agora);
    case "financeiro:rodada": return rodarFinanceiro(prisma, redator, agora);
    case "gerente:recados": return processarRecados(prisma, redator, ultima ?? new Date(agora.getTime() - 10 * 60_000), agora);
    case "gerente:prazos": return lembrarPrazos(prisma, agora);
    case "gerente:resumo-manha": return enviarResumo(prisma, "manha", agora);
    case "gerente:resumo-noite": return enviarResumo(prisma, "noite", agora);
    case "pesquisa:semanal": return rodarPesquisa(prisma, redator, agora);
    case "producao:roteiros": return escreverRoteiros(prisma, redator);
    case "producao:edicao": return editarMateriais(prisma, undefined, agora);
    case "publicacao:agenda": return agendarPublicacoes(prisma, agora);
  }
}

export async function ciclo(agora = new Date(), forcar = false) {
  const [execs, perms, leitura] = await Promise.all([
    prisma.execucao.findMany(),
    prisma.permissaoAgente.findMany(),
    prisma.leitura.findFirst({ where: { fonte: "mensalidades", ok: true }, orderBy: { fim: "desc" }, select: { fim: true } }),
  ]);
  const ultimas = Object.fromEntries(execs.map((e) => [e.chave, e.ultimaEm])) as Partial<Record<Rotina, Date>>;
  const lista = forcar ? ROTINAS.filter((r) => !r.startsWith("gerente:resumo")) : devidas({ ultimas, agora, leituraMensalidades: leitura?.fim ?? null });
  for (const r of lista) {
    const ativo = perms.find((p) => p.agenteId === agenteDa(r))?.ativo ?? true;
    if (!ativo) continue;
    try {
      const res = await rodar(r, agora, ultimas[r]);
      await prisma.execucao.upsert({ where: { chave: r }, update: { ultimaEm: agora, ok: true, erro: null }, create: { chave: r, ultimaEm: agora } });
      if (res) console.log(JSON.stringify({ hora: agora.toISOString(), servico: "agentes", rotina: r, resultado: res }));
    } catch (e) {
      log(`${r} falhou`, e);
      // Marca a tentativa para não ficar tentando sem parar; tenta de novo na próxima janela.
      await prisma.execucao.upsert({ where: { chave: r }, update: { ok: false, erro: String((e as Error)?.message ?? e).slice(0, 500) }, create: { chave: r, ultimaEm: new Date(0), ok: false, erro: String(e).slice(0, 500) } }).catch(() => undefined);
    }
  }
}

async function principal() {
  log(`agentes no ar${temCredencial() ? " com o Claude" : " sem chave do Claude (textos padrão)"}`);
  if (process.argv.includes("--uma-vez")) {
    await ciclo(new Date(), true);
    await prisma.$disconnect();
    return;
  }
  let parar = false;
  const sair = async () => { parar = true; log("desligando"); await prisma.$disconnect(); process.exit(0); };
  process.on("SIGTERM", sair);
  process.on("SIGINT", sair);
  while (!parar) {
    // sinal de vida: o servidor avisa o Fabiano se os agentes pararem por mais de 10 min
    await prisma.execucao.upsert({ where: { chave: "batimento:agentes" }, update: { ultimaEm: new Date(), ok: true }, create: { chave: "batimento:agentes", ultimaEm: new Date() } }).catch(() => undefined);
    try { await ciclo(); } catch (e) { log("ciclo falhou", e); }
    await new Promise((ok) => setTimeout(ok, 30_000));
  }
}

if (process.argv[1]?.endsWith("index.ts")) void principal();

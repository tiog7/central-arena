import { mensalidadesQueContam, prisma } from "@arena/db";
import { ehJiuJitsu } from "./aoVivo";

/**
 * Jogo da Arena, etapa 4: saúde das áreas, conquistas, nível e temporada do mês.
 * Só contagens e porcentagens: nenhum nome de aluno e nenhum valor em dinheiro
 * (Lei, regra 9). Os pontos continuam sendo do time.
 */

const dataSP = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d);
export const mesSP = (d: Date) => dataSP(d).slice(0, 7);
export const inicioDoMes = (mes: string) => new Date(`${mes}-01T00:00:00-03:00`);
export const mesSeguinte = (mes: string) => {
  const [a, m] = mes.split("-").map(Number);
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`;
};
export const mesAnterior = (mes: string) => {
  const [a, m] = mes.split("-").map(Number);
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
};
const NOME_MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const nomeDoMes = (mes: string) => NOME_MES[Number(mes.slice(5, 7)) - 1];

// ---------- Saúde ----------

export type IdBarra = "caixa" | "casa" | "despensa" | "vitrine";
export interface Barra { id: IdBarra; nome: string; pct: number | null; texto: string }

export interface FatosSaude {
  mensalidades: { situacao: string; vencimento: Date }[];
  aulas: { nome: string; inicio: Date; ocupadas: number; vagas: number }[];
  produtos: { quantidade: number; minimo: number }[];
  posts: { situacao: string; agendadoPara: Date }[];
}

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : null);
const de = (a: number, b: number, coisa: string) => `${a} de ${b} ${coisa}`;

/** As quatro barras de saúde da Arena. Função pura. */
export function saudeDaArena(f: FatosSaude, agora: Date): Barra[] {
  const mes = mesSP(agora);
  const noMes = (d: Date) => mesSP(d) === mes && +d <= +agora;

  const mens = f.mensalidades.filter((m) => m.situacao !== "outro" && noMes(m.vencimento));
  const pagas = mens.filter((m) => m.situacao === "recebido").length;

  const semana = f.aulas.filter((a) => !ehJiuJitsu(a.nome) && a.vagas > 0 && +a.inicio <= +agora && +a.inicio >= +agora - 7 * 86400_000);
  const ocup = semana.reduce((s, a) => s + Math.min(a.ocupadas, a.vagas), 0), vagas = semana.reduce((s, a) => s + a.vagas, 0);

  const acima = f.produtos.filter((p) => p.quantidade >= p.minimo).length;

  const posts = f.posts.filter((p) => p.situacao !== "cancelado" && noMes(p.agendadoPara));
  const publicados = posts.filter((p) => p.situacao === "publicado").length;

  return [
    { id: "caixa", nome: "Caixa", pct: pct(pagas, mens.length), texto: mens.length ? `${de(pagas, mens.length, mens.length === 1 ? "mensalidade" : "mensalidades")} do mês em dia.` : "Sem dados ainda." },
    { id: "casa", nome: "Casa cheia", pct: pct(ocup, vagas), texto: semana.length ? `Ocupação média de ${semana.length} ${semana.length === 1 ? "aula" : "aulas"} nos últimos 7 dias.` : "Sem dados ainda." },
    { id: "despensa", nome: "Despensa", pct: pct(acima, f.produtos.length), texto: f.produtos.length ? `${de(acima, f.produtos.length, "itens")} acima do mínimo.` : "Sem dados ainda." },
    { id: "vitrine", nome: "Vitrine", pct: pct(publicados, posts.length), texto: posts.length ? `${de(publicados, posts.length, "posts planejados")} publicados no mês.` : "Sem dados ainda." },
  ];
}

// ---------- Conquistas ----------

export interface FatosConquista {
  mes: string; dia: number;
  pontos: number; nivel: number; missoesConcluidas: number; sequencia: number;
  entradas7d: number; reelsPublicados: number;
  produtos: { total: number; baixo: number };
  mensalidadesNoMes: number; atrasadas7: number;
}

export interface ItemCatalogo { base: string; titulo: string; criterio: string; icone: string; porMes?: boolean; ok: (f: FatosConquista) => boolean }

/** Marcos reais. O critério aparece para quem ainda não ganhou; "como" é o critério no passado. */
export const CATALOGO: ItemCatalogo[] = [
  { base: "primeira-missao", titulo: "Primeira missão", criterio: "Concluir a primeira missão do dia.", icone: "estrela", ok: (f) => f.missoesConcluidas >= 1 },
  { base: "cem-pontos", titulo: "100 pontos", criterio: "A Arena somar 100 pontos.", icone: "moeda", ok: (f) => f.pontos >= 100 },
  { base: "nivel-5", titulo: "Nível 5", criterio: "A Arena chegar ao nível 5.", icone: "trofeu", ok: (f) => f.nivel >= 5 },
  { base: "fila-7", titulo: "Semana de fila zerada", criterio: "7 dias seguidos com a fila de aprovação zerada.", icone: "raio", ok: (f) => f.sequencia >= 7 },
  { base: "entradas-100", titulo: "Casa movimentada", criterio: "100 entradas liberadas em 7 dias.", icone: "porta", ok: (f) => f.entradas7d >= 100 },
  { base: "primeiro-reel", titulo: "Primeiro reel no ar", criterio: "Publicar o primeiro reel feito pela central.", icone: "claquete", ok: (f) => f.reelsPublicados >= 1 },
  { base: "despensa-cheia", titulo: "Despensa cheia", criterio: "Todos os itens do estoque acima do mínimo (vale uma vez por mês).", icone: "caixa", porMes: true, ok: (f) => f.produtos.total > 0 && f.produtos.baixo === 0 },
  { base: "sem-atraso-7", titulo: "Mês sem atraso longo", criterio: "Chegar ao dia 25 sem mensalidade de aluno ativo atrasada há mais de 7 dias (uma vez por mês).", icone: "escudo", porMes: true, ok: (f) => f.dia >= 25 && f.mensalidadesNoMes > 0 && f.atrasadas7 === 0 },
];

export const chaveDe = (c: ItemCatalogo, mes: string) => (c.porMes ? `${c.base}:${mes}` : c.base);

/** Conquistas que os fatos de agora garantem (a gravação ignora as que já existem). Função pura. */
export function avaliarConquistas(f: FatosConquista) {
  return CATALOGO.filter((c) => c.ok(f)).map((c) => ({
    chave: chaveDe(c, f.mes),
    titulo: c.porMes ? `${c.titulo} (${nomeDoMes(f.mes)})` : c.titulo,
    como: c.criterio,
    icone: c.icone,
  }));
}

// ---------- Temporada ----------

export interface Carta { id: string; titulo: string; valor: string; texto: string }

/** Cartas do mês, calculadas do banco. Só contagens. */
export async function cartasDoMes(mes: string): Promise<Carta[]> {
  const ini = inicioDoMes(mes), fim = inicioDoMes(mesSeguinte(mes));
  const no = { gte: ini, lt: fim };
  const [pontos, missoes, conquistas, acessos, posts, dias] = await Promise.all([
    prisma.pontosArena.findMany({ where: { criadoEm: no }, select: { pontos: true, criadoEm: true } }),
    prisma.missao.count({ where: { situacao: "concluida", concluidaEm: no } }),
    prisma.conquista.findMany({ where: { conquistadaEm: no }, select: { titulo: true }, orderBy: { conquistadaEm: "asc" } }),
    prisma.acesso.findMany({ where: { dataHora: no, liberado: true }, select: { contrato: true } }),
    prisma.post.count({ where: { situacao: "publicado", publicadoEm: no } }),
    prisma.diaArena.count({ where: { dia: { startsWith: mes }, filaZerada: true } }),
  ]);
  const total = pontos.reduce((s, p) => s + p.pontos, 0);
  const porDia = new Map<string, number>();
  for (const p of pontos) porDia.set(dataSP(p.criadoEm), (porDia.get(dataSP(p.criadoEm)) ?? 0) + p.pontos);
  const melhor = [...porDia.entries()].sort((a, b) => b[1] - a[1])[0];
  const entradas = acessos.filter((a) => !ehJiuJitsu(a.contrato)).length;
  const s = (n: number, um: string, v: string) => (n === 1 ? um : v);
  return [
    { id: "pontos", titulo: "Pontos do time", valor: String(total), texto: total ? `Somados por todo mundo, sem ranking.` : "Nenhum ponto ainda neste mês." },
    { id: "missoes", titulo: "Missões cumpridas", valor: String(missoes), texto: `${missoes} ${s(missoes, "missão concluída", "missões concluídas")} com a ação de verdade.` },
    { id: "conquistas", titulo: "Conquistas", valor: String(conquistas.length), texto: conquistas.length ? conquistas.map((c) => c.titulo).join(", ") + "." : "Nenhuma conquista nova neste mês." },
    { id: "entradas", titulo: "Entradas na Arena", valor: String(entradas), texto: `${entradas} ${s(entradas, "entrada liberada", "entradas liberadas")} na catraca.` },
    { id: "posts", titulo: "Posts no ar", valor: String(posts), texto: `${posts} ${s(posts, "post publicado", "posts publicados")}.` },
    { id: "fila", titulo: "Fila zerada", valor: String(dias), texto: `${dias} ${s(dias, "dia", "dias")} com a fila de aprovação zerada.` },
    { id: "melhor", titulo: "Melhor dia", valor: melhor ? melhor[0].split("-").reverse().slice(0, 2).join("/") : "–", texto: melhor ? `${melhor[1]} pontos num dia só.` : "Ainda sem pontos no mês." },
  ];
}

// ---------- Avaliação (roda junto com a sincronização das missões) ----------

const nivelDe = (pontos: number) => {
  let nivel = 1, precisa = 100, base = 0;
  while (pontos >= base + precisa) { base += precisa; nivel++; precisa += 50; }
  return nivel;
};

const diario = (acao: string, motivo: string, agora: Date, dados?: object) =>
  prisma.diario.create({ data: { ator: "gerente", acao, motivo, dados: dados ?? undefined, criadoEm: agora } });

/** Grava conquistas novas, anuncia nível novo e fecha a temporada do mês anterior. Devolve se algo mudou. */
export async function avaliarProgresso(agora: Date, sequenciaAtual: number): Promise<boolean> {
  const mes = mesSP(agora), dia = Number(dataSP(agora).slice(8, 10));
  const ini = inicioDoMes(mes);
  const [soma, concluidas, acessos, reels, produtos, mensNoMes, atrasadas7, existentes, cfgNivel] = await Promise.all([
    prisma.pontosArena.aggregate({ _sum: { pontos: true } }),
    prisma.missao.count({ where: { situacao: "concluida" } }),
    prisma.acesso.findMany({ where: { liberado: true, dataHora: { gte: new Date(+agora - 7 * 86400_000), lte: agora } }, select: { contrato: true } }),
    prisma.post.count({ where: { formato: "reel", situacao: "publicado" } }),
    prisma.produto.findMany({ select: { quantidade: true, minimo: true } }),
    prisma.mensalidade.count({ where: { AND: [mensalidadesQueContam(agora), { vencimento: { gte: ini, lte: agora }, situacao: { not: "outro" } }] } }),
    // Só alunos ativos: o que venceu há mais de 30 dias já não conta; aqui vale atraso acima de 7 dias.
    prisma.mensalidade.count({ where: { AND: [mensalidadesQueContam(agora), { situacao: { in: ["em_aberto", "atrasado"] }, vencimento: { lt: new Date(+agora - 7 * 86400_000) } }] } }),
    prisma.conquista.findMany({ select: { chave: true } }),
    prisma.configuracao.findUnique({ where: { chave: "jogo:nivel" } }),
  ]);
  const pontos = soma._sum.pontos ?? 0, nivel = nivelDe(pontos);
  const fatos: FatosConquista = {
    mes, dia, pontos, nivel, missoesConcluidas: concluidas, sequencia: sequenciaAtual,
    entradas7d: acessos.filter((a) => !ehJiuJitsu(a.contrato)).length, reelsPublicados: reels,
    produtos: { total: produtos.length, baixo: produtos.filter((p) => p.quantidade < p.minimo).length },
    mensalidadesNoMes: mensNoMes, atrasadas7,
  };
  let mudou = false;
  const ja = new Set(existentes.map((e) => e.chave));
  for (const c of avaliarConquistas(fatos)) {
    if (ja.has(c.chave)) continue;
    const criada = await prisma.conquista.create({ data: { ...c, conquistadaEm: agora } }).catch(() => null); // outra chamada pode ter criado
    if (!criada) continue;
    await diario(`a Arena ganhou a conquista: ${c.titulo}`, c.como, agora, { conquista: c.chave });
    mudou = true;
  }

  const anunciado = typeof cfgNivel?.valor === "number" ? cfgNivel.valor : 1;
  if (nivel > anunciado) {
    await prisma.configuracao.upsert({ where: { chave: "jogo:nivel" }, update: { valor: nivel }, create: { chave: "jogo:nivel", valor: nivel } });
    await diario(`a Arena chegou ao nível ${nivel}`, `${pontos} pontos do time.`, agora, { nivel });
    mudou = true;
  }

  // temporada: no primeiro sinal de um mês novo, guarda as cartas do anterior (se a Arena já jogava)
  const anterior = mesAnterior(mes);
  const jaTem = await prisma.temporada.findUnique({ where: { mes: anterior } });
  if (!jaTem) {
    const jogava = await prisma.pontosArena.count({ where: { criadoEm: { lt: ini } } }) + await prisma.missao.count({ where: { criadoEm: { lt: ini } } });
    if (jogava) {
      const cartas = await cartasDoMes(anterior);
      const nova = await prisma.temporada.create({ data: { mes: anterior, cartas: cartas as unknown as object, criadoEm: agora } }).catch(() => null);
      if (nova) {
        await diario(`apresentou a temporada de ${nomeDoMes(anterior)}`, cartas.map((c) => `${c.titulo}: ${c.valor}`).join(" · "), agora, { temporada: anterior });
        mudou = true;
      }
    }
  }
  return mudou;
}

/** Dados da tela de saúde (rota). */
export async function saudeAgora(agora: Date) {
  const mes = mesSP(agora), ini = inicioDoMes(mes);
  const [mensalidades, aulas, produtos, posts] = await Promise.all([
    prisma.mensalidade.findMany({ where: { AND: [mensalidadesQueContam(agora), { vencimento: { gte: ini, lte: agora } }] }, select: { situacao: true, vencimento: true } }),
    prisma.aula.findMany({ where: { inicio: { gte: new Date(+agora - 7 * 86400_000), lte: agora } }, select: { nome: true, inicio: true, ocupadas: true, vagas: true } }),
    prisma.produto.findMany({ select: { quantidade: true, minimo: true } }),
    prisma.post.findMany({ where: { agendadoPara: { gte: ini, lte: agora } }, select: { situacao: true, agendadoPara: true } }),
  ]);
  return saudeDaArena({ mensalidades, aulas, produtos, posts }, agora);
}

import * as z from "zod/v4";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mkdir } from "node:fs/promises";
import type { PrismaClient } from "@arena/db";
import { CONFIG_CONTEUDO_PADRAO, NOME_FORMATO, validarConfigConteudo, vagasDoCalendario, type ConfigConteudo, type Formato } from "@arena/lei";
import { dataLocal, diaSemanaBr, horaBr, semanaIso } from "./comum";
import type { Redator } from "./ia";
import { editarFoto, editarVideo, legendasDoRoteiro, planejarCortes, srtValido } from "./edicao";
import { legendasFaladas } from "./legendas";

/**
 * Fábrica de conteúdo (fase 6): Pesquisa, Produção e Publicação.
 * Nada é publicado no Instagram por aqui: na hora marcada, a Publicação avisa a equipe com o vídeo
 * e a legenda prontos. Publicar sozinho só depois da integração com o Instagram e com a liberação do Fabiano.
 * Regra 9 da Lei: nenhum dado de aluno entra nos pedidos ao Claude nem nos textos de post.
 */

/** Pasta dos vídeos, a mesma da API (no Docker, um volume compartilhado em /dados/videos). */
export const PASTA_VIDEOS = process.env.PASTA_VIDEOS ?? fileURLToPath(new URL("../../../dados/videos", import.meta.url));

export async function lerConfig(db: PrismaClient): Promise<ConfigConteudo> {
  const c = await db.configuracao.findUnique({ where: { chave: "conteudo" } });
  return validarConfigConteudo(c?.valor).config ?? CONFIG_CONTEUDO_PADRAO;
}

const falar = (db: PrismaClient, agente: "producao" | "publicacao" | "pesquisa", texto: string, para: "todos" | "dono" | "recepcao" = "todos") =>
  db.recado.create({ data: { autor: agente, autorNome: agente === "producao" ? "Produção" : agente === "publicacao" ? "Publicação" : "Pesquisa", para, texto } });

/** Sorteio com peso, mas repetível (mesma semana, mesma escolha). */
function escolherAssuntos(cfg: ConfigConteudo, n: number, semente: string): string[] {
  const roda = cfg.assuntos.flatMap((a) => Array(a.peso).fill(a.nome) as string[]);
  let h = 0;
  for (const c of semente) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    h = (h * 1103515245 + 12345) >>> 0;
    let a = roda[h % roda.length];
    // evita o mesmo assunto duas vezes seguidas
    if (out[out.length - 1] === a && cfg.assuntos.length > 1) a = roda[(h + Math.ceil(roda.length / 2)) % roda.length];
    out.push(a);
  }
  return out;
}

// ---------- Pesquisa de conteúdo (semanal) ----------

const EsquemaPautas = z.object({
  pautas: z.array(z.object({
    titulo: z.string(),
    formato: z.enum(["reel", "post"]),
    assunto: z.string(),
    ideia: z.string(),
    porque: z.string(),
    inspiracoes: z.array(z.object({ titulo: z.string(), url: z.string() })),
  })),
});

/** Pautas prontas para quando o Claude não estiver disponível. Tudo original, sem copiar ninguém. */
const BANCO: { assunto: string; titulo: string; formato: "reel" | "post"; ideia: string }[] = [
  { assunto: "Dicas de técnica de nado", titulo: "3 erros na respiração do crawl", formato: "reel", ideia: "Professor mostra na raia os 3 erros mais comuns ao respirar no crawl e como corrigir cada um, em cortes rápidos." },
  { assunto: "Dicas de técnica de nado", titulo: "Pernada de crawl: joelho ou quadril?", formato: "reel", ideia: "Comparação lado a lado da pernada errada (dobrando o joelho) e da certa (movimento do quadril)." },
  { assunto: "Dicas de técnica de nado", titulo: "Como virar na parede sem perder fôlego", formato: "reel", ideia: "Passo a passo simples da virada para quem nada há pouco tempo." },
  { assunto: "Dicas de técnica de nado", titulo: "Guia rápido: os 4 estilos em uma imagem", formato: "post", ideia: "Carrossel com crawl, costas, peito e borboleta, um cartão por estilo com a dica principal." },
  { assunto: "Hidroginástica e saúde", titulo: "Por que a água protege as articulações", formato: "reel", ideia: "Professora explica, dentro da piscina, como a flutuação reduz o impacto, com exercícios da aula." },
  { assunto: "Hidroginástica e saúde", titulo: "Um minuto da aula de hidro das 19h", formato: "reel", ideia: "Bastidor animado da turma de hidro (só quem autorizou aparecer), com a música da aula." },
  { assunto: "Hidroginástica e saúde", titulo: "Hidro ajuda no sono? O que sentimos na prática", formato: "post", ideia: "Post com depoimentos curtos (com autorização) e um convite para aula experimental." },
  { assunto: "Natação infantil", titulo: "Primeira aula: como preparar a criança", formato: "reel", ideia: "Dicas para os pais: o que levar, como conversar antes e o que esperar da primeira aula." },
  { assunto: "Natação infantil", titulo: "Brincadeiras que ensinam a flutuar", formato: "reel", ideia: "Professor mostra 3 brincadeiras da aula infantil que ensinam flutuação sem medo." },
  { assunto: "Bastidores da Arena", titulo: "Como cuidamos da água da piscina", formato: "reel", ideia: "Bastidor da limpeza e do controle da água: temperatura, cloro e filtragem, em linguagem simples." },
  { assunto: "Bastidores da Arena", titulo: "Um dia na recepção da Arena", formato: "reel", ideia: "Jaqueline mostra a rotina: chegada dos alunos, catraca, toucas e o cafezinho." },
  { assunto: "Segurança na água", titulo: "Regras da piscina que salvam vidas", formato: "post", ideia: "Carrossel com as regras da piscina da Arena e o porquê de cada uma." },
  { assunto: "Segurança na água", titulo: "O que fazer se sentir câimbra nadando", formato: "reel", ideia: "Orientação simples e segura de como agir na hora, sem orientação médica." },
  { assunto: "Conquistas dos alunos (com autorização)", titulo: "Ela aprendeu a nadar depois dos 50", formato: "reel", ideia: "História real de um aluno que autorizou, com antes e depois e a fala dele." },
];

export async function rodarPesquisa(db: PrismaClient, redator: Redator | null, agora: Date) {
  const semana = semanaIso(agora);
  if (await db.pauta.count({ where: { semana, criadaPor: "pesquisa" } })) return { novas: 0, comIa: false };
  const cfg = await lerConfig(db);
  const n = Math.max(2, cfg.porSemana.reel + cfg.porSemana.post + 1);
  const desde = new Date(agora.getTime() - 120 * 86400_000);
  const recentes = await db.pauta.findMany({ where: { criadoEm: { gte: desde }, situacao: { not: "recusada" } }, select: { titulo: true }, take: 80, orderBy: { criadoEm: "desc" } });
  const publicados = await db.post.findMany({ where: { situacao: "publicado" }, orderBy: { publicadoEm: "desc" }, take: 30, select: { tema: true, desempenho: true } });
  const recusadas = await db.pauta.findMany({ where: { situacao: "recusada", motivo: { not: null } }, orderBy: { atualizadoEm: "desc" }, take: 10, select: { titulo: true, motivo: true } });
  const assuntos = escolherAssuntos(cfg, n, semana);

  let pautas: z.infer<typeof EsquemaPautas>["pautas"] = [];
  let comIa = false;
  if (redator) {
    const res = await redator.pedir(
      "pesquisa",
      [
        `Semana ${semana}. Pesquise na web o que está funcionando agora em conteúdo de natação e hidroginástica, no Brasil e no mundo (reels, tendências, formatos e ganchos).`,
        `Sugira ${n} pautas originais para a Arena Petrovale, uma escola pequena de natação e hidroginástica. Distribuição de assuntos desta semana: ${assuntos.join("; ")}.`,
        `Formatos: ${cfg.porSemana.reel} reel(s) e ${cfg.porSemana.post} post(s) por semana; o resto pode ser reel.`,
        "Cada pauta precisa ser gravável com um celular na própria Arena, com professor ou equipe, em até 60 segundos.",
        "Use as referências só como inspiração de formato. Nunca copie vídeo, áudio, roteiro ou texto de terceiros, e cite a fonte em 'inspiracoes'.",
        "Não use nome nem imagem de aluno sem autorização; não prometa resultado de saúde; nada de orientação médica.",
        recentes.length ? `Já usados recentemente (não repita o assunto): ${recentes.map((r) => r.titulo).join(" | ")}` : "",
        publicados.length ? `Desempenho dos últimos posts: ${publicados.map((p) => `${p.tema}: ${JSON.stringify(p.desempenho ?? {})}`).join(" | ")}` : "",
        recusadas.length ? `Pautas que o Fabiano recusou e por quê: ${recusadas.map((r) => `${r.titulo} (${r.motivo})`).join(" | ")}` : "",
        "Em 'porque', explique em uma frase por que essa pauta deve funcionar agora.",
      ].filter(Boolean).join("\n"),
      EsquemaPautas,
      "Você é o agente de Pesquisa de conteúdo. Não fala com clientes e não publica nada.",
      { pesquisarNaWeb: true },
    );
    if (res?.pautas.length) { pautas = res.pautas.slice(0, n + 2); comIa = true; }
  }
  if (!pautas.length) {
    const usados = new Set(recentes.map((r) => r.titulo));
    for (const a of assuntos) {
      const opcao = BANCO.find((b) => b.assunto === a && !usados.has(b.titulo)) ?? BANCO.find((b) => !usados.has(b.titulo) && cfg.assuntos.some((x) => x.nome === b.assunto));
      if (opcao) { usados.add(opcao.titulo); pautas.push({ ...opcao, porque: "Assunto da sua lista de conteúdo que ainda não foi usado.", inspiracoes: [] }); }
      else pautas.push({ titulo: `${a}: 3 dicas rápidas`, assunto: a, formato: "reel", ideia: `Três dicas curtas sobre ${a.toLowerCase()}, gravadas na Arena.`, porque: "Assunto da sua lista de conteúdo.", inspiracoes: [] });
    }
  }
  for (const p of pautas) {
    await db.pauta.create({
      data: {
        titulo: p.titulo.slice(0, 120), formato: p.formato, assunto: p.assunto.slice(0, 80), ideia: p.ideia.slice(0, 1000), porque: p.porque.slice(0, 400),
        inspiracoes: p.inspiracoes.filter((i) => /^https?:\/\//.test(i.url)).slice(0, 4), semana, criadaPor: "pesquisa",
      },
    });
  }
  await db.diario.create({ data: { ator: "pesquisa", acao: `sugeriu ${pautas.length} pautas da semana`, motivo: comIa ? "Pesquisa semanal na web." : "Pesquisa semanal (lista própria, sem a IA)." } });
  await falar(db, "pesquisa", `Separei ${pautas.length} pautas para esta semana. Aprove as que quiser na tela Conteúdo e eu passo para a Produção.`, "dono");
  return { novas: pautas.length, comIa };
}

// ---------- Produção: roteiro ----------

const EsquemaRoteiro = z.object({
  gancho: z.string(),
  cenas: z.array(z.object({ mostrar: z.string(), fala: z.string(), segundos: z.number() })),
  legenda: z.string(),
  hashtags: z.array(z.string()),
  dicas: z.string(),
});
export type Roteiro = z.infer<typeof EsquemaRoteiro>;

export function roteiroPadrao(p: { titulo: string; ideia: string; formato: string }): Roteiro {
  return {
    gancho: `${p.titulo}: fica até o fim!`,
    cenas: [
      { mostrar: "Professor na borda da piscina, olhando para a câmera.", fala: `${p.titulo}. Olha só que simples.`, segundos: 4 },
      { mostrar: "Demonstração na água, de perto.", fala: p.ideia, segundos: 15 },
      { mostrar: "Aluno (com autorização) ou professor repetindo o movimento certo.", fala: "Viu a diferença? Faz assim na sua próxima aula.", segundos: 8 },
      { mostrar: "Fachada ou recepção da Arena.", fala: "Vem nadar com a gente na Arena Petrovale!", segundos: 4 },
    ],
    legenda: `${p.titulo} 💙\n\nSalva para lembrar na próxima aula e marca quem precisa ver!\n\nAula experimental: chama a gente no WhatsApp.`,
    hashtags: ["#natacao", "#hidroginastica", "#arenapetrovale", "#petropolis"],
    dicas: "Grave com o celular em pé, com luz natural e sem barulho de fundo. Pode gravar cada cena separada.",
  };
}

export const textoDoRoteiro = (titulo: string, r: Roteiro) => [
  `Roteiro: ${titulo}`,
  `Gancho: ${r.gancho}`,
  ...r.cenas.map((c, i) => `${i + 1}. (${c.segundos}s) Mostrar: ${c.mostrar}\n   Falar: "${c.fala}"`),
  `Dicas: ${r.dicas}`,
  "Quando gravar, mande o vídeo pela tela Conteúdo.",
].join("\n");

export async function escreverRoteiros(db: PrismaClient, redator: Redator | null) {
  // Pauta aprovada sem roteiro (ou que recebeu vídeo antes do roteiro sair).
  const lista = (await db.pauta.findMany({ where: { situacao: { in: ["aprovada", "gravando", "editando"] } }, orderBy: { atualizadoEm: "asc" }, take: 30 }))
    .filter((p) => !p.roteiro).slice(0, 3);
  const tom = (await db.itemBase.findMany({ where: { categoria: "tom_de_voz" } })).map((i) => `${i.titulo}: ${i.conteudo}`).join("\n");
  for (const p of lista) {
    let roteiro: Roteiro | null = null;
    if (redator) {
      roteiro = await redator.pedir(
        "producao",
        [
          `Escreva o roteiro de um ${NOME_FORMATO[p.formato as Formato] ?? p.formato} de até 45 segundos para a Arena Petrovale.`,
          `Pauta: ${p.titulo}\nIdeia: ${p.ideia}\nAssunto: ${p.assunto}`,
          "Gravação com celular, na própria Arena, pelo Fabiano e pela equipe. Cenas curtas, falas naturais em português do Brasil, gancho forte nos 2 primeiros segundos.",
          "As falas viram as legendas do vídeo, então escreva exatamente o que será dito.",
          "Sem nome de aluno, sem promessa de resultado de saúde, sem orientação médica. Legenda do post com chamada para aula experimental.",
          tom ? `Tom de voz da Arena: ${tom}` : "",
        ].filter(Boolean).join("\n"),
        EsquemaRoteiro,
        "Você é o agente de Produção. Não publica nada sozinho.",
      );
    }
    const r = roteiro && roteiro.cenas.length ? roteiro : roteiroPadrao(p);
    await db.pauta.update({ where: { id: p.id }, data: { roteiro: r, ...(p.situacao === "aprovada" ? { situacao: "gravando" } : {}) } });
    await falar(db, "producao", `Fabiano, roteiro pronto para gravar:\n\n${textoDoRoteiro(p.titulo, r)}`, "dono");
    await db.diario.create({ data: { ator: "producao", acao: `escreveu o roteiro de "${p.titulo}"`, motivo: "Pauta aprovada." } });
  }
  return lista.length;
}

// ---------- Produção: edição ----------

export async function editarMateriais(db: PrismaClient, pasta = PASTA_VIDEOS, agora = new Date()) {
  // edição interrompida (servidor reiniciou no meio): volta para a fila
  await db.material.updateMany({ where: { situacao: "editando", atualizadoEm: { lt: new Date(agora.getTime() - 30 * 60_000) } }, data: { situacao: "enviado" } });
  const m = await db.material.findFirst({ where: { situacao: "enviado" }, orderBy: { criadoEm: "asc" }, include: { pauta: true } });
  if (!m) return 0;
  await db.material.update({ where: { id: m.id }, data: { situacao: "editando", erro: null } });
  await mkdir(pasta, { recursive: true });
  const entrada = path.join(pasta, path.basename(m.original));
  let origemLegendas = "";
  try {
    if (m.tipo === "foto") {
      const saida = `${m.id}-editado.jpg`;
      await editarFoto(entrada, path.join(pasta, saida));
      await db.material.update({ where: { id: m.id }, data: { situacao: "pronto", editado: saida, capa: saida } });
    } else {
      const roteiro = m.pauta.roteiro as Roteiro | null;
      const maximo = m.pauta.formato === "story" ? 60 : 90;
      // legendas: as que a equipe editou > a fala transcrita pelo whisper > as falas do roteiro
      let srt = m.legendas && srtValido(m.legendas) ? m.legendas : null;
      let origem = srt ? "editadas pela equipe" : "";
      const saida = `${m.id}-editado.mp4`, capa = `${m.id}-capa.jpg`;
      if (!srt) {
        const plano = await planejarCortes(entrada, maximo);
        srt = plano.sonda.temAudio ? await legendasFaladas(entrada, plano.trechos) : null;
        if (srt) origem = "transcritas da fala (whisper)";
        else if (roteiro?.cenas.length) {
          srt = legendasDoRoteiro(roteiro.cenas.map((c) => c.fala), plano.duracao) || null;
          if (srt) origem = "tiradas do roteiro";
        }
      }
      origemLegendas = origem;
      const r = await editarVideo({ entrada, saida: path.join(pasta, saida), capa: path.join(pasta, capa), srt, titulo: m.pauta.titulo, maximo });
      await db.material.update({ where: { id: m.id }, data: { situacao: "pronto", editado: saida, capa, legendas: srt, duracaoSeg: r.duracao } });
    }
    await db.diario.create({ data: { ator: "producao", acao: `editou o ${m.tipo === "foto" ? "material" : "vídeo"} de "${m.pauta.titulo}"`, motivo: `Material enviado pela equipe.${origemLegendas ? ` Legendas ${origemLegendas}.` : ""}` } });
    await falar(db, "producao", `O ${m.tipo === "foto" ? "material" : "vídeo"} de "${m.pauta.titulo}" está editado. Confira a prévia na tela Conteúdo e aprove ou peça ajuste.`, "dono");
  } catch (e) {
    const erro = String((e as Error)?.message ?? e).split("\n").slice(-3).join(" ").slice(0, 400);
    await db.material.update({ where: { id: m.id }, data: { situacao: "erro", erro } });
    await db.diario.create({ data: { ator: "producao", acao: `não conseguiu editar o material de "${m.pauta.titulo}"`, motivo: erro } });
  }
  return 1;
}

// ---------- Publicação: calendário e avisos ----------

const chaveVaga = (formato: string, quando: Date) => `${formato}:${quando.toISOString()}`;

export async function agendarPublicacoes(db: PrismaClient, agora: Date) {
  const cfg = await lerConfig(db);
  const ate = new Date(agora.getTime() + 14 * 86400_000);
  const vagas = vagasDoCalendario(cfg, new Date(agora.getTime() + 30 * 60_000), ate);
  const existentes = await db.post.findMany({ where: { agendadoPara: { gte: agora, lte: ate }, situacao: { not: "cancelado" } } });
  const ocupadas = new Set(existentes.map((p) => chaveVaga(p.formato, p.agendadoPara)));
  const prontas = await db.pauta.findMany({
    where: { situacao: "pronta" }, orderBy: { atualizadoEm: "asc" },
    include: { materiais: { where: { situacao: "aprovado" }, orderBy: { atualizadoEm: "desc" }, take: 1 } },
  });
  let agendados = 0;
  const assuntosStory = escolherAssuntos(cfg, 32, `story:${semanaIso(agora)}`);
  for (const v of vagas) {
    if (ocupadas.has(chaveVaga(v.formato, v.quando))) continue;
    if (v.formato === "story") {
      const assunto = assuntosStory[agendados % assuntosStory.length];
      await db.post.create({ data: { formato: "story", tema: `Story do dia: ${assunto}`, assunto, legenda: "", agendadoPara: v.quando } });
      ocupadas.add(chaveVaga(v.formato, v.quando)); agendados++;
      continue;
    }
    const i = prontas.findIndex((p) => p.formato === v.formato || (v.formato === "reel" && p.formato === "story"));
    if (i < 0) continue;
    const p = prontas.splice(i, 1)[0];
    const r = p.roteiro as Roteiro | null;
    const legenda = r ? `${r.legenda}\n\n${r.hashtags.join(" ")}`.trim() : p.titulo;
    await db.post.create({ data: { pautaId: p.id, materialId: p.materiais[0]?.id ?? null, formato: v.formato, tema: p.titulo, assunto: p.assunto, legenda, agendadoPara: v.quando } });
    await db.pauta.update({ where: { id: p.id }, data: { situacao: "agendada" } });
    await db.diario.create({ data: { ator: "publicacao", acao: `agendou "${p.titulo}" para ${diaSemanaBr(v.quando)} ${dataLocal(v.quando).slice(8)}/${dataLocal(v.quando).slice(5, 7)} às ${horaBr(v.quando)}`, motivo: `Vaga de ${NOME_FORMATO[v.formato]} do calendário.` } });
    ocupadas.add(chaveVaga(v.formato, v.quando)); agendados++;
  }

  // Hora de postar: avisa a equipe (a publicação no Instagram é feita à mão até a integração).
  const daHora = await db.post.findMany({ where: { situacao: "agendado", agendadoPara: { lte: new Date(agora.getTime() + 15 * 60_000), gte: new Date(agora.getTime() - 6 * 3600_000) } }, orderBy: { agendadoPara: "asc" } });
  for (const p of daHora) {
    const texto = p.pautaId
      ? `Hora de postar o ${NOME_FORMATO[p.formato as Formato].toLowerCase()} "${p.tema}" (${horaBr(p.agendadoPara)}). Vídeo, capa e legenda estão prontos na tela Conteúdo, em Calendário. Depois de postar, marque "Publicado".`
      : `Hora do story (${horaBr(p.agendadoPara)}). Sugestão de assunto: ${p.assunto}. Depois de postar, marque "Publicado" na tela Conteúdo.`;
    await falar(db, "publicacao", texto, "todos");
    await db.post.update({ where: { id: p.id }, data: { situacao: "avisado" } });
  }
  if (daHora.length) await db.diario.create({ data: { ator: "publicacao", acao: `avisou a hora de ${daHora.length} ${daHora.length === 1 ? "post" : "posts"}` } });
  return { agendados, avisados: daHora.length };
}

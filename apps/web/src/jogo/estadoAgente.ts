/**
 * Estado ao vivo de cada agente e a fala curta que ele mostra no jogo.
 * Tudo vem da atividade real (execuções, aprovações pendentes, avisos). As falas usam só contagens:
 * nenhum nome de aluno aparece nelas.
 */
import type { Tom } from "../visual/componentes";
import { dataBr, hora } from "../tempoReal";

export type Agente = { id: string; nome: string; quandoEntra: string; faz: string; naoFaz: string; exigeAprovacao: boolean; ativo: boolean; soLeitura?: boolean };
export type Execucao = { chave: string; ultimaEm: string; ok: boolean; erro: string | null };
/** Só do Agente Next Fit: estado da leitura, última leitura de cada fonte e leituras certas de hoje (só contagens). */
export type EstadoNextFit = "lendo" | "de_olho" | "esperando_login" | "erro" | "parado";
export type LeituraFonte = { fonte: string; ultimaEm: string; ok: boolean; itens: number };
export type AtividadeNextFit = { estado: EstadoNextFit; certasHoje: number; fontes: LeituraFonte[] };
export type AtividadeAgente = { ultimaAcao: { acao: string; motivo: string | null; criadoEm: string } | null; pendentes: number; avisos: number; execucoes: Execucao[]; nextfit?: AtividadeNextFit };
export type Atividade = Record<string, AtividadeAgente>;

export const ehListaAgentes = (x: unknown): x is Agente[] => Array.isArray(x);
export const ehAtividade = (x: unknown): x is Atividade => !!x && typeof x === "object" && !Array.isArray(x);

/** Agentes que já trabalham. O Atendimento entra com a integração do WhatsApp e do Instagram. */
export const TRABALHANDO = new Set(["gerente", "financeiro", "operacoes", "pesquisa", "producao", "publicacao", "nextfit"]);

export const ROTULO_NEXTFIT: Record<EstadoNextFit, { texto: string; tom: Tom }> = {
  lendo: { texto: "Lendo o Next Fit", tom: "ok" },
  de_olho: { texto: "De olho no Next Fit", tom: "ok" },
  esperando_login: { texto: "Esperando login no Next Fit", tom: "aviso" },
  erro: { texto: "Com erro na última leitura", tom: "alerta" },
  parado: { texto: "Parado", tom: "alerta" },
};

export type EstadoVivo = "trabalhando" | "esperando" | "de_olho" | "dormindo" | "pausado" | "erro" | "futuro";

export const ROTULO_ESTADO: Record<EstadoVivo, { texto: string; tom: Tom }> = {
  trabalhando: { texto: "Trabalhando agora", tom: "ok" },
  esperando: { texto: "Esperando vocês", tom: "aviso" },
  de_olho: { texto: "De olho", tom: "ok" },
  dormindo: { texto: "Descansando", tom: "info" },
  pausado: { texto: "Pausado", tom: "aviso" },
  erro: { texto: "Com erro na última rodada", tom: "alerta" },
  futuro: { texto: "Chega numa próxima fase", tom: "info" },
};

const quando = (d: string) => `${dataBr(d) === dataBr(new Date()) ? "hoje" : dataBr(d)} às ${hora(d)}`;
const ultimaRodada = (at?: AtividadeAgente) => at?.execucoes.reduce<string | null>((m, e) => (!m || e.ultimaEm > m ? e.ultimaEm : m), null) ?? null;

/** Situação para a tela Agentes (modo painel), com o mesmo critério de antes. */
export function situacao(a: Agente, at: AtividadeAgente | undefined, agora = Date.now()): { tom: Tom; texto: string } {
  if (!TRABALHANDO.has(a.id)) return { tom: "info", texto: "Chega numa próxima fase" };
  if (a.id === "nextfit") return at?.nextfit ? ROTULO_NEXTFIT[at.nextfit.estado] : { tom: "aviso", texto: "Ainda não leu" };
  if (!a.ativo) return { tom: "aviso", texto: "Pausado" };
  if (at?.execucoes.some((e) => !e.ok)) return { tom: "alerta", texto: "Com erro na última rodada" };
  const ultima = ultimaRodada(at);
  if (!ultima) return { tom: "aviso", texto: "Ainda não rodou" };
  if (agora - new Date(ultima).getTime() > (a.id === "pesquisa" ? 8 * 86400_000 : 15 * 60_000)) return { tom: "alerta", texto: `Parado desde ${quando(ultima)}` };
  return { tom: "ok", texto: "Trabalhando" };
}

/** Estado do personagem: o que ele está fazendo agora, para o sprite e a fala. */
export function estadoVivo(a: Pick<Agente, "id" | "ativo">, at: AtividadeAgente | undefined, agora: Date, horaSP: number): EstadoVivo {
  if (!TRABALHANDO.has(a.id)) return "futuro";
  if (a.id === "nextfit") {
    const e = at?.nextfit?.estado;
    if (!e || e === "parado" || e === "erro") return "erro";
    if (e === "esperando_login") return "esperando";
    if (e === "lendo") return "trabalhando";
    return horaSP < 6 || horaSP >= 22 ? "dormindo" : "de_olho";
  }
  if (!a.ativo) return "pausado";
  if (at?.execucoes.some((e) => !e.ok)) return "erro";
  if ((at?.pendentes ?? 0) > 0) return "esperando";
  const ultima = ultimaRodada(at);
  if (ultima && +agora - +new Date(ultima) < 3 * 60_000) return "trabalhando";
  if (horaSP < 6 || horaSP >= 22) return "dormindo";
  const limite = a.id === "pesquisa" ? 8 * 86400_000 : 15 * 60_000;
  if (!ultima || +agora - +new Date(ultima) > limite) return "dormindo";
  return "de_olho";
}

const n = (q: number, um: string, varios: string) => `${q} ${q === 1 ? um : varios}`;

/** Fala curta do personagem (texto próprio, sempre com contagens e nunca com nomes de alunos). */
export function fala(id: string, estado: EstadoVivo, at?: AtividadeAgente): string {
  const p = at?.pendentes ?? 0, av = at?.avisos ?? 0;
  if (estado === "futuro") return "Chego junto com o WhatsApp e o Instagram.";
  if (id === "nextfit") {
    const nf = at?.nextfit;
    const emDia = nf?.fontes.filter((f) => f.ok).length ?? 0;
    if (!nf || nf.estado === "parado") return "Estou parado. O status.cmd no PC mostra o motivo.";
    if (nf.estado === "esperando_login") return "O Next Fit pediu login. Alguém roda o entrar-nextfit.cmd no PC?";
    if (nf.estado === "erro") return `${n(emDia, "leitura em dia", "leituras em dia")} de 4. Tropecei numa; o erro está na tela Agentes.`;
    if (estado === "dormindo") return `Arena fechada: leio a cada 30 min. ${n(nf.certasHoje, "leitura certa", "leituras certas")} hoje.`;
    return estado === "trabalhando" ? `Trazendo o Next Fit: ${emDia} de 4 leituras em dia.` : `De olho no Next Fit. ${n(nf.certasHoje, "leitura certa", "leituras certas")} hoje.`;
  }
  if (estado === "pausado") return "Estou pausado. Quem pode me ligar de novo é o Fabiano.";
  if (estado === "erro") return "Tropecei na última rodada. O erro está na tela Agentes.";
  if (estado === "dormindo") return id === "pesquisa" ? "Descansando. A próxima pesquisa sai na segunda." : "Zzz… descansando até a próxima rodada.";
  switch (id) {
    case "gerente":
      return estado === "trabalhando" ? "Organizando o dia da Arena." : av ? `Tem ${n(av, "aviso aberto", "avisos abertos")} comigo.` : "Tudo em ordem. Deixei as missões no mural.";
    case "financeiro":
      return p ? `Deixei ${n(p, "lembrete", "lembretes")} para vocês aprovarem.` : estado === "trabalhando" ? "Conferindo vencimentos." : "Mensalidades conferidas. Nada esperando.";
    case "operacoes":
      return p ? `${n(p, "pedido", "pedidos")} esperando aprovação.` : av ? `${n(av, "aviso", "avisos")} de manutenção em aberto.` : estado === "trabalhando" ? "Conferindo estoque e leituras." : "Estoque e leituras sob controle.";
    case "pesquisa":
      return p ? `${n(p, "pauta nova", "pautas novas")} para vocês escolherem.` : estado === "trabalhando" ? "Garimpando ideias de pauta." : "Pautas da semana entregues.";
    case "producao":
      return p ? `${n(p, "vídeo", "vídeos")} pronto${p === 1 ? "" : "s"} para aprovar.` : estado === "trabalhando" ? "Editando vídeos e legendas." : "Esperando material gravado.";
    case "publicacao":
      return p ? `${n(p, "post", "posts")} esperando aprovação.` : estado === "trabalhando" ? "Montando o calendário de posts." : "Calendário em dia.";
    default:
      return "De olho na Arena.";
  }
}

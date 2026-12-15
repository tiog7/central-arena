/**
 * As salas do mapa da Arena: onde ficam no piso isométrico, que tela do app abrem e
 * o que mostram. Tudo aqui é contagem; nenhum nome de aluno chega ao mapa.
 */
export type Mundo = {
  agora: string;
  naAgua: number;
  esperando: number;
  turma: { nome: string; ocupadas: number; vagas: number } | null;
  entradasRecentes: number;
  negadosRecentes: number;
  estoque: { total: number; baixo: number };
  financeiro: { pendentes: number; aprovados: number };
  avisos: number;
  conteudo: { gravando: number; videos: number; postsHoje: number };
  tarefas: number;
  missoes: number;
  leituraOk: boolean;
};

export const ehMundo = (x: unknown): x is Mundo =>
  !!x && typeof x === "object" && typeof (x as Mundo).naAgua === "number" && !!(x as Mundo).estoque && !!(x as Mundo).financeiro;

export type IdSala = "piscina" | "recepcao" | "vestiario" | "almoxarifado" | "financeiro" | "estudio" | "equipe" | "mural";
export type Tom = "calmo" | "atencao" | "ativo";

export interface Sala {
  id: IdSala;
  nome: string;
  pagina: string; // hash da tela que a sala abre
  icone: string;
  /** Retângulo no piso, em ladrilhos (x desce para a direita, y desce para a esquerda). */
  x0: number; x1: number; y0: number; y1: number;
  piso: string;
  parede: string;
}

export const SALAS: Sala[] = [
  { id: "estudio", nome: "Estúdio", pagina: "conteudo", icone: "conteudo", x0: 0, x1: 6, y0: 0, y1: 4, piso: "#5b5f7a", parede: "#c9c3e6" },
  { id: "equipe", nome: "Sala da equipe", pagina: "recados", icone: "recados", x0: 0, x1: 6, y0: 4, y1: 8, piso: "#b98a5e", parede: "#f0dcc0" },
  { id: "piscina", nome: "Piscina", pagina: "piscina", icone: "piscina", x0: 6, x1: 16, y0: 0, y1: 8, piso: "#d8c6a2", parede: "#e7e9ec" },
  { id: "almoxarifado", nome: "Almoxarifado", pagina: "estoque", icone: "estoque", x0: 16, x1: 21, y0: 0, y1: 4, piso: "#8f9aa6", parede: "#d5dbe2" },
  { id: "vestiario", nome: "Vestiário", pagina: "missoes", icone: "alerta", x0: 16, x1: 21, y0: 4, y1: 8, piso: "#9fd2d8", parede: "#e3f3f5" },
  { id: "financeiro", nome: "Financeiro", pagina: "mensalidades", icone: "mensalidades", x0: 0, x1: 6, y0: 8, y1: 13, piso: "#7fa37a", parede: "#dcebd6" },
  { id: "recepcao", nome: "Recepção", pagina: "acessos", icone: "acessos", x0: 6, x1: 16, y0: 8, y1: 13, piso: "#e9dcc4", parede: "#f4efe6" },
  { id: "mural", nome: "Mural de missões", pagina: "missoes", icone: "missoes", x0: 16, x1: 21, y0: 8, y1: 13, piso: "#86b85f", parede: "#d9efc6" },
];

export const FX = 21;
export const FY = 13;

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** O que cada sala diz, em texto. O mesmo texto vai no selo do mapa, no cartão da lista e para o leitor de tela. */
export function estadoDaSala(id: IdSala, m: Mundo | null): { selo: string; detalhe: string; tom: Tom } {
  if (!m) return { selo: "…", detalhe: "Carregando.", tom: "calmo" };
  switch (id) {
    case "piscina":
      return m.naAgua > 0
        ? { selo: plural(m.naAgua, "na água", "na água"), detalhe: m.turma ? `${m.turma.nome}: ${m.turma.ocupadas} de ${m.turma.vagas} vagas.` : "Aula em andamento.", tom: "ativo" }
        : { selo: "Água livre", detalhe: "Nenhuma aula agora.", tom: "calmo" };
    case "recepcao": {
      const partes = [m.esperando ? plural(m.esperando, "pessoa esperando", "pessoas esperando") : "Ninguém esperando"];
      if (m.entradasRecentes) partes.push(`${plural(m.entradasRecentes, "entrada", "entradas")} nos últimos 15 min`);
      if (m.negadosRecentes) partes.push(`${plural(m.negadosRecentes, "acesso negado", "acessos negados")}`);
      return { selo: m.negadosRecentes ? `${m.negadosRecentes} negado${m.negadosRecentes > 1 ? "s" : ""}` : m.esperando ? `${m.esperando} na fila` : "Tranquila", detalhe: partes.join(". ") + ".", tom: m.negadosRecentes ? "atencao" : m.esperando ? "ativo" : "calmo" };
    }
    case "vestiario":
      return m.avisos
        ? { selo: plural(m.avisos, "aviso", "avisos"), detalhe: `${plural(m.avisos, "aviso aberto", "avisos abertos")} da Operações.`, tom: "atencao" }
        : { selo: "Em ordem", detalhe: "Nenhum aviso de manutenção.", tom: "calmo" };
    case "almoxarifado":
      return m.estoque.baixo
        ? { selo: `${m.estoque.baixo} em falta`, detalhe: `${m.estoque.baixo} de ${m.estoque.total} itens abaixo do mínimo.`, tom: "atencao" }
        : { selo: "Prateleiras cheias", detalhe: m.estoque.total ? `${m.estoque.total} itens, todos acima do mínimo.` : "Sem itens cadastrados.", tom: "calmo" };
    case "financeiro":
      return m.financeiro.pendentes
        ? { selo: `${m.financeiro.pendentes} p/ aprovar`, detalhe: `${plural(m.financeiro.pendentes, "mensagem esperando", "mensagens esperando")} aprovação.`, tom: "atencao" }
        : { selo: "Fila zerada", detalhe: m.financeiro.aprovados ? `${plural(m.financeiro.aprovados, "aprovada pronta", "aprovadas prontas")} para enviar.` : "Nada esperando aprovação.", tom: "calmo" };
    case "estudio":
      if (m.conteudo.gravando) return { selo: "REC", detalhe: `${plural(m.conteudo.gravando, "pauta", "pautas")} para gravar.`, tom: "ativo" };
      return m.conteudo.videos
        ? { selo: plural(m.conteudo.videos, "vídeo", "vídeos"), detalhe: `${plural(m.conteudo.videos, "vídeo", "vídeos")} na produção. ${m.conteudo.postsHoje ? `${plural(m.conteudo.postsHoje, "post", "posts")} hoje.` : ""}`.trim(), tom: "ativo" }
        : { selo: "Quieto", detalhe: m.conteudo.postsHoje ? `${plural(m.conteudo.postsHoje, "post", "posts")} hoje.` : "Nada em produção.", tom: "calmo" };
    case "equipe":
      return m.tarefas
        ? { selo: plural(m.tarefas, "tarefa", "tarefas"), detalhe: `${plural(m.tarefas, "tarefa aberta", "tarefas abertas")} no quadro.`, tom: "ativo" }
        : { selo: "Quadro limpo", detalhe: "Nenhuma tarefa aberta.", tom: "calmo" };
    case "mural":
      return m.missoes
        ? { selo: plural(m.missoes, "missão", "missões"), detalhe: `${plural(m.missoes, "missão aberta", "missões abertas")} para a Arena.`, tom: "ativo" }
        : { selo: "Tudo feito", detalhe: "Nenhuma missão aberta.", tom: "calmo" };
  }
}

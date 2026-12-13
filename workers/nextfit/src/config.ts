/**
 * Tudo que depende das telas do Next Fit fica neste arquivo.
 * Se o Next Fit mudar, ajuste aqui e rode os testes.
 *
 * Mapeado em 12/12/2026 no app.nextfit.com.br (login da Arena):
 *  - Agenda        /agenda             -> api/Agenda/ListarView (semana atual, com "X / Y" por aula)
 *  - Mensalidades  /financeiro/receber -> api/Receber/Listar (mês atual por vencimento)
 *  - Estoque       /produtos           -> api do produto (tabela com quantidade em estoque)
 */
export const NEXTFIT_APP = "https://app.nextfit.com.br";

export type Fonte = "aulas" | "mensalidades" | "estoque";

export interface Rota {
  fonte: Fonte;
  pagina: string;
  /** Trecho da URL da resposta JSON que o próprio Next Fit carrega nessa tela. */
  resposta: RegExp;
  /** Quantas páginas da lista seguir no máximo (proteção contra laço infinito). */
  maxPaginas: number;
}

export const ROTAS: Rota[] = [
  { fonte: "aulas", pagina: "/agenda", resposta: /api\.nextfit\.com\.br\/api\/Agenda\/ListarView/i, maxPaginas: 10 },
  { fonte: "mensalidades", pagina: "/financeiro/receber/", resposta: /api\.nextfit\.com\.br\/api\/Receber\/Listar\?/i, maxPaginas: 30 },
  { fonte: "estoque", pagina: "/produtos", resposta: /api\.nextfit\.com\.br\/api\/Produto[^?]*\/?Listar/i, maxPaginas: 10 },
];

export const SELETORES = {
  /** Campo de senha na tela de login (indica que a sessão expirou). */
  campoSenha: 'input[type="password"]',
  campoEmail: 'input[type="email"], input[name*="mail" i], input[name*="usuario" i], input[type="text"]',
  /** Nome acessível do botão "próxima página" do paginador das listas. */
  proximaPagina: /pr[oó]xima|next page/i,
};

/** Fuso da Arena. O Brasil não tem horário de verão desde 2019. */
export const FUSO_OFFSET = "-03:00";

/** Horário de funcionamento usado para decidir a frequência de leitura. */
export const FUNCIONAMENTO = { abre: 6, fecha: 22 }; // horas locais

export const INTERVALOS = {
  abertoMin: 4, // a cada 4 minutos com a Arena aberta
  fechadoMin: 30, // a cada 30 minutos fora do horário
  maxTentativas: 3,
};

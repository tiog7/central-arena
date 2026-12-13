/**
 * Tudo que depende das telas do Next Fit fica neste arquivo.
 * Se o Next Fit mudar, ajuste aqui e rode os testes.
 *
 * Mapeado em 12/12/2026 no app.nextfit.com.br (login da Arena):
 *  - Agenda        /agenda                 -> api/Agenda/ListarView (semana atual, com "X / Y" por aula)
 *  - Acessos       /relatorio/acessos      -> api/v2/RelCliente/RecuperarAcessosContrato
 *                  (Relatórios > Clientes > Acessos; filtro "Data inicial" no formato dd/mm/aaaa hh:mm + botão "Aplicar")
 *  - Mensalidades  /financeiro/receber     -> api/Receber/Listar (filtro "Data inicial" + "Aplicar")
 *  - Estoque       /produtos               -> api do produto (tabela com quantidade em estoque)
 */
export const NEXTFIT_APP = "https://app.nextfit.com.br";

export type Fonte = "aulas" | "acessos" | "mensalidades" | "estoque";

export interface Rota {
  fonte: Fonte;
  pagina: string;
  /** Trecho da URL da resposta JSON que o próprio Next Fit carrega nessa tela. */
  resposta: RegExp;
  /** Quantas páginas da lista seguir no máximo (proteção contra laço infinito). */
  maxPaginas: number;
  /** Filtros da tela (campo pelo rótulo + valor) aplicados antes de ler. Só mudam a tela do robô, nunca os dados. */
  filtros?: (agora: Date) => { rotulo: string; valor: string }[];
  /** Minutos entre leituras com a Arena aberta (fechada, usa INTERVALOS.fechadoMin). */
  intervaloMin: number;
}

/** Contas a receber com vencimento antes desta data são ignoradas (pedido do Fabiano em 12/12/2026). */
export const MENSALIDADES_DESDE = process.env.MENSALIDADES_DESDE ?? "2026-11-01";

/** Data no horário da Arena como dd/mm/aaaa. */
export function dataBr(d: Date): string {
  const local = new Date(d.getTime() - 3 * 3600_000);
  const dd = String(local.getUTCDate()).padStart(2, "0");
  const mm = String(local.getUTCMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${local.getUTCFullYear()}`;
}

const isoParaBr = (iso: string) => iso.split("-").reverse().join("/");

export const ROTAS: Rota[] = [
  { fonte: "aulas", pagina: "/agenda", resposta: /api\.nextfit\.com\.br\/api\/Agenda\/ListarView/i, maxPaginas: 10, intervaloMin: 4 },
  {
    fonte: "acessos",
    pagina: "/relatorio/acessos?categoria=cliente",
    resposta: /api\.nextfit\.com\.br\/api\/v2\/RelCliente\/RecuperarAcessosContrato/i,
    maxPaginas: 40,
    filtros: (agora) => [{ rotulo: "Data inicial", valor: `${dataBr(agora)} 00:00` }],
    intervaloMin: 4,
  },
  {
    fonte: "mensalidades",
    pagina: "/financeiro/receber/",
    resposta: /api\.nextfit\.com\.br\/api\/Receber\/Listar\?/i,
    maxPaginas: 40,
    filtros: () => [{ rotulo: "Data inicial", valor: isoParaBr(MENSALIDADES_DESDE) }],
    intervaloMin: 30,
  },
  { fonte: "estoque", pagina: "/produtos", resposta: /api\.nextfit\.com\.br\/api\/Produto[^?]*\/?Listar/i, maxPaginas: 10, intervaloMin: 30 },
];

export const SELETORES = {
  /** Campo de senha na tela de login (indica que a sessão expirou). */
  campoSenha: 'input[type="password"]',
  campoEmail: 'input[type="email"], input[name*="mail" i], input[name*="usuario" i], input[type="text"]',
  /** Nome acessível do botão "próxima página" do paginador das listas. */
  proximaPagina: /pr[oó]xima|next page/i,
  /** Verificação de robô na tela de login (Cloudflare Turnstile ou captcha): só uma pessoa passa por ela. */
  verificacao: 'iframe[src*="challenges.cloudflare.com"], iframe[src*="captcha" i], .cf-turnstile, [class*="turnstile" i], [class*="captcha" i]',
  /** Botão que aplica os filtros de data. */
  aplicar: /^aplicar$/i,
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

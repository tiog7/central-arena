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

export type Fonte = "aulas" | "acessos" | "mensalidades" | "estoque" | "clientes" | "turmas" | "indicadores" | "caixa" | "caixas" | "operacional" | "vendas";

export interface Rota {
  fonte: Fonte;
  pagina: string;
  /** Trecho da URL da resposta JSON que o próprio Next Fit carrega nessa tela. */
  resposta: RegExp;
  /** Quantas páginas da lista seguir no máximo (proteção contra laço infinito). */
  maxPaginas: number;
  /**
   * Ajusta a consulta GET que a tela faz (só o período pedido), em vez de mexer nos filtros da tela.
   * Continua sendo só consulta: muda o que o robô pede para ver, nunca os dados.
   */
  ajustarUrl?: (url: URL, agora: Date) => void;
  /** Filtros da tela (campo pelo rótulo + valor) aplicados antes de ler. Só mudam a tela do robô, nunca os dados. */
  filtros?: (agora: Date) => { rotulo: string; valor: string }[];
  /** Sempre lê a tela (sem repetir a consulta anterior): o endereço muda sozinho, como o caixa aberto da vez. */
  semConsulta?: boolean;
  /** Guarda junto de cada resposta a URL que a trouxe (quando várias consultas diferentes casam com a rota). */
  marcarUrl?: boolean;
  /** Minutos entre leituras com a Arena aberta (pode ser fração: 0.5 = 30 s). Fechada, usa INTERVALOS.fechadoMin. */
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

/** Troca, no parâmetro "filter" do Next Fit, o período de DataVencimento. Se o formato não for o esperado, não mexe. */
export function ajustarPeriodo(url: URL, desde: Date, ate: Date) {
  const bruto = url.searchParams.get("filter");
  if (!bruto) return;
  let f: { property?: string; operator?: string; value?: unknown }[];
  try { f = JSON.parse(bruto); } catch { return; }
  if (!Array.isArray(f)) return;
  for (const c of f) {
    if (c?.property !== "DataVencimento") continue;
    if (c.operator === "greaterOrEqual") c.value = desde.toISOString();
    if (c.operator === "lessOrEqual") c.value = ate.toISOString();
  }
  url.searchParams.set("filter", JSON.stringify(f));
}

export const ROTAS: Rota[] = [
  { fonte: "aulas", pagina: "/agenda", resposta: /api\.nextfit\.com\.br\/api\/Agenda\/ListarView/i, maxPaginas: 10, intervaloMin: 1 },
  {
    fonte: "acessos",
    pagina: "/relatorio/acessos?categoria=cliente",
    resposta: /api\.nextfit\.com\.br\/api\/v2\/RelCliente\/RecuperarAcessosContrato/i,
    maxPaginas: 40,
    filtros: (agora) => [{ rotulo: "Data inicial", valor: `${dataBr(agora)} 00:00` }],
    intervaloMin: 0.5,
  },
  {
    fonte: "mensalidades",
    pagina: "/financeiro/receber/",
    resposta: /api\.nextfit\.com\.br\/api\/Receber\/Listar(\?|$)/i,
    maxPaginas: 40,
    // A tela abre no mês atual. Em vez do botão "Aplicar" (coberto por outra camada), a consulta já sai pedindo
    // os vencimentos desde MENSALIDADES_DESDE até 2 meses à frente, tudo numa página só (sem clicar no paginador).
    ajustarUrl: (url, agora) => {
      ajustarPeriodo(url, new Date(`${MENSALIDADES_DESDE}T03:00:00.000Z`), new Date(agora.getTime() + 62 * 86_400_000));
      if (url.searchParams.has("limit")) url.searchParams.set("limit", "1000");
    },
    intervaloMin: 15,
  },
  {
    // Lista de clientes: só a situação (ativo, bloqueado, inativo), para a Central considerar só quem está ativo.
    fonte: "clientes",
    pagina: "/cliente/lista",
    resposta: /api\.nextfit\.com\.br\/api\/Cliente\/RecuperarPesquisaGeral/i,
    maxPaginas: 1,
    ajustarUrl: (url) => { if (url.searchParams.has("limit")) url.searchParams.set("limit", "2000"); },
    intervaloMin: 60,
  },
  {
    // Grade de horários: lotação de cada turma fixa da semana (alunos ativos por horário).
    fonte: "turmas",
    pagina: "/ocupacao",
    resposta: /api\.nextfit\.com\.br\/api\/GradeHorario\/ListarOcupacao/i,
    maxPaginas: 1,
    ajustarUrl: (url) => { if (url.searchParams.has("limit")) url.searchParams.set("limit", "500"); },
    intervaloMin: 60,
  },
  {
    // Painel gerencial: indicadores prontos do Next Fit (evasão, renovação, clientes em risco, ticket médio, receita, vendas).
    // A tela abre no último mês fechado. São números da academia inteira (o Next Fit não separa por modalidade aqui).
    fonte: "indicadores",
    pagina: "/dashboardgerencial",
    resposta: /api\.nextfit\.com\.br\/api\/Indicador(Pessoa|Venda|Receita)\/RecuperarIndicador/i,
    maxPaginas: 1,
    marcarUrl: true,
    intervaloMin: 360,
  },
  {
    // Caixa aberto da recepção (Financeiro > Caixa): resumo por forma de pagamento e todos os lançamentos. Só leitura.
    // A tela abre direto no caixa aberto (/financeiro/caixa/<id>); por isso sempre lê a tela, e não a consulta anterior.
    fonte: "caixa",
    pagina: "/financeiro/caixa",
    resposta: /api\.nextfit\.com\.br\/api\/(caixa\?|CaixaMovimento\/Listar|Caixa\/RecuperarResumoCaixa)/i,
    maxPaginas: 1,
    marcarUrl: true,
    semConsulta: true,
    ajustarUrl: (url) => { if (/CaixaMovimento/i.test(url.pathname)) url.searchParams.set("limit", "500"); },
    intervaloMin: 5,
  },
  {
    // Histórico de caixas (abertos e fechados): quem abriu e fechou, entradas, saídas e o troco deixado na gaveta.
    fonte: "caixas",
    pagina: "/financeiro/caixa",
    resposta: /api\.nextfit\.com\.br\/api\/caixa\?/i,
    maxPaginas: 1,
    marcarUrl: true,
    ajustarUrl: (url) => { url.searchParams.set("filter", "[]"); url.searchParams.set("limit", "60"); },
    intervaloMin: 60,
  },
  {
    // Painel operacional: avaliações vencidas, ocupação das grades, aniversariantes (só a contagem),
    // planos a vencer e planos encerrados por motivo (cancelamentos). Mesma leitura dos indicadores.
    fonte: "operacional",
    pagina: "/dashboardoperacional",
    resposta: /api\.nextfit\.com\.br\/api\/Indicador(Pessoa|Contrato|Agenda)\/RecuperarIndicador(es)?(Totalizador(AvaliacoesFisicasVencidas|TaxaOcupacaoGrades)|Dados(ProximosAniversariantes|ContratosVencer|ContratosEncerrados))/i,
    maxPaginas: 1,
    marcarUrl: true,
    intervaloMin: 360,
  },
  {
    // Vendas do mês (Financeiro > Vendas): o que foi vendido, para quem, por quanto e com qual desconto.
    fonte: "vendas",
    pagina: "/financeiro/venda",
    resposta: /api\.nextfit\.com\.br\/api\/Venda\/RecuperarListarView/i,
    maxPaginas: 1,
    ajustarUrl: (url) => { url.searchParams.set("limit", "500"); },
    intervaloMin: 30,
  },
  { fonte: "estoque", pagina: "/produtos", resposta: /api\.nextfit\.com\.br\/api\/(Item\/RecuperarListaView|Produto[^?]*\/?Listar)/i, maxPaginas: 10, intervaloMin: 15 },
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
  abertoMin: 4, // espera máxima depois de falhas com a Arena aberta
  fechadoMin: 30, // a cada 30 minutos fora do horário
  maxTentativas: 3,
  /** Depois de erros seguidos: 1, 2, 4 e 8 minutos. */
  maxEsperaFalhaMin: 8,
  /** Com a consulta repetida (sem abrir a tela), a tela é lida de novo de tempos em tempos para renovar o modelo. */
  telaCadaMin: 15,
  /** Mesmo sem mudança, registra uma leitura a cada 10 min (a Central mostra "última leitura"). */
  registrarSemMudancaMin: 5,
  /** Se o Next Fit pedir calma (HTTP 429): nenhuma fonte abaixo de 1 min, depois de 4 min, por 1 hora. */
  lentidaoMin: [1, 4],
  lentidaoDuraMin: 60,
};

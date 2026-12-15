import { FUSO_OFFSET, MENSALIDADES_DESDE } from "./config";

/**
 * Converte o JSON que o Next Fit manda para a tela no formato da Central.
 * É tolerante: procura cada campo por vários nomes possíveis, ignorando maiúsculas.
 * Um registro sem os campos essenciais é descartado (e contado), nunca inventado.
 */

type Obj = Record<string, unknown>;

export interface AulaLida { nextfitId: string; nome: string; inicio: Date; fim: Date; ocupadas: number; vagas: number; professor: string | null }
export interface TurmaLida { nextfitId: string; turma: string; diaSemana: number; inicio: string; fim: string; limite: number | null; matriculados: number; professor: string | null }
export interface ClienteLido { nextfitId: string; nome: string; situacao: "ativo" | "bloqueado" | "inativo" }
export interface MensalidadeLida { nextfitId: string; clienteNome: string; clienteNextfitId: string | null; descricao: string | null; vencimento: Date; valorCentavos: number; recebidoCentavos: number; recebidoEm: Date | null; situacao: "recebido" | "em_aberto" | "atrasado" }
export interface AcessoLido { nextfitId: string; clienteNome: string; dataHora: Date; liberado: boolean; contrato: string | null }
export interface ProdutoLido { nextfitId: string; descricao: string; quantidade: number; precoCentavos: number | null }
/** descartados = registros que não puderam ser entendidos; ignorados = fora do período pedido (normal). */
export interface Resultado<T> { itens: T[]; descartados: number; ignorados?: number }

/** Acha a lista de registros dentro da resposta, seja ela uma lista ou um envelope. */
export function extrairLista(json: unknown): Obj[] {
  if (Array.isArray(json)) return json.filter((x): x is Obj => !!x && typeof x === "object");
  if (json && typeof json === "object") {
    const o = json as Obj;
    for (const k of Object.keys(o)) {
      if (/^(content|data|items|itens|lista|result|registros|value)$/i.test(k)) {
        const l = extrairLista(o[k]);
        if (l.length) return l;
      }
    }
    for (const v of Object.values(o)) if (Array.isArray(v) && v.some((x) => x && typeof x === "object")) return extrairLista(v);
  }
  return [];
}

/** Lê um campo por caminhos possíveis ("Cliente.Nome"), sem diferenciar maiúsculas. */
export function pegar(o: Obj, caminhos: string[]): unknown {
  for (const caminho of caminhos) {
    let atual: unknown = o;
    for (const parte of caminho.split(".")) {
      if (!atual || typeof atual !== "object") { atual = undefined; break; }
      const chave = Object.keys(atual as Obj).find((k) => k.toLowerCase() === parte.toLowerCase());
      atual = chave === undefined ? undefined : (atual as Obj)[chave];
    }
    if (atual !== undefined && atual !== null && atual !== "") return atual;
  }
  return undefined;
}

export function texto(v: unknown): string | null {
  if (typeof v === "string") return v.trim() || null;
  if (typeof v === "number") return String(v);
  return null;
}

export function numero(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const limpo = v.replace(/[R$\s]/g, "");
    const n = Number(/,\d{1,2}$/.test(limpo) ? limpo.replace(/\./g, "").replace(",", ".") : limpo);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export const centavos = (v: unknown) => { const n = numero(v); return n === null ? null : Math.round(n * 100); };

/** Aceita ISO (com ou sem fuso) e dd/mm/aaaa [hh:mm]. Sem fuso = horário da Arena. */
export function data(v: unknown): Date | null {
  if (v instanceof Date) return isNaN(+v) ? null : v;
  if (typeof v !== "string" || !v.trim()) return null;
  const s = v.trim();
  const br = s.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
  if (br) {
    const [, d, m, a, h = "00", mi = "00", se = "00"] = br;
    return new Date(`${a}-${m}-${d}T${h}:${mi}:${se}${FUSO_OFFSET}`);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return new Date(`${s}T00:00:00${FUSO_OFFSET}`);
  const temFuso = /(Z|[+-]\d{2}:?\d{2})$/.test(s);
  const d = new Date(temFuso ? s : `${s}${FUSO_OFFSET}`);
  return isNaN(+d) ? null : d;
}

function id(o: Obj): string | null {
  return texto(pegar(o, ["Id", "Codigo", "CodigoAgenda", "IdAgenda", "CodigoContratoClienteAcesso", "Guid"]));
}

export function normalizarAulas(json: unknown): Resultado<AulaLida> {
  const itens: AulaLida[] = [];
  let descartados = 0;
  for (const o of extrairLista(json)) {
    const nextfitId = id(o);
    const nome = texto(pegar(o, ["Descricao", "Nome", "NomeAtividade", "Atividade.Descricao", "Atividade.Nome", "Modalidade.Descricao", "Titulo"]));
    const inicio = data(pegar(o, ["DataHoraInicio", "DataInicial", "DataInicio", "Inicio", "Start", "DataHoraInicial"]));
    const fim = data(pegar(o, ["DataHoraFim", "DataFinal", "DataFim", "Fim", "End", "DataHoraFinal"]));
    const ocupadas = numero(pegar(o, ["QtdeAlunos", "QtdeParticipantes", "QuantidadeParticipantes", "QtdeOcupada", "Ocupadas", "QtdeAgendados", "TotalParticipantes"]));
    const vagas = numero(pegar(o, ["LimiteAlunos", "Capacidade", "QtdeVagas", "Vagas", "Limite", "QtdeMaxima", "LimiteParticipantes"]));
    if (!nextfitId || !nome || !inicio || !fim || ocupadas === null || vagas === null) { descartados++; continue; }
    const professor = texto(pegar(o, ["Professor.Nome", "NomeProfessor", "Instrutor.Nome", "NomeInstrutor", "Professor"]));
    itens.push({ nextfitId, nome, inicio, fim, ocupadas, vagas, professor });
  }
  return { itens, descartados };
}

export function normalizarMensalidades(json: unknown, agora = new Date(), desde = MENSALIDADES_DESDE): Resultado<MensalidadeLida> {
  const itens: MensalidadeLida[] = [];
  let descartados = 0;
  let ignorados = 0;
  const corte = data(desde);
  for (const o of extrairLista(json)) {
    const nextfitId = id(o);
    const clienteNome = texto(pegar(o, ["Cliente.Nome", "NomeCliente", "Pessoa.Nome", "ClienteNome", "Sacado"]));
    const vencimento = data(pegar(o, ["DataVencimento", "Vencimento"]));
    const valorCentavos = centavos(pegar(o, ["Valor", "ValorTotal", "ValorParcela"]));
    if (!nextfitId || !clienteNome || !vencimento || valorCentavos === null) { descartados++; continue; }
    if (corte && vencimento.getTime() < corte.getTime()) { ignorados++; continue; }
    const recebidoCentavos = centavos(pegar(o, ["ValorRecebido", "ValorPago", "Recebido"])) ?? 0;
    const recebidoEm = data(pegar(o, ["DataRecebimento", "DataPagamento", "Recebimento"]));
    // A situação é calculada pelos valores, não pelo código interno do Next Fit.
    const situacao = recebidoCentavos >= valorCentavos && valorCentavos > 0 ? "recebido" : vencimento.getTime() < inicioDoDia(agora).getTime() ? "atrasado" : "em_aberto";
    const clienteNextfitId = texto(pegar(o, ["CodigoCliente", "Cliente.Id", "ClienteId"]));
    itens.push({ nextfitId, clienteNome, clienteNextfitId, descricao: texto(pegar(o, ["Descricao", "Historico"])), vencimento, valorCentavos, recebidoCentavos, recebidoEm, situacao });
  }
  return { itens, descartados, ignorados };
}

/** Situação do cliente no Next Fit (ClienteParametro.Status): 1 ativo, 2 bloqueado, 3 inativo; "Inativo: true" também vale. */
export function normalizarClientes(json: unknown): Resultado<ClienteLido> {
  const itens: ClienteLido[] = [];
  let descartados = 0;
  for (const o of extrairLista(json)) {
    const nextfitId = id(o);
    const nome = texto(pegar(o, ["Nome", "NomeCliente"]));
    const status = numero(pegar(o, ["ClienteParametro.Status", "Status"]));
    const inativo = pegar(o, ["Inativo"]) === true;
    if (!nextfitId || !nome || (status === null && !inativo)) { descartados++; continue; }
    const situacao = inativo || status === 3 ? "inativo" : status === 2 ? "bloqueado" : status === 1 ? "ativo" : null;
    if (!situacao) { descartados++; continue; }
    itens.push({ nextfitId, nome, situacao });
  }
  return { itens, descartados };
}

const hhmm = (v: unknown) => { const m = typeof v === "string" ? v.match(/(\d{1,2}):(\d{2})/) : null; return m ? `${m[1].padStart(2, "0")}:${m[2]}` : null; };

/** Grade de horários (Ocupação): cada horário de cada turma, com limite e alunos ativos. Jiu-jítsu fica fora. */
export function normalizarTurmas(json: unknown): Resultado<TurmaLida> {
  const itens: TurmaLida[] = [];
  let descartados = 0, ignorados = 0;
  for (const o of extrairLista(json)) {
    const nextfitId = texto(pegar(o, ["CodigoGradeHorarioItem", "Id"]));
    const turma = texto(pegar(o, ["Descricao", "Nome"]));
    const dia = numero(pegar(o, ["DiaDaSemana"]));
    const inicio = hhmm(pegar(o, ["HorarioInicial"])), fim = hhmm(pegar(o, ["HorarioFinal"]));
    const matriculados = numero(pegar(o, ["QtdeAlunos"]));
    if (!nextfitId || !turma || dia === null || dia < 0 || dia > 6 || !inicio || !fim || matriculados === null) { descartados++; continue; }
    if (/jiu|jitsu|bjj/i.test(turma)) { ignorados++; continue; }
    const limite = pegar(o, ["TemLimiteAlunos"]) === false ? null : numero(pegar(o, ["LimiteAlunos"]));
    itens.push({ nextfitId, turma, diaSemana: dia, inicio, fim, limite: limite && limite > 0 ? limite : null, matriculados, professor: texto(pegar(o, ["NomeInstrutor"])) });
  }
  return { itens, descartados, ignorados };
}

/** Um número do painel gerencial do Next Fit, de um mês (competência "AAAA-MM"). */
export interface IndicadorLido { chave: string; competencia: string; valor: number }
/** Chaves fixas. Os motivos de encerramento viram "encerrado:<motivo>". */
export type ChaveIndicador = "evasao" | "renovacao" | "em_risco" | "tempo_medio_meses" | "ticket_medio" | "receita" | "vendas"
  | "avaliacoes_vencidas" | "ocupacao_grades" | "aniversariantes" | "contratos_a_vencer";

/** Totalizadores (um número do mês) e séries (um número por mês) que valem a pena. Custo de aquisição vem zerado: fica fora. */
const TOTALIZADORES: Record<string, { chave: ChaveIndicador; campo: "Valor" | "ValorEmPercentual" }> = {
  TotalizadorEvasao: { chave: "evasao", campo: "ValorEmPercentual" },
  TotalizadorTaxaRenovacao: { chave: "renovacao", campo: "ValorEmPercentual" },
  TotalizadorClientesEmRisco: { chave: "em_risco", campo: "Valor" },
  TotalizadorTempoMedioVidaEmMeses: { chave: "tempo_medio_meses", campo: "Valor" },
  TotalizadorAvaliacoesFisicasVencidas: { chave: "avaliacoes_vencidas", campo: "Valor" },
  TotalizadorTaxaOcupacaoGrades: { chave: "ocupacao_grades", campo: "ValorEmPercentual" },
};
const SERIES: Record<string, ChaveIndicador> = { DadosTicketMedio: "ticket_medio", DadosReceita: "receita", DadosVenda: "vendas" };

/** "30/11/2026" -> "2026-11"; ISO -> "AAAA-MM" no horário da Arena. */
function competencia(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const br = v.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (br) return `${br[3]}-${br[2]}`;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  const local = new Date(d.getTime() - 3 * 3600_000);
  return `${local.getUTCFullYear()}-${String(local.getUTCMonth() + 1).padStart(2, "0")}`;
}

/**
 * Indicadores do painel gerencial. Cada resposta chega como { url, corpo }: o nome do indicador está na URL.
 * São números da academia inteira, sem nome de aluno.
 */
export function normalizarIndicadores(json: unknown): Resultado<IndicadorLido> {
  const itens: IndicadorLido[] = [];
  let descartados = 0, ignorados = 0;
  const r = json as { url?: unknown; corpo?: { Content?: Record<string, unknown> } } | null;
  const url = typeof r?.url === "string" ? r.url : "";
  const nome = url.match(/RecuperarIndicador(\w+)/)?.[1];
  const conteudo = r?.corpo?.Content;
  if (!nome || !conteudo) return { itens, descartados: 1 };
  const tot = TOTALIZADORES[nome], serie = SERIES[nome];
  const mesDaUrl = () => competencia(new URL(url).searchParams.get("CompetenciaStr"));
  if (nome === "esDadosProximosAniversariantes" || nome === "DadosProximosAniversariantes") {
    // só a contagem: nomes e telefones não saem do Next Fit
    const mes = mesDaUrl(), dados = conteudo.Dados;
    if (!mes || !Array.isArray(dados)) return { itens, descartados: 1 };
    itens.push({ chave: "aniversariantes", competencia: mes, valor: dados.length });
  } else if (nome === "DadosContratosVencer") {
    const mes = mesDaUrl(), total = numero(conteudo.Total) ?? (Array.isArray(conteudo.Dados) ? conteudo.Dados.length : null);
    if (!mes || total === null) return { itens, descartados: 1 };
    itens.push({ chave: "contratos_a_vencer", competencia: mes, valor: total });
  } else if (nome === "DadosContratosEncerrados") {
    // planos encerrados no mês, por motivo ("Automático" = venceu e não renovou)
    const mes = mesDaUrl();
    if (!mes || !Array.isArray(conteudo.Dados)) return { itens, descartados: 1 };
    for (const o of conteudo.Dados as Obj[]) {
      const motivo = texto(o.Descricao), qtd = numero(o.Qtde);
      if (!motivo || qtd === null) { descartados++; continue; }
      itens.push({ chave: `encerrado:${motivo.slice(0, 60)}`, competencia: mes, valor: qtd });
    }
  } else if (tot) {
    const mes = competencia(new URL(url).searchParams.get("CompetenciaStr"));
    const t = conteudo.Totalizador as Record<string, unknown> | undefined;
    const valor = numero(t?.[tot.campo]);
    if (!mes || valor === null) return { itens, descartados: 1 };
    itens.push({ chave: tot.chave, competencia: mes, valor });
  } else if (serie) {
    const vistos = new Set<string>();
    for (const o of Array.isArray(conteudo.Dados) ? conteudo.Dados : []) {
      const x = o as Record<string, unknown>;
      // Ticket médio vem duas vezes por mês (dois modos de ver); fica o primeiro.
      if (x.TipoVisualizacao !== undefined && x.TipoVisualizacao !== 1) continue;
      const mes = competencia(x.Competencia), valor = numero(x.ValorTotal ?? x.Valor);
      if (!mes || valor === null) { descartados++; continue; }
      if (vistos.has(mes)) continue;
      vistos.add(mes);
      itens.push({ chave: serie, competencia: mes, valor });
    }
  } else ignorados++;
  return { itens, descartados, ignorados };
}

/** Formas de pagamento do caixa do Next Fit (conferidas com o resumo do caixa em 15/12/2026). */
export const FORMAS: Record<number, FormaPagamento> = { 1: "credito", 2: "debito", 3: "dinheiro", 10: "pix" };
export type FormaPagamento = "dinheiro" | "pix" | "debito" | "credito" | "cheque" | "outro";
const TIPOS: Record<number, "entrada" | "saida" | "abertura"> = { 1: "entrada", 2: "saida", 3: "abertura" };

export type CaixaLido =
  | { tipo: "sessao"; nextfitId: string; abertura: Date; fechamento?: Date | null; aberto: boolean; abertoPor?: string | null; fechadoPor?: string | null;
      saldoInicialDinheiro?: number; entradasCentavos: number; saidasCentavos: number; trocoCentavos?: number | null; saldoDinheiroCentavos?: number;
      porForma?: Record<FormaPagamento, number> }
  | { tipo: "movimento"; nextfitId: string; caixaNextfitId: string; dataHora: Date; tipoMov: "entrada" | "saida" | "abertura" | "outro";
      forma: FormaPagamento; valorCentavos: number; origem: number; codigoOrigem: string | null };

/**
 * Caixa da recepção: cada resposta chega como { url, corpo }. Lista de caixas, resumo do caixa aberto ou lançamentos.
 * Nenhum nome de aluno vem daqui: quem pagou sai da mensalidade ligada (codigoOrigem).
 */
export function normalizarCaixa(json: unknown): Resultado<CaixaLido> {
  const itens: CaixaLido[] = [];
  let descartados = 0;
  const r = json as { url?: unknown; corpo?: unknown } | null;
  const url = typeof r?.url === "string" ? r.url : "";
  const corpo = r?.corpo as { Content?: unknown } | undefined;
  if (!url || !corpo) return { itens, descartados: 1 };
  const reais = (v: unknown) => centavos(v) ?? 0;
  if (/RecuperarResumoCaixa/i.test(url)) {
    const c = corpo.Content as Obj | undefined;
    const res = (c?.Resumo ?? {}) as Obj;
    const id = texto(c?.Id), abertura = data(c?.DataAbertura);
    if (!id || !abertura) return { itens, descartados: 1 };
    itens.push({
      tipo: "sessao", nextfitId: id, abertura, aberto: c?.Status === 1, abertoPor: texto(pegar(c!, ["UsuarioAbertura.Nome"])),
      saldoInicialDinheiro: reais(res.SaldoInicialEmDinheiro), entradasCentavos: reais(res.ValorTotalEntrada), saidasCentavos: reais(res.ValorTotalSaida),
      saldoDinheiroCentavos: reais(res.SaldoEmDinheiro),
      porForma: { dinheiro: reais(res.ValorEntradaDinheiro), pix: reais(res.ValorEntradaDepositoBancario), debito: reais(res.ValorEntradaCartaoDebito),
        credito: reais(res.ValorEntradaCartaoCredito), cheque: reais(res.ValorEntradaCheque), outro: 0 },
    });
    return { itens, descartados };
  }
  if (/CaixaMovimento/i.test(url)) {
    let caixa: string | null = null;
    try { caixa = texto((JSON.parse(new URL(url).searchParams.get("filter") ?? "[]") as Obj[]).find((f) => f.property === "CodigoCaixa")?.value); } catch { caixa = null; }
    for (const o of extrairLista(corpo)) {
      const id = texto(o.Id), quando = data(o.DataHora), valor = centavos(o.Valor), origem = numero(o.Origem);
      if (!id || !caixa || !quando || valor === null || origem === null) { descartados++; continue; }
      itens.push({ tipo: "movimento", nextfitId: id, caixaNextfitId: caixa, dataHora: quando, tipoMov: TIPOS[numero(o.Tipo) ?? -1] ?? "outro",
        forma: FORMAS[numero(o.MetodoPagamento) ?? -1] ?? "outro", valorCentavos: valor, origem, codigoOrigem: texto(o.CodigoOrigem) });
    }
    return { itens, descartados };
  }
  // lista de caixas
  for (const o of extrairLista(corpo)) {
    const id = texto(o.Id), abertura = data(o.DataAbertura);
    if (!id || !abertura) { descartados++; continue; }
    const status = numero(o.Status);
    itens.push({ tipo: "sessao", nextfitId: id, abertura, fechamento: data(o.DataFechamento), aberto: status === 1,
      abertoPor: texto(pegar(o, ["UsuarioAbertura.Nome"])), fechadoPor: texto(pegar(o, ["UsuarioFechamento.Nome"])),
      entradasCentavos: reais(pegar(o, ["Resumo.ValorTotalEntrada"])), saidasCentavos: reais(pegar(o, ["Resumo.ValorTotalSaida"])),
      trocoCentavos: status === 1 ? null : centavos(o.Troco) });
  }
  return { itens, descartados };
}

export interface VendaLida { nextfitId: string; data: Date; descricao: string; clienteNome: string | null; consultor: string | null; descontoCentavos: number; totalCentavos: number; status: number; recorrente: boolean }

/** Vendas do mês. Jiu-jítsu fica fora. O desconto soma o comum e o VIP. */
export function normalizarVendas(json: unknown): Resultado<VendaLida> {
  const itens: VendaLida[] = [];
  let descartados = 0, ignorados = 0;
  for (const o of extrairLista(json)) {
    const nextfitId = texto(o.Id), quando = data(o.Data), descricao = texto(o.Descricao), total = centavos(o.ValorTotal), status = numero(o.Status);
    if (!nextfitId || !quando || !descricao || total === null || status === null) { descartados++; continue; }
    if (/jiu|jitsu|bjj/i.test(descricao)) { ignorados++; continue; }
    itens.push({ nextfitId, data: quando, descricao, clienteNome: texto(pegar(o, ["Cliente.Nome"])), consultor: texto(pegar(o, ["Consultor.Nome"])),
      descontoCentavos: (centavos(o.ValorDesconto) ?? 0) + (centavos(o.ValorDescontoVip) ?? 0), totalCentavos: total, status, recorrente: o.Recorrente === true });
  }
  return { itens, descartados, ignorados };
}

export function normalizarAcessos(json: unknown): Resultado<AcessoLido> {
  const itens: AcessoLido[] = [];
  let descartados = 0;
  for (const o of extrairLista(json)) {
    const nextfitId = id(o);
    const clienteNome = texto(pegar(o, ["Cliente.Nome", "NomeCliente", "ClienteNome", "Pessoa.Nome", "Descricao", "Nome"])) ?? "Não informado";
    const dataHora = data(pegar(o, ["DataHora", "DataHoraAcesso", "DataAcesso", "Data", "DataHoraEntrada", "Entrada"]));
    const liberadoBruto = pegar(o, ["Liberado", "AcessoLiberado", "Permitido", "Sucesso"]);
    const negadoBruto = pegar(o, ["Negado", "AcessoNegado", "Bloqueado"]);
    const liberado = typeof liberadoBruto === "boolean" ? liberadoBruto : typeof negadoBruto === "boolean" ? !negadoBruto : null;
    if (!nextfitId || !dataHora || liberado === null) { descartados++; continue; }
    const contrato = texto(pegar(o, ["Contrato.Descricao", "DescricaoContrato", "Contrato", "Plano"]));
    itens.push({ nextfitId, clienteNome, dataHora, liberado, contrato });
  }
  return { itens, descartados };
}

export function normalizarEstoque(json: unknown): Resultado<ProdutoLido> {
  const itens: ProdutoLido[] = [];
  let descartados = 0;
  for (const o of extrairLista(json)) {
    const nextfitId = id(o);
    const descricao = texto(pegar(o, ["Descricao", "Nome"]));
    const quantidade = numero(pegar(o, ["ItemParametro.QtdeEmEstoque", "QtdeEmEstoque", "QuantidadeEstoque", "QtdeEstoque", "Estoque", "SaldoEstoque", "Quantidade", "Qtde"]));
    if (!nextfitId || !descricao || quantidade === null) { descartados++; continue; }
    itens.push({ nextfitId, descricao, quantidade: Math.round(quantidade), precoCentavos: centavos(pegar(o, ["Preco", "PrecoVenda", "Valor", "ValorVenda"])) });
  }
  return { itens, descartados };
}

/** Meia-noite de hoje no horário da Arena. */
export function inicioDoDia(agora: Date): Date {
  const local = new Date(agora.getTime() - 3 * 3600_000);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) + 3 * 3600_000);
}

/** Descreve só a forma do JSON (chaves e tipos), sem valores: seguro para logs. */
export function forma(v: unknown, prof = 0): unknown {
  if (Array.isArray(v)) return v.length ? [forma(v[0], prof + 1)] : [];
  if (v && typeof v === "object" && prof < 4) return Object.fromEntries(Object.entries(v as Obj).map(([k, x]) => [k, forma(x, prof + 1)]));
  return v === null ? "null" : typeof v;
}

import { describe, expect, it } from "vitest";
import { data, extrairLista, forma, inicioDoDia, normalizarAcessos, normalizarAulas, normalizarClientes, normalizarTurmas, normalizarIndicadores, normalizarCaixa, normalizarVendas, normalizarEstoque, normalizarMensalidades, numero, pegar } from "../src/normalizar";
import { ajustarPeriodo, dataBr } from "../src/config";

// Dados inventados, no formato que o Next Fit costuma usar. Nenhum dado real de aluno.
describe("leitura tolerante", () => {
  it("acha a lista dentro de envelopes", () => {
    expect(extrairLista([{ a: 1 }])).toHaveLength(1);
    expect(extrairLista({ Content: [{ a: 1 }, { a: 2 }], Total: 2 })).toHaveLength(2);
    expect(extrairLista({ resultado: { qualquer: [{ a: 1 }] } })).toEqual([]);
    expect(extrairLista({ Itens: [{ a: 1 }] })).toHaveLength(1);
    expect(extrairLista(null)).toEqual([]);
  });

  it("pega campos aninhados sem diferenciar maiúsculas", () => {
    expect(pegar({ cliente: { NOME: "Ana" } }, ["Cliente.Nome"])).toBe("Ana");
    expect(pegar({ x: "" , y: 2 }, ["X", "Y"])).toBe(2);
  });

  it("entende números em reais", () => {
    expect(numero("R$ 1.234,56")).toBe(1234.56);
    expect(numero("120.5")).toBe(120.5);
    expect(numero("abc")).toBeNull();
  });

  it("entende datas brasileiras e ISO no fuso da Arena", () => {
    expect(data("14/12/2026 19:15")!.toISOString()).toBe("2026-12-14T22:15:00.000Z");
    expect(data("2026-12-14T19:15:00")!.toISOString()).toBe("2026-12-14T22:15:00.000Z");
    expect(data("2026-12-14T22:15:00Z")!.toISOString()).toBe("2026-12-14T22:15:00.000Z");
    expect(data("2026-12-14")!.toISOString()).toBe("2026-12-14T03:00:00.000Z");
    expect(data("ontem")).toBeNull();
  });

  it("calcula a meia-noite no horário da Arena", () => {
    expect(inicioDoDia(new Date("2026-12-13T01:00:00Z")).toISOString()).toBe("2026-12-12T03:00:00.000Z");
  });

  it("descreve a forma sem valores", () => {
    expect(forma({ Nome: "Ana", Itens: [{ Valor: 1 }] })).toEqual({ Nome: "string", Itens: [{ Valor: "number" }] });
  });
});

describe("aulas", () => {
  it("lê aulas e descarta registros incompletos", () => {
    const r = normalizarAulas({ Content: [
      { Id: 10, Descricao: "Hidroginástica", DataInicio: "2026-12-14T07:00:00", DataFim: "2026-12-14T07:50:00", QtdeParticipantes: 12, Capacidade: 40, Professor: { Nome: "Prof. Exemplo" } },
      { Id: 11, Descricao: "Natação Infantil", DataInicio: "2026-12-14T09:00:00" },
    ] });
    expect(r.descartados).toBe(1);
    expect(r.itens[0]).toMatchObject({ nextfitId: "10", nome: "Hidroginástica", ocupadas: 12, vagas: 40, professor: "Prof. Exemplo" });
    expect(r.itens[0].inicio.toISOString()).toBe("2026-12-14T10:00:00.000Z");
  });
});

describe("mensalidades", () => {
  const agora = new Date("2026-12-13T15:00:00Z");
  it("calcula a situação pelos valores e pela data", () => {
    const r = normalizarMensalidades([
      { Id: 1, Cliente: { Nome: "Aluno A" }, DataVencimento: "2026-12-01T00:00:00", Valor: 120, ValorRecebido: 120, DataRecebimento: "2026-12-02T10:00:00" },
      { Id: 2, NomeCliente: "Aluno B", DataVencimento: "2026-12-05T00:00:00", Valor: 140.9, ValorRecebido: 0 },
      { Id: 3, NomeCliente: "Aluno C", DataVencimento: "2026-12-13T00:00:00", Valor: 110 },
      { Id: 4, NomeCliente: "Aluno D", DataVencimento: "2026-12-20T00:00:00", Valor: 110 },
      { Id: 5, Valor: 1 },
    ], agora);
    expect(r.descartados).toBe(1);
    expect(r.itens.map((m) => m.situacao)).toEqual(["recebido", "atrasado", "em_aberto", "em_aberto"]);
    expect(r.itens[1].valorCentavos).toBe(14090);
  });
});

describe("mensalidades antigas", () => {
  it("ignora vencimentos antes de 01/11/2026 sem tratar como erro", () => {
    const r = normalizarMensalidades([
      { Id: 1, NomeCliente: "Aluno A", DataVencimento: "2026-10-31T00:00:00", Valor: 100 },
      { Id: 2, NomeCliente: "Aluno B", DataVencimento: "2026-11-01T00:00:00", Valor: 100 },
    ], new Date("2026-12-13T15:00:00Z"));
    expect(r.itens.map((m) => m.nextfitId)).toEqual(["2"]);
    expect(r).toMatchObject({ descartados: 0, ignorados: 1 });
  });
});

describe("acessos", () => {
  it("lê entradas liberadas e negadas", () => {
    const r = normalizarAcessos({ Content: [
      { Id: 7, Cliente: { Nome: "Aluno A" }, DataHora: "2026-12-12T18:42:00", Liberado: true, Contrato: { Descricao: "Hidro 2x" } },
      { Id: 8, Descricao: "Aluno B", DataHoraAcesso: "12/12/2026 18:50", Negado: true },
      { Id: 9, DataHora: "2026-12-12T18:55:00" },
    ] });
    expect(r.descartados).toBe(1);
    expect(r.itens[0]).toMatchObject({ nextfitId: "7", clienteNome: "Aluno A", liberado: true, contrato: "Hidro 2x" });
    expect(r.itens[0].dataHora.toISOString()).toBe("2026-12-12T21:42:00.000Z");
    expect(r.itens[1]).toMatchObject({ clienteNome: "Aluno B", liberado: false });
  });

  it("lê o relatório novo de acessos (código do acesso, sem nome em entradas de não-clientes)", () => {
    const r = normalizarAcessos({ Total: 2, Content: [
      { CodigoContratoClienteAcesso: 101, DataHora: "2026-12-14T07:10:00", NomeCliente: "Aluno C", DescricaoContrato: "Natação 2x", AcessoLiberado: true },
      { CodigoContratoClienteAcesso: 102, DataHora: "2026-12-14T07:12:00", NomeCliente: null, AcessoLiberado: false },
    ] });
    expect(r.descartados).toBe(0);
    expect(r.itens[0]).toMatchObject({ nextfitId: "101", clienteNome: "Aluno C", liberado: true, contrato: "Natação 2x" });
    expect(r.itens[1]).toMatchObject({ nextfitId: "102", clienteNome: "Não informado", liberado: false });
  });

  it("formata a data do filtro no horário da Arena", () => {
    expect(dataBr(new Date("2026-12-13T01:30:00Z"))).toBe("12/12/2026");
  });
});

describe("turmas", () => {
  it("lê a grade de horários com limite e alunos; ignora jiu-jítsu", () => {
    const r = normalizarTurmas({ Total: 4, Content: [
      { CodigoGradeHorarioItem: 11, Descricao: "Natação adulto", DiaDaSemana: 1, HorarioInicial: "07:00:00", HorarioFinal: "07:45:00", TemLimiteAlunos: true, LimiteAlunos: 8, QtdeAlunos: 6 },
      { CodigoGradeHorarioItem: 12, Descricao: "Hidroginástica", DiaDaSemana: 3, HorarioInicial: "9:00", HorarioFinal: "9:45", TemLimiteAlunos: false, LimiteAlunos: 0, QtdeAlunos: 14 },
      { CodigoGradeHorarioItem: 13, Descricao: "Jiu-Jitsu kids", DiaDaSemana: 2, HorarioInicial: "18:00", HorarioFinal: "19:00", QtdeAlunos: 9 },
      { CodigoGradeHorarioItem: 14, Descricao: "Sem horário", DiaDaSemana: 2, QtdeAlunos: 1 },
    ] });
    expect(r.itens).toEqual([
      { nextfitId: "11", turma: "Natação adulto", diaSemana: 1, inicio: "07:00", fim: "07:45", limite: 8, matriculados: 6, professor: null },
      { nextfitId: "12", turma: "Hidroginástica", diaSemana: 3, inicio: "09:00", fim: "09:45", limite: null, matriculados: 14, professor: null },
    ]);
    expect(r.ignorados).toBe(1);
    expect(r.descartados).toBe(1);
  });
});

describe("clientes", () => {
  it("lê a situação: 1 ativo, 2 bloqueado, 3 inativo", () => {
    const r = normalizarClientes({ Total: 4, Content: [
      { Id: 1, Nome: "A", Inativo: false, ClienteParametro: { Status: 1 } },
      { Id: 2, Nome: "B", Inativo: false, ClienteParametro: { Status: 2 } },
      { Id: 3, Nome: "C", Inativo: false, ClienteParametro: { Status: 3 } },
      { Id: 4, Nome: "D", Inativo: true, ClienteParametro: { Status: 1 } },
      { Id: 5, Nome: "E", ClienteParametro: { Status: 9 } },
    ] });
    expect(r.itens.map((c) => c.situacao)).toEqual(["ativo", "bloqueado", "inativo", "inativo"]);
    expect(r.descartados).toBe(1);
  });
});

describe("estoque", () => {
  it("lê produtos", () => {
    const r = normalizarEstoque({ Items: [{ Id: "p1", Descricao: "Touca de silicone", QuantidadeEstoque: 8, Preco: 30 }, { Id: "p2", Descricao: "Óculos" }] });
    expect(r.itens).toEqual([{ nextfitId: "p1", descricao: "Touca de silicone", quantidade: 8, precoCentavos: 3000 }]);
    expect(r.descartados).toBe(1);
  });
});

describe("formato real da Agenda (calibrado em 13/12/2026, valores inventados)", () => {
  it("lê DataInicial/DataFinal, QtdeAlunos e LimiteAlunos", () => {
    const r = normalizarAulas({ Content: [{ Id: 101, DataInicial: "2026-12-14T07:00:00", DataFinal: "2026-12-14T07:50:00", Descricao: "Natação adulto", DescricaoModalidade: "Natação", TemLimiteAlunos: true, LimiteAlunos: 12, QtdeAlunos: 9, NomeInstrutor: null, Participantes: [] }], Success: true, Message: "" });
    expect(r.descartados).toBe(0);
    expect(r.itens).toEqual([{ nextfitId: "101", nome: "Natação adulto", inicio: new Date("2026-12-14T10:00:00Z"), fim: new Date("2026-12-14T10:50:00Z"), ocupadas: 9, vagas: 12, professor: null }]);
  });
});

describe("período das mensalidades na consulta do Next Fit", () => {
  it("troca só as datas de DataVencimento no filter e mantém o resto", () => {
    const filtro = [{ property: "Status", value: [1, 2, 5], operator: "in" }, { property: "DataVencimento", operator: "greaterOrEqual", value: "2026-12-01T03:00:00.000Z" }, { property: "DataVencimento", operator: "lessOrEqual", value: "2027-01-01T02:59:59.999Z" }];
    const u = new URL(`https://api.nextfit.com.br/api/Receber/Listar?page=1&filter=${encodeURIComponent(JSON.stringify(filtro))}`);
    ajustarPeriodo(u, new Date("2026-11-01T03:00:00.000Z"), new Date("2027-02-01T00:00:00.000Z"));
    const novo = JSON.parse(u.searchParams.get("filter")!);
    expect(novo[0]).toEqual(filtro[0]);
    expect(novo[1].value).toBe("2026-11-01T03:00:00.000Z");
    expect(novo[2].value).toBe("2027-02-01T00:00:00.000Z");
    expect(u.searchParams.get("page")).toBe("1");
    const semFiltro = new URL("https://api.nextfit.com.br/api/Receber/Listar?page=1");
    ajustarPeriodo(semFiltro, new Date(), new Date());
    expect(semFiltro.toString()).toBe("https://api.nextfit.com.br/api/Receber/Listar?page=1");
  });
});

describe("indicadores do painel gerencial", () => {
  const base = "https://api.nextfit.com.br/api/IndicadorPessoa/RecuperarIndicador";
  const q = "?CompetenciaStr=30%2F11%2F2026&DataInicialStr=01%2F11%2F2026&DataFinalStr=30%2F11%2F2026";
  it("lê o totalizador do mês pelo nome na URL", () => {
    const r = normalizarIndicadores({ url: `${base}TotalizadorEvasao${q}`, corpo: { Content: { Totalizador: { Valor: 0.1, ValorEmPercentual: 10, Meta: 0 } } } });
    expect(r.itens).toEqual([{ chave: "evasao", competencia: "2026-11", valor: 10 }]);
    const risco = normalizarIndicadores({ url: `${base}TotalizadorClientesEmRisco${q}`, corpo: { Content: { Totalizador: { Valor: 7, ValorEmPercentual: 0 } } } });
    expect(risco.itens).toEqual([{ chave: "em_risco", competencia: "2026-11", valor: 7 }]);
  });
  it("lê as séries por mês, uma vez cada", () => {
    const r = normalizarIndicadores({ url: `${base}DadosTicketMedio${q}`, corpo: { Content: { Dados: [
      { Valor: 150, ValorTotal: 150, Competencia: "2026-10-01T03:00:00Z", TipoVisualizacao: 1 },
      { Valor: 150, ValorTotal: 150, Competencia: "2026-10-01T03:00:00Z", TipoVisualizacao: 2 },
      { Valor: 160.5, ValorTotal: 160.5, Competencia: "2026-11-01T03:00:00Z", TipoVisualizacao: 1 },
    ] } } });
    expect(r.itens).toEqual([{ chave: "ticket_medio", competencia: "2026-10", valor: 150 }, { chave: "ticket_medio", competencia: "2026-11", valor: 160.5 }]);
  });
  it("ignora o que não usa e descarta resposta estranha", () => {
    expect(normalizarIndicadores({ url: `${base}TotalizadorCustoAquisicaoCliente${q}`, corpo: { Content: { Totalizador: { Valor: 0 } } } })).toMatchObject({ itens: [], ignorados: 1 });
    expect(normalizarIndicadores({ corpo: {} })).toMatchObject({ itens: [], descartados: 1 });
  });
});

describe("caixa da recepção", () => {
  const api = "https://api.nextfit.com.br/api";
  it("lê o resumo do caixa aberto por forma de pagamento, em centavos", () => {
    const r = normalizarCaixa({ url: `${api}/Caixa/RecuperarResumoCaixa?CodigoCaixa=9`, corpo: { Content: { Id: 9, DataAbertura: "2026-12-14T21:33:21Z", Status: 1, UsuarioAbertura: { Nome: "Recepção" },
      Resumo: { SaldoInicialEmDinheiro: 100, ValorTotalEntrada: 250.5, ValorEntradaDinheiro: 50, ValorEntradaCartaoCredito: 100.5, ValorEntradaCartaoDebito: 0, ValorEntradaCheque: 0, ValorEntradaDepositoBancario: 100, ValorTotalSaida: 20, SaldoEmDinheiro: 130 } } } });
    expect(r.itens).toEqual([expect.objectContaining({ tipo: "sessao", nextfitId: "9", aberto: true, saldoInicialDinheiro: 10000, entradasCentavos: 25050, saidasCentavos: 2000, saldoDinheiroCentavos: 13000,
      porForma: { dinheiro: 5000, pix: 10000, debito: 0, credito: 10050, cheque: 0, outro: 0 } })]);
  });
  it("lê os lançamentos com a forma de pagamento e o caixa do filtro", () => {
    const filtro = encodeURIComponent(JSON.stringify([{ property: "CodigoCaixa", operator: "equal", value: 9 }]));
    const r = normalizarCaixa({ url: `${api}/CaixaMovimento/Listar?limit=500&filter=${filtro}`, corpo: { Content: [
      { Id: 1, DataHora: "2026-12-15T12:00:00Z", Origem: 7, MetodoPagamento: 10, Tipo: 1, Valor: 189.9, CodigoOrigem: 555 },
      { Id: 2, DataHora: "2026-12-15T13:00:00Z", Origem: 10, MetodoPagamento: 3, Tipo: 2, Valor: 50, CodigoOrigem: 0 },
      { Id: 3, DataHora: "2026-12-15T13:00:00Z", Origem: 7, MetodoPagamento: 99, Tipo: 8, Valor: 10, CodigoOrigem: 1 },
      { Id: 4, Origem: 7, Valor: 1 },
    ] } });
    expect(r.descartados).toBe(1);
    expect(r.itens.map((i) => i.tipo === "movimento" && [i.caixaNextfitId, i.tipoMov, i.forma, i.valorCentavos, i.codigoOrigem])).toEqual([
      ["9", "entrada", "pix", 18990, "555"], ["9", "saida", "dinheiro", 5000, "0"], ["9", "outro", "outro", 1000, "1"]]);
  });
  it("lê a lista de caixas com o troco deixado ao fechar", () => {
    const r = normalizarCaixa({ url: `${api}/caixa?limit=60`, corpo: { Content: [
      { Id: 8, DataAbertura: "2026-12-14T10:00:00Z", DataFechamento: "2026-12-14T21:00:00Z", Status: 2, Troco: 749.9, Resumo: { ValorTotalEntrada: 699.4, ValorTotalSaida: 0 } },
      { Id: 9, DataAbertura: "2026-12-14T21:33:00Z", DataFechamento: null, Status: 1, Troco: 0, Resumo: { ValorTotalEntrada: 10, ValorTotalSaida: 0 } },
    ] } });
    expect(r.itens.map((i) => i.tipo === "sessao" && [i.nextfitId, i.aberto, i.trocoCentavos, i.entradasCentavos])).toEqual([["8", false, 74990, 69940], ["9", true, null, 1000]]);
  });
});

describe("vendas e painel operacional", () => {
  it("lê vendas com desconto somado e deixa o jiu-jítsu de fora", () => {
    const r = normalizarVendas({ Content: [
      { Id: 1, Data: "2026-12-10T13:00:00Z", Descricao: "Natação mensal", Cliente: { Nome: "Aluno" }, Consultor: { Nome: "Recepção" }, ValorDesconto: 20, ValorDescontoVip: 5, ValorTotal: 164.9, Status: 1, Recorrente: false },
      { Id: 2, Data: "2026-12-10T13:00:00Z", Descricao: "Jiu-jitsu adulto", ValorTotal: 150, Status: 1 },
      { Id: 3, Descricao: "sem data", ValorTotal: 1, Status: 1 },
    ] });
    expect(r).toMatchObject({ descartados: 1, ignorados: 1 });
    expect(r.itens[0]).toMatchObject({ nextfitId: "1", descontoCentavos: 2500, totalCentavos: 16490, clienteNome: "Aluno", status: 1 });
  });
  it("aniversariantes viram só contagem e encerramentos ficam por motivo", () => {
    const q = "?CompetenciaStr=30%2F11%2F2026";
    const base = "https://api.nextfit.com.br/api/";
    const aniv = normalizarIndicadores({ url: `${base}IndicadorPessoa/RecuperarIndicadoresDadosProximosAniversariantes${q}`, corpo: { Content: { Dados: [{ NomeCliente: "X", Fone: "1" }, { NomeCliente: "Y", Fone: "2" }] } } });
    expect(aniv.itens).toEqual([{ chave: "aniversariantes", competencia: "2026-11", valor: 2 }]);
    expect(JSON.stringify(aniv)).not.toMatch(/X|Fone/);
    const enc = normalizarIndicadores({ url: `${base}IndicadorContrato/RecuperarIndicadorDadosContratosEncerrados${q}`, corpo: { Content: { Dados: [{ Qtde: 9, Descricao: "Automático" }, { Qtde: 2, Descricao: "Perda de renda" }] } } });
    expect(enc.itens.map((i) => [i.chave, i.valor])).toEqual([["encerrado:Automático", 9], ["encerrado:Perda de renda", 2]]);
  });
});

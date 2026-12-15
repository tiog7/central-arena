import bcrypt from "bcryptjs";
import { AGENTES, LEI_INICIAL } from "@arena/lei";
import { prisma } from "./index";

/**
 * Vitrine: enche um banco de TESTE com dados inventados (nenhum aluno real), para conferir o visual,
 * tirar prints e mostrar a Central sem expor ninguém. Recusa rodar no banco de verdade.
 * Usuários: dono@vitrine.local e recepcao@vitrine.local, senha "vitrine-arena" (só valem neste banco).
 */
const url = process.env.DATABASE_URL ?? "";
if (!/(_test|vitrine)(\?|$)/.test(url)) throw new Error("A vitrine só roda num banco de teste (arena_test ou arena_vitrine).");

const NOMES = ["Marina Alves", "João Pedro Lima", "Helena Souza", "Rafael Nunes", "Beatriz Rocha", "Lucas Martins", "Sofia Ribeiro", "Davi Carvalho", "Laura Teixeira", "Miguel Barros",
  "Alice Moreira", "Gabriel Pires", "Valentina Dias", "Arthur Gomes", "Cecília Freitas", "Bernardo Lopes", "Isabela Cunha", "Heitor Melo", "Lívia Cardoso", "Theo Araújo",
  "Dona Cida Ramos", "Sr. Antônio Prado", "Dona Lurdes Vieira", "Sr. Jorge Campos", "Dona Neide Castro", "Sr. Walter Duarte"];
const SP = -3 * 3600_000;
let semente = 7;
const aleatorio = () => ((semente = (semente * 16807) % 2147483647) / 2147483647);
const sorteia = <T,>(xs: T[]) => xs[Math.floor(aleatorio() * xs.length)]!;
/** Data em SP (dia relativo a hoje, hora e minuto locais). */
function em(dias: number, h: number, m = 0) {
  const hoje = new Date(Date.now() + SP);
  return new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), hoje.getUTCDate() + dias, h, m) - SP);
}

const GRADE = [
  { h: 6, m: 30, nome: "Natação adulto", vagas: 10 }, { h: 7, m: 30, nome: "Hidroginástica", vagas: 16 }, { h: 8, m: 30, nome: "Hidroginástica", vagas: 16 },
  { h: 9, m: 30, nome: "Natação bebê", vagas: 6 }, { h: 14, m: 0, nome: "Natação infantil", vagas: 8 }, { h: 15, m: 0, nome: "Natação infantil", vagas: 8 },
  { h: 17, m: 0, nome: "Natação adulto", vagas: 10 }, { h: 18, m: 0, nome: "Hidroginástica", vagas: 16 }, { h: 19, m: 0, nome: "Natação adulto", vagas: 10 }, { h: 20, m: 0, nome: "Natação adulto", vagas: 10 },
];
const PROFESSORES = ["Prof. Carla", "Prof. Diego", "Prof. Renata"];

async function main() {
  // Limpa só as tabelas que a vitrine preenche (o banco é de teste).
  await prisma.$transaction([
    prisma.diario.deleteMany(), prisma.aprovacao.deleteMany(), prisma.aviso.deleteMany(), prisma.recado.deleteMany(), prisma.tarefa.deleteMany(),
    prisma.execucao.deleteMany(), prisma.leitura.deleteMany(), prisma.aula.deleteMany(), prisma.acesso.deleteMany(), prisma.mensalidade.deleteMany(),
    prisma.produto.deleteMany(), prisma.missao.deleteMany(), prisma.pontosArena.deleteMany(), prisma.conquista.deleteMany(), prisma.diaArena.deleteMany(),
    prisma.turma.deleteMany(), prisma.ocupacaoTurma.deleteMany(), prisma.indicadorNextFit.deleteMany(), prisma.caixaMovimento.deleteMany(), prisma.venda.deleteMany(), prisma.caixaSessao.deleteMany(), prisma.conferenciaCaixa.deleteMany(), prisma.cliente.deleteMany(), prisma.configuracao.deleteMany(), prisma.preferenciasUsuario.deleteMany(), prisma.inscricaoPush.deleteMany(),
    prisma.leiVersao.deleteMany(), prisma.permissaoAgente.deleteMany(), prisma.usuario.deleteMany(),
  ]);

  const hash = await bcrypt.hash("vitrine-arena", 10);
  const dono = await prisma.usuario.create({ data: { nome: "Fabiano", email: "dono@vitrine.local", papel: "dono", senhaHash: hash } });
  const recepcao = await prisma.usuario.create({ data: { nome: "Jaqueline", email: "recepcao@vitrine.local", papel: "recepcao", senhaHash: hash } });
  // O tutorial já foi visto (para os prints mostrarem as telas). Para revê-lo: Minha conta > Rever o tutorial.
  for (const u of [dono, recepcao]) await prisma.preferenciasUsuario.create({ data: { usuarioId: u.id, tutorialVisto: true } });
  await prisma.leiVersao.create({ data: { versao: 1, regras: LEI_INICIAL as unknown as object, motivo: "Versão inicial", autorId: dono.id } });
  for (const a of AGENTES) await prisma.permissaoAgente.create({ data: { agenteId: a.id } });

  for (const g of GRADE) {
    await prisma.turma.create({ data: { nome: `${g.nome} ${String(g.h).padStart(2, "0")}h${g.m ? g.m : ""}`, modalidade: g.nome, diasSemana: "seg,ter,qua,qui,sex", horario: `${String(g.h).padStart(2, "0")}:${String(g.m).padStart(2, "0")}`, vagas: g.vagas, professor: sorteia(PROFESSORES) } });
  }

  // Aulas de 7 dias atrás até 7 dias à frente (segunda a sábado), com ocupação variada.
  let n = 0;
  for (let d = -7; d <= 7; d++) {
    const dia = em(d, 12);
    const semana = new Date(+dia + SP).getUTCDay();
    if (semana === 0) continue;
    for (const g of GRADE) {
      if (semana === 6 && g.h > 12) continue;
      const pico = g.h >= 17 || g.h <= 8 ? 0.85 : 0.55;
      const ocupadas = Math.min(g.vagas, Math.round(g.vagas * (pico + (aleatorio() - 0.5) * 0.4)));
      const inicio = em(d, g.h, g.m);
      await prisma.aula.create({ data: { nextfitId: `v-aula-${n++}`, nome: g.nome, inicio, fim: new Date(+inicio + 45 * 60_000), ocupadas, vagas: g.vagas, professor: sorteia(PROFESSORES) } });
    }
  }

  // Entradas na catraca: 14 dias para trás, mais movimento cedo e à noite; hoje até a hora atual.
  const agoraSP = new Date(Date.now() + SP);
  n = 0;
  for (let d = -14; d <= 0; d++) {
    const dia = new Date(+em(d, 12) + SP).getUTCDay();
    if (dia === 0) continue;
    for (let h = 6; h < 22; h++) {
      if (dia === 6 && h > 12) continue;
      if (d === 0 && h > agoraSP.getUTCHours()) break;
      const base = h <= 8 ? 9 : h >= 17 && h <= 20 ? 11 : h >= 14 && h <= 15 ? 6 : 2;
      const q = Math.max(0, Math.round(base * (0.7 + aleatorio() * 0.6) * (d > -7 ? 1.08 : 1)));
      for (let i = 0; i < q; i++) {
        await prisma.acesso.create({ data: { nextfitId: `v-ac-${n++}`, clienteNome: sorteia(NOMES), dataHora: em(d, h, Math.floor(aleatorio() * 60)), liberado: aleatorio() > 0.03, contrato: sorteia(["Natação", "Hidroginástica", "Wellhub"]) } });
      }
    }
  }

  // Mensalidades: mês passado (quase tudo pago), este mês (pagas, a vencer, algumas atrasadas).
  n = 0;
  for (const [i, nome] of NOMES.entries()) {
    const valor = nome.startsWith("Dona") || nome.startsWith("Sr.") ? 18000 : 22000;
    const dia = 5 + (i % 4) * 5;
    for (const mes of [-1, 0]) {
      const venc = em(mes * 30 + (dia - new Date(Date.now() + SP).getUTCDate()), 12);
      const passou = +venc < Date.now();
      const atrasada = passou && mes === 0 && i % 7 === 3;
      const paga = (passou && !atrasada) || (mes === -1 && i % 11 !== 5);
      await prisma.mensalidade.create({ data: {
        nextfitId: `v-m-${n++}`, clienteNome: nome, descricao: valor === 18000 ? "Hidroginástica mensal" : "Natação mensal", vencimento: venc, valorCentavos: valor,
        recebidoCentavos: paga ? valor : 0, recebidoEm: paga ? new Date(+venc - 86400_000) : null, situacao: paga ? "recebido" : passou ? "atrasado" : "em_aberto",
      } });
    }
  }

  // Duas mensalidades fora da regra (só alunos ativos): uma de aluno inativo, outra vencida há mais de 30 dias.
  await prisma.mensalidade.create({ data: { nextfitId: "v-m-inativo", clienteNome: "Aluno que saiu", clienteNextfitId: "v-c-saiu", clienteInativo: true, descricao: "Natação mensal", vencimento: em(-6, 12), valorCentavos: 22000, situacao: "atrasado" } });
  await prisma.mensalidade.create({ data: { nextfitId: "v-m-antiga", clienteNome: "Aluno antigo", descricao: "Natação mensal", vencimento: em(-45, 12), valorCentavos: 22000, situacao: "atrasado" } });
  await prisma.cliente.create({ data: { nextfitId: "v-c-saiu", nome: "Aluno que saiu", situacao: "inativo", situacaoEm: new Date() } });

  // Lotação das turmas fixas (como a grade de horários do Next Fit): segunda a sexta + sábado de manhã.
  let t = 0;
  for (const dia of [1, 2, 3, 4, 5, 6]) {
    for (const [i, g] of GRADE.entries()) {
      if (dia === 6 && g.h > 10) continue;
      const fim = new Date(Date.UTC(2000, 0, 1, g.h, g.m + 45));
      const cheia = (dia + i) % 5 === 0;
      await prisma.ocupacaoTurma.create({ data: {
        nextfitId: `v-t-${t++}`, turma: g.nome, diaSemana: dia, inicio: `${String(g.h).padStart(2, "0")}:${String(g.m).padStart(2, "0")}`,
        fim: `${String(fim.getUTCHours()).padStart(2, "0")}:${String(fim.getUTCMinutes()).padStart(2, "0")}`,
        limite: g.vagas, matriculados: cheia ? g.vagas : Math.max(1, g.vagas - 1 - ((dia * 3 + i) % 5)),
      } });
    }
  }

  // Indicadores do painel gerencial (números inventados), do último mês fechado e do anterior.
  const fechado = new Date(Date.now() + SP); fechado.setUTCDate(1); fechado.setUTCMonth(fechado.getUTCMonth() - 1);
  const mesStr = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  const antes = new Date(fechado); antes.setUTCMonth(antes.getUTCMonth() - 1);
  await prisma.indicadorNextFit.createMany({ data: [
    { chave: "evasao", competencia: mesStr(fechado), valor: 6.2 }, { chave: "renovacao", competencia: mesStr(fechado), valor: 71.5 },
    { chave: "em_risco", competencia: mesStr(fechado), valor: 4 }, { chave: "tempo_medio_meses", competencia: mesStr(fechado), valor: 7.3 },
    { chave: "receita", competencia: mesStr(fechado), valor: 9800 }, { chave: "receita", competencia: mesStr(antes), valor: 9150 },
    { chave: "vendas", competencia: mesStr(fechado), valor: 10400 }, { chave: "vendas", competencia: mesStr(antes), valor: 9900 },
    { chave: "ocupacao_grades", competencia: mesStr(fechado), valor: 68 }, { chave: "contratos_a_vencer", competencia: mesStr(fechado), valor: 9 },
    { chave: "aniversariantes", competencia: mesStr(fechado), valor: 3 }, { chave: "encerrado:Automático", competencia: mesStr(fechado), valor: 5 },
    { chave: "encerrado:Mudança de endereço", competencia: mesStr(fechado), valor: 1 },
    { chave: "ticket_medio", competencia: mesStr(fechado), valor: 196 }, { chave: "ticket_medio", competencia: mesStr(antes), valor: 190 },
  ] });

  // Caixa da recepção (inventado): dois caixas fechados e o aberto de agora, com recebimentos ligados às mensalidades.
  const h = (horas: number) => new Date(Date.now() - horas * 3600_000);
  await prisma.caixaSessao.createMany({ data: [
    { nextfitId: "v-cx-1", abertura: h(34), fechamento: h(27), aberto: false, abertoPor: "Recepção manhã", fechadoPor: "Recepção manhã", saldoInicialDinheiro: 10000, entradasCentavos: 98000, saidasCentavos: 0, trocoCentavos: 25000 },
    { nextfitId: "v-cx-2", abertura: h(27), fechamento: h(14), aberto: false, abertoPor: "Recepção tarde", fechadoPor: "Recepção tarde", saldoInicialDinheiro: 25000, entradasCentavos: 132000, saidasCentavos: 40000, trocoCentavos: 15000 },
    { nextfitId: "v-cx-3", abertura: h(5), aberto: true, abertoPor: "Recepção manhã", saldoInicialDinheiro: 15000, entradasCentavos: 84000, saidasCentavos: 0, saldoDinheiroCentavos: 37000,
      porForma: { dinheiro: 22000, pix: 40000, debito: 22000, credito: 0, cheque: 0, outro: 0 } },
  ] });
  const pagas = await prisma.mensalidade.findMany({ where: { situacao: "recebido" }, take: 4, orderBy: { nextfitId: "asc" } });
  const formas = ["pix", "dinheiro", "debito", "pix"];
  await prisma.caixaMovimento.create({ data: { nextfitId: "v-mv-0", caixaNextfitId: "v-cx-3", dataHora: h(5), tipo: "abertura", forma: "dinheiro", valorCentavos: 15000, origem: 136 } });
  for (const [i, m] of pagas.entries()) {
    await prisma.caixaMovimento.create({ data: { nextfitId: `v-mv-${i + 1}`, caixaNextfitId: "v-cx-3", dataHora: h(4 - i), tipo: "entrada", forma: formas[i]!, valorCentavos: [20000, 22000, 22000, 20000][i]!, origem: 7, codigoOrigem: m.nextfitId } });
  }
  await prisma.conferenciaCaixa.create({ data: { caixaNextfitId: "v-cx-2", contadoPorId: "vitrine", contadoPorNome: "Recepção tarde", contadoEm: h(14), cedulas: { "10000": 1, "2000": 2, "1000": 1 }, contadoCentavos: 15000, esperadoCentavos: 15000, diferencaCentavos: 0, situacao: "aprovada", revisadoEm: h(13) } });

  // Vendas do mês (inventadas), uma com desconto fora do comum.
  await prisma.venda.createMany({ data: NOMES.slice(0, 8).map((nome, i) => ({
    nextfitId: `v-vd-${i}`, data: h(24 * (i + 1)), descricao: i % 3 === 0 ? "Hidroginástica mensal" : "Natação mensal", clienteNome: nome, consultor: "Recepção",
    descontoCentavos: i === 2 ? 8000 : i === 5 ? 1000 : 0, totalCentavos: i === 2 ? 14000 : 22000, status: 1,
  })) });

  const produtos = [["Touca de silicone", 14, 4500], ["Óculos de natação", 2, 6500], ["Prendedor de nariz", 0, 1500], ["Protetor de ouvido", 9, 2000], ["Camiseta Arena", 4, 5900], ["Squeeze Arena", 11, 3500]] as const;
  for (const [i, [descricao, quantidade, preco]] of produtos.entries()) await prisma.produto.create({ data: { nextfitId: `v-p-${i}`, descricao, quantidade, precoCentavos: preco, minimo: 3 } });

  const minAtras = (m: number) => new Date(Date.now() - m * 60_000);
  await prisma.aprovacao.createMany({ data: [
    { agenteId: "financeiro", tipo: "lembrete_mensalidade", titulo: "Lembrete para Rafael Nunes", texto: "Oi, Rafael! Tudo bem? Passando para lembrar que a mensalidade da natação venceu dia 10. Qualquer dúvida, é só chamar. Abraço da Arena!", para: "Rafael Nunes", referencia: "v1", motivo: "Atrasada há 3 dias." },
    { agenteId: "financeiro", tipo: "lembrete_mensalidade", titulo: "Lembrete para Dona Lurdes Vieira", texto: "Olá, Dona Lurdes! A mensalidade da hidroginástica vence amanhã. Até a aula!", para: "Dona Lurdes Vieira", referencia: "v2", motivo: "Vence em 1 dia." },
    { agenteId: "publicacao", tipo: "post", titulo: "Reel: 3 exercícios de hidro para a coluna", texto: "Legenda pronta para revisar.", referencia: "v3", motivo: "Calendário da semana." },
  ] });
  await prisma.aviso.createMany({ data: [
    { agenteId: "operacoes", nivel: "alerta", titulo: "Prendedor de nariz acabou", texto: "Estoque zerado. Mínimo combinado: 3.", referencia: "estoque:v-p-2" },
    { agenteId: "operacoes", nivel: "aviso", titulo: "Óculos de natação acabando", texto: "Restam 2. Mínimo combinado: 3.", referencia: "estoque:v-p-1" },
  ] });
  await prisma.recado.createMany({ data: [
    { autor: "gerente", autorNome: "Gerente", texto: "Bom dia! Hoje: 9 aulas, 2 lembretes para aprovar e o óculos de natação acabando.", criadoEm: minAtras(240) },
    { autor: dono.id, autorNome: "Fabiano", para: "recepcao", texto: "Jaque, a turma das 19h pode receber mais 2 alunos a partir de segunda.", criadoEm: minAtras(90) },
  ] });
  await prisma.tarefa.createMany({ data: [
    { titulo: "Pedir 10 prendedores de nariz ao fornecedor", responsavel: "recepcao", prazo: em(1, 12), criadaPor: "gerente" },
    { titulo: "Conferir o cloro antes das 6h30", responsavel: "dono", prazo: em(0, 21), criadaPor: dono.id },
    { titulo: "Gravar o reel da hidro para a coluna", responsavel: "dono", prazo: em(2, 18), criadaPor: "gerente" },
    { titulo: "Atualizar o mural de horários", responsavel: "recepcao", feita: true, feitaEm: minAtras(30), criadaPor: "gerente" },
  ] });
  await prisma.diario.createMany({ data: [
    { ator: "financeiro", acao: "preparou 2 lembretes de mensalidade", criadoEm: minAtras(50) },
    { ator: "operacoes", acao: "avisou que 2 itens do estoque estão abaixo do mínimo", criadoEm: minAtras(40) },
    { ator: "gerente", acao: "mandou o resumo das 7h", criadoEm: minAtras(240) },
    { ator: "publicacao", acao: "agendou 1 reel para aprovação", criadoEm: minAtras(70) },
    { ator: "nextfit", acao: "leu 312 entradas e 64 aulas", criadoEm: minAtras(1) },
  ] });
  const agora = new Date();
  for (const c of ["gerente:resumo", "financeiro:mensalidades", "operacoes:estoque", "pesquisa:pautas", "producao:videos", "publicacao:agenda"]) {
    await prisma.execucao.create({ data: { chave: c, ultimaEm: c.startsWith("pesquisa") ? minAtras(3 * 1440) : minAtras(4), ok: true } });
  }
  await prisma.execucao.create({ data: { chave: "batimento:robo", ultimaEm: agora } });
  await prisma.execucao.create({ data: { chave: "batimento:agentes", ultimaEm: agora } });
  for (const [fonte, itens, min] of [["acessos", 312, 0.4], ["aulas", 64, 0.8], ["mensalidades", 52, 9], ["estoque", 6, 11], ["clientes", 40, 25], ["turmas", 57, 25], ["indicadores", 10, 120], ["caixa", 5, 2], ["caixas", 3, 30], ["vendas", 8, 20], ["operacional", 5, 120]] as const) {
    await prisma.leitura.create({ data: { fonte, inicio: minAtras(min + 0.1), fim: minAtras(min), ok: true, itens } });
  }
  await prisma.pontosArena.createMany({ data: Array.from({ length: 18 }, (_, i) => ({ pontos: 10 + (i % 3) * 5, motivo: "Missão do dia concluída", criadoEm: minAtras(i * 600) })) });
  await prisma.conquista.createMany({ data: [
    { chave: "fila-zerada-7", titulo: "Semana em dia", como: "7 dias com a fila de aprovação zerada", icone: "estrela" },
    { chave: "turmas-cheias", titulo: "Casa cheia", como: "Uma semana com as turmas da noite acima de 90%", icone: "trofeu" },
  ] });
  console.log("Vitrine pronta: dados inventados. Entre com dono@vitrine.local / vitrine-arena.");
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());

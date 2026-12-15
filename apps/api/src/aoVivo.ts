import { dataLocal, diaArena } from "./hora";
/**
 * Monta o que a piscina ao vivo mostra, a partir da agenda e dos acessos lidos do Next Fit.
 * Funções puras (sem banco) para poderem ser testadas com qualquer horário.
 *
 * A Central só considera natação e hidroginástica: aulas, acessos e contas de jiu-jitsu ficam de fora.
 */

export interface AulaBase { id: string; nome: string; inicio: Date; fim: Date; ocupadas: number; vagas: number; professor: string | null }
export interface AcessoBase { id: string; clienteNome: string; dataHora: Date; liberado: boolean; contrato: string | null }

const semAcento = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Jiu-jitsu não entra na Central. */
export const ehJiuJitsu = (s?: string | null) => !!s && /jiu|jitsu|bjj/.test(semAcento(s));

/** Tolerância de atraso: quem entra até 20 min depois do início ainda é da aula. */
export const TOLERANCIA_ATRASO_MIN = 20;
/** Quem chega mais de 90 min antes de uma aula não é ligado a ela. */
export const ANTECEDENCIA_MAX_MIN = 90;

export interface Pessoa { nome: string; chegada: string }
export interface AulaVivo { id: string; nome: string; inicio: string; fim: string; ocupadas: number; vagas: number; professor: string | null; alunos: Pessoa[] }

export interface PiscinaVivo {
  agora: string;
  /** Aulas acontecendo agora, com quem passou pela catraca para elas. */
  emAndamento: AulaVivo[];
  /** Próxima aula de hoje (se houver). */
  proxima: AulaVivo | null;
  /** Quem já chegou para uma aula que ainda não começou, do mais cedo para o mais tarde. */
  esperando: (Pessoa & { aula: string; inicioAula: string })[];
  /** Entradas negadas na catraca nos últimos 30 minutos (para a recepção ver). */
  negadosRecentes: Pessoa[];
}

/** Natação ou hidroginástica, pelo nome da aula ou do contrato. */
export function modalidade(s?: string | null): "hidro" | "natacao" | null {
  if (!s) return null;
  const t = semAcento(s);
  return /hidro/.test(t) ? "hidro" : /nata|nado|swim/.test(t) ? "natacao" : null;
}

/**
 * A aula de uma entrada na catraca. Candidatas: aulas que começaram até 20 min antes da entrada
 * ou que começam até 90 min depois. Se o contrato diz a modalidade, fica só com as aulas dela.
 * Entre as candidatas, vale a de início mais próximo da entrada.
 */
export function aulaDaEntrada<A extends AulaBase>(entrada: Date, aulasOrdenadas: A[], contrato?: string | null): A | null {
  const t = entrada.getTime();
  let candidatas = aulasOrdenadas.filter((a) => a.inicio.getTime() >= t - TOLERANCIA_ATRASO_MIN * 60_000 && a.inicio.getTime() <= t + ANTECEDENCIA_MAX_MIN * 60_000);
  const mod = modalidade(contrato);
  if (mod && candidatas.some((a) => modalidade(a.nome) === mod)) candidatas = candidatas.filter((a) => modalidade(a.nome) === mod);
  let melhor: A | null = null;
  for (const a of candidatas) if (!melhor || Math.abs(+a.inicio - t) < Math.abs(+melhor.inicio - t)) melhor = a;
  return melhor;
}

export function montarPiscina(aulas: AulaBase[], acessos: AcessoBase[], agora: Date): PiscinaVivo {
  const t = agora.getTime();
  const daPiscina = aulas.filter((a) => !ehJiuJitsu(a.nome)).sort((a, b) => +a.inicio - +b.inicio);
  const entradas = acessos
    .filter((a) => a.liberado && !ehJiuJitsu(a.contrato) && +a.dataHora <= t && +a.dataHora >= t - 4 * 3600_000)
    .sort((a, b) => +a.dataHora - +b.dataHora);

  // Cada pessoa conta uma vez por aula (a primeira entrada vale).
  const porAula = new Map<string, Pessoa[]>();
  for (const e of entradas) {
    const aula = aulaDaEntrada(e.dataHora, daPiscina, e.contrato);
    if (!aula) continue;
    const lista = porAula.get(aula.id) ?? [];
    if (!lista.some((p) => p.nome === e.clienteNome)) lista.push({ nome: e.clienteNome, chegada: e.dataHora.toISOString() });
    porAula.set(aula.id, lista);
  }

  const vivo = (a: AulaBase): AulaVivo => ({
    id: a.id, nome: a.nome, inicio: a.inicio.toISOString(), fim: a.fim.toISOString(),
    ocupadas: a.ocupadas, vagas: a.vagas, professor: a.professor, alunos: porAula.get(a.id) ?? [],
  });

  const emAndamento = daPiscina.filter((a) => +a.inicio <= t && t < +a.fim).map(vivo);
  const futuras = daPiscina.filter((a) => +a.inicio > t);
  const esperando = futuras
    .flatMap((a) => (porAula.get(a.id) ?? []).map((p) => ({ ...p, aula: a.nome, inicioAula: a.inicio.toISOString() })))
    .sort((a, b) => a.chegada.localeCompare(b.chegada));

  const negadosRecentes = acessos
    .filter((a) => !a.liberado && !ehJiuJitsu(a.contrato) && +a.dataHora <= t && +a.dataHora >= t - 30 * 60_000)
    .sort((a, b) => +b.dataHora - +a.dataHora)
    .map((a) => ({ nome: a.clienteNome, chegada: a.dataHora.toISOString() }));

  return { agora: agora.toISOString(), emAndamento, proxima: futuras[0] ? vivo(futuras[0]) : null, esperando, negadosRecentes };
}

export interface PainelAcessos {
  dia: string;
  total: number;
  negados: number;
  /** Entradas liberadas por hora (6h às 22h), hoje e no mesmo dia da semana passada. */
  porHora: { hora: number; hoje: number; semanaPassada: number }[];
  totalSemanaPassada: number;
  /** Alunos sem entrar há mais de 14 dias (que entraram nos últimos 90). */
  sumidos: { nome: string; ultimaEntrada: string; dias: number }[];
  /** Data da entrada mais antiga guardada: antes de 14 dias de histórico, a lista de sumidos ainda não é confiável. */
  historicoDesde: string | null;
}

export function montarPainelAcessos(args: {
  dia: string;
  hoje: AcessoBase[];
  semanaPassada: AcessoBase[];
  ultimas: { clienteNome: string; ultima: Date }[];
  historicoDesde: Date | null;
  agora: Date;
  horaDe: (d: Date) => number;
}): PainelAcessos {
  const valida = (a: AcessoBase) => !ehJiuJitsu(a.contrato);
  const hoje = args.hoje.filter(valida);
  const passada = args.semanaPassada.filter(valida);
  const contar = (xs: AcessoBase[], h: number) => xs.filter((a) => a.liberado && args.horaDe(a.dataHora) === h).length;
  const porHora = Array.from({ length: 17 }, (_, i) => i + 6).map((hora) => ({ hora, hoje: contar(hoje, hora), semanaPassada: contar(passada, hora) }));
  const t = args.agora.getTime();
  const sumidos = args.ultimas
    .map((u) => ({ nome: u.clienteNome, ultimaEntrada: u.ultima.toISOString(), dias: Math.floor((t - u.ultima.getTime()) / 86400_000) }))
    .filter((u) => u.dias > 14 && u.dias <= 90)
    .sort((a, b) => b.dias - a.dias);
  return {
    dia: args.dia,
    total: hoje.filter((a) => a.liberado).length,
    negados: hoje.filter((a) => !a.liberado).length,
    porHora,
    totalSemanaPassada: passada.filter((a) => a.liberado).length,
    sumidos,
    historicoDesde: args.historicoDesde?.toISOString() ?? null,
  };
}

/**
 * Recebimentos por semana (segunda a domingo, em São Paulo), das últimas `semanas` semanas até a atual.
 * Só leitura: soma o que já está na base.
 */
export function montarSemanasRecebidas(
  lista: { recebidoEm: Date | null; recebidoCentavos: number; situacao: string; descricao?: string | null }[],
  agora: Date,
  semanas = 12,
) {
  const hoje = diaArena(undefined, agora);
  // segunda-feira da semana atual (0 = domingo no getUTCDay da data local)
  const [a, m, d] = hoje.dia.split("-").map(Number);
  const dow = new Date(Date.UTC(a, m - 1, d)).getUTCDay();
  const segunda = new Date(Date.UTC(a, m - 1, d - ((dow + 6) % 7)));
  const inicioDe = (k: number) => {
    const s = new Date(segunda.getTime() - k * 7 * 86400_000);
    return diaArena(s.toISOString().slice(0, 10), agora).inicio;
  };
  const saida = Array.from({ length: semanas }, (_, i) => {
    const k = semanas - 1 - i;
    const ini = inicioDe(k);
    const fim = inicioDe(k - 1);
    return { inicio: dataLocal(ini), ini, fim, recebidoCentavos: 0, quantidade: 0, atual: k === 0 };
  });
  for (const x of lista) {
    if (!x.recebidoEm || x.recebidoCentavos <= 0 || ehJiuJitsu(x.descricao)) continue;
    const t = x.recebidoEm.getTime();
    const s = saida.find((w) => t >= w.ini.getTime() && t < w.fim.getTime());
    if (s) { s.recebidoCentavos += x.recebidoCentavos; s.quantidade++; }
  }
  return saida.map(({ inicio, recebidoCentavos, quantidade, atual }) => ({ inicio, recebidoCentavos, quantidade, atual }));
}

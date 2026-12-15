import { reais } from "../api";
import { useDados } from "../tempoReal";
import { Esqueleto } from "../visual/componentes";

type Resposta = { competencia: string | null; lidoEm: string | null; valores: Partial<Record<string, number>>; anterior: Partial<Record<string, number>> };
const ehResposta = (x: unknown): x is Resposta => !!x && typeof x === "object" && "valores" in x && "anterior" in x;

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const nomeMes = (c: string) => { const [a, m] = c.split("-").map(Number); return `${MESES[(m ?? 1) - 1]} de ${a}`; };
const um = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const emReais = (v: number) => reais(Math.round(v * 100));

/** Comparação com o mês anterior, em texto (nunca só cor). */
function comparar(atual: number, antes: number | undefined, formato: (v: number) => string) {
  if (antes === undefined || antes === 0) return "Sem o mês anterior para comparar";
  const p = Math.round(((atual - antes) / antes) * 100);
  return `${p >= 0 ? "▲" : "▼"} ${Math.abs(p)}% sobre o mês anterior (${formato(antes)})`;
}

/**
 * Indicadores prontos do painel gerencial do Next Fit, do último mês fechado.
 * São da academia inteira (o Next Fit não separa por modalidade nesse painel). Reais só aparecem para o dono (a API já filtra).
 */
export function IndicadoresMes() {
  const { dados, erro } = useDados<Resposta>("/dados/indicadores", ["mensalidades"], { validar: ehResposta });
  if (!dados) return erro ? null : <section className="cartao"><Esqueleto linhas={3} /></section>;
  if (!dados.competencia) return null;
  const v = dados.valores, a = dados.anterior;
  const cartoes: { titulo: string; valor: string; nota: string }[] = [];
  if (v.evasao !== undefined) cartoes.push({ titulo: "Evasão", valor: `${um(v.evasao)}%`, nota: "dos alunos saíram no mês" });
  if (v.renovacao !== undefined) cartoes.push({ titulo: "Renovação", valor: `${um(v.renovacao)}%`, nota: "dos planos vencidos foram renovados" });
  if (v.em_risco !== undefined) cartoes.push({ titulo: "Alunos em risco", valor: um(v.em_risco), nota: "podem sair, segundo o Next Fit" });
  if (v.tempo_medio_meses !== undefined) cartoes.push({ titulo: "Tempo médio como aluno", valor: `${um(v.tempo_medio_meses)} meses`, nota: "de quem passou pela Arena" });
  if (v.ocupacao_grades !== undefined) cartoes.push({ titulo: "Ocupação das turmas", valor: `${um(v.ocupacao_grades)}%`, nota: "das vagas da grade de horários" });
  if (v.contratos_a_vencer !== undefined) cartoes.push({ titulo: "Planos a vencer", valor: um(v.contratos_a_vencer), nota: "chance de renovar antes de virar evasão" });
  const encerrados = Object.entries(v).filter(([k]) => k.startsWith("encerrado:")) as [string, number][];
  if (encerrados.length) {
    const total = encerrados.reduce((s, [, n]) => s + n, 0);
    const motivos = encerrados.filter(([k]) => !/autom/i.test(k)).sort((x, y) => y[1] - x[1]).map(([k, n]) => `${k.slice(10).toLowerCase()} ${n}`);
    const auto = encerrados.find(([k]) => /autom/i.test(k))?.[1] ?? 0;
    cartoes.push({ titulo: "Planos encerrados", valor: um(total), nota: `${auto} venceram sem renovar${motivos.length ? `; cancelados: ${motivos.join(", ")}` : ""}` });
  }
  if (v.aniversariantes !== undefined) cartoes.push({ titulo: "Aniversariantes próximos", valor: um(v.aniversariantes), nota: "só a contagem; nomes ficam no Next Fit" });
  if (v.avaliacoes_vencidas !== undefined && v.avaliacoes_vencidas > 0) cartoes.push({ titulo: "Avaliações físicas vencidas", valor: um(v.avaliacoes_vencidas), nota: "alunos com avaliação para refazer" });
  if (v.receita !== undefined) cartoes.push({ titulo: "Receita do mês", valor: emReais(v.receita), nota: comparar(v.receita, a.receita, emReais) });
  if (v.vendas !== undefined) cartoes.push({ titulo: "Vendas do mês", valor: emReais(v.vendas), nota: comparar(v.vendas, a.vendas, emReais) });
  if (v.ticket_medio !== undefined) cartoes.push({ titulo: "Ticket médio", valor: emReais(v.ticket_medio), nota: comparar(v.ticket_medio, a.ticket_medio, emReais) });
  if (!cartoes.length) return null;
  return (
    <section className="cartao indicadores-mes" aria-labelledby="indicadores-mes-titulo">
      <h2 id="indicadores-mes-titulo" style={{ margin: 0 }}>Indicadores de {nomeMes(dados.competencia)}</h2>
      <p className="frase-grafico">Números prontos do Next Fit do último mês fechado, da academia inteira (todas as modalidades, porque o Next Fit não separa nesse painel).</p>
      <dl className="indicadores-grade">
        {cartoes.map((c) => (
          <div key={c.titulo} className="indicador">
            <dt>{c.titulo}</dt>
            <dd><b>{c.valor}</b><small>{c.nota}</small></dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

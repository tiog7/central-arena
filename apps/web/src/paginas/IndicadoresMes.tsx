import { reais } from "../api";
import { useDados } from "../tempoReal";
import { Esqueleto } from "../visual/componentes";

type Chave = "evasao" | "renovacao" | "em_risco" | "tempo_medio_meses" | "ticket_medio" | "receita" | "vendas";
type Resposta = { competencia: string | null; lidoEm: string | null; valores: Partial<Record<Chave, number>>; anterior: Partial<Record<Chave, number>> };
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

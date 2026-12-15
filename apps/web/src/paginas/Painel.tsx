import { useState } from "react";
import { reais, Usuario } from "../api";
import { useDados } from "../tempoReal";
import { Cabecalho, Esqueleto, Etiqueta, NumeroAnimado, useLargura } from "../visual/componentes";
import { Icone } from "../visual/Icone";
import { VISUAL, ehAgente } from "../jogo/personagens";
import { IndicadoresMes } from "./IndicadoresMes";

/**
 * "Como a Arena está": a empresa num olhar. Cada gráfico tem uma frase que diz o que ele mostra
 * e uma versão em tabela. Só números: nenhum nome de aluno. Valores em reais só para o dono.
 */
type Grupo = { quantidade: number; centavos?: number };
export type DadosPainel = {
  atualizadoEm: string | null;
  ocupacao: { horario: string; ocupacao: number; aulas: number; ocupadas: number; vagas: number }[];
  entradas: { dias: { dia: string; data: string; estaSemana: number | null; semanaPassada: number; hoje: boolean }[]; estaSemana: number; semanaPassadaMesmoPeriodo: number };
  mensalidades: { recebidas: Grupo; aVencer: Grupo; atrasadas: Grupo };
  estoque: { itens: number; abaixo: number; zerados: number };
  tarefas: { abertas: number; atrasadas: number; feitasNaSemana: number };
  agentes: { agente: string; acoes: number }[];
};
const ehPainel = (x: unknown): x is DadosPainel => !!x && typeof x === "object" && "ocupacao" in x && "entradas" in x;

const NOME_AGENTE: Record<string, string> = { nextfit: "Agente Next Fit", gerente: "Gerente", financeiro: "Financeiro", operacoes: "Operações", pesquisa: "Pesquisa", producao: "Produção", publicacao: "Publicação", atendimento: "Atendimento" };
const pct = (a: number, b: number) => (b ? Math.round(((a - b) / b) * 100) : null);
const n = (q: number, um: string, varios: string) => `${q} ${q === 1 ? um : varios}`;

/** Cartão de gráfico: título com o que mostra, frase-resumo, e alternância gráfico/tabela. */
function Figura({ titulo, frase, tabela, children }: { titulo: string; frase: string; tabela: React.ReactNode; children: React.ReactNode }) {
  const [verTabela, setVerTabela] = useState(false);
  return (
    <figure className="cartao figura-painel">
      <div className="linha" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
        <h2 style={{ margin: 0 }}>{titulo}</h2>
        <button className="sec pequeno" aria-pressed={verTabela} onClick={() => setVerTabela((v) => !v)}>{verTabela ? "Ver gráfico" : "Ver tabela"}</button>
      </div>
      <figcaption className="frase-grafico">{frase}</figcaption>
      {verTabela ? <div className="rolar">{tabela}</div> : children}
    </figure>
  );
}

/** Barras horizontais de ocupação (0 a 100%), uma por horário. Uma cor só: o comprimento é o dado. */
function BarrasOcupacao({ dados }: { dados: DadosPainel["ocupacao"] }) {
  const [ref, largura] = useLargura<HTMLDivElement>(560);
  const W = Math.max(280, largura), rot = 48, num = 44, alt = 22, gap = 8;
  const util = W - rot - num - 8;
  const H = dados.length * (alt + gap);
  return (
    <div ref={ref}>
      <svg width={W} height={H + 18} role="img" aria-label="Ocupação média por horário de aula" className="grafico-svg">
        {[50, 100].map((m) => (
          <g key={m}>
            <line x1={rot + (util * m) / 100} x2={rot + (util * m) / 100} y1={0} y2={H} className="grade-linha" strokeDasharray={m === 100 ? "" : "3 4"} />
            <text x={rot + (util * m) / 100} y={H + 14} textAnchor="middle" className="eixo-texto">{m}%</text>
          </g>
        ))}
        {dados.map((d, i) => {
          const y = i * (alt + gap), w = Math.max(4, (util * Math.min(100, d.ocupacao)) / 100);
          return (
            <g key={d.horario} className="marca-hover">
              <title>{`${d.horario}: ${d.ocupacao}% (${d.ocupadas} de ${d.vagas} vagas em ${n(d.aulas, "aula", "aulas")})`}</title>
              <text x={rot - 8} y={y + alt / 2 + 4} textAnchor="end" className="eixo-texto">{d.horario}</text>
              <rect x={rot} y={y} width={util} height={alt} rx={4} className="trilho" />
              <rect x={rot} y={y} width={w} height={alt} rx={4} className={d.ocupacao >= 90 ? "barra barra-forte" : "barra"} />
              <text x={rot + util + 8} y={y + alt / 2 + 4} className="valor-texto">{d.ocupacao}%</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** Colunas lado a lado: esta semana (cor da marca) e a passada (cinza), por dia. */
function ColunasEntradas({ dados }: { dados: DadosPainel["entradas"]["dias"] }) {
  const [ref, largura] = useLargura<HTMLDivElement>(560);
  const W = Math.max(280, largura), H = 180, M = { e: 32, b: 24, t: 16 };
  const max = Math.max(1, ...dados.flatMap((d) => [d.estaSemana ?? 0, d.semanaPassada]));
  const passo = Math.max(1, Math.ceil(max / 4 / 5) * 5), topo = passo * 4;
  const grupo = (W - M.e) / dados.length, barra = Math.min(22, (grupo - 14) / 2);
  const y = (v: number) => M.t + (H - M.t - M.b) * (1 - v / topo);
  return (
    <div ref={ref}>
      <div className="legenda-grafico" aria-hidden>
        <span><i className="cor-esta" />Esta semana</span><span><i className="cor-passada" />Semana passada</span>
      </div>
      <svg width={W} height={H} role="img" aria-label="Entradas por dia: esta semana e a semana passada" className="grafico-svg">
        {[0, 1, 2, 3, 4].map((k) => (
          <g key={k}>
            <line x1={M.e} x2={W} y1={y(k * passo)} y2={y(k * passo)} className="grade-linha" />
            <text x={M.e - 6} y={y(k * passo) + 4} textAnchor="end" className="eixo-texto">{k * passo}</text>
          </g>
        ))}
        {dados.map((d, i) => {
          const x0 = M.e + i * grupo + (grupo - 2 * barra - 2) / 2;
          return (
            <g key={d.data} className="marca-hover">
              <title>{`${d.dia}: ${d.estaSemana === null ? "ainda não chegou" : n(d.estaSemana, "entrada", "entradas")} esta semana · ${n(d.semanaPassada, "entrada", "entradas")} na passada`}</title>
              <rect x={x0 + barra + 2} y={y(d.semanaPassada)} width={barra} height={Math.max(0, y(0) - y(d.semanaPassada))} rx={3} className="barra-passada" />
              {d.estaSemana !== null && <rect x={x0} y={y(d.estaSemana)} width={barra} height={Math.max(0, y(0) - y(d.estaSemana))} rx={3} className="barra" />}
              <text x={x0 + barra + 1} y={H - 6} textAnchor="middle" className={`eixo-texto ${d.hoje ? "hoje" : ""}`}>{d.hoje ? "hoje" : d.dia}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** Mensalidades do mês numa barra só, dividida em recebidas, a vencer e atrasadas (cores de situação + texto). */
function BarraMensalidades({ m, dono }: { m: DadosPainel["mensalidades"]; dono: boolean }) {
  const partes = [
    { chave: "ok", rotulo: "Recebidas", g: m.recebidas, icone: "ok" },
    { chave: "aviso", rotulo: "A vencer", g: m.aVencer, icone: "aviso" },
    { chave: "alerta", rotulo: "Atrasadas", g: m.atrasadas, icone: "alerta" },
  ] as const;
  const total = partes.reduce((s, p) => s + p.g.quantidade, 0) || 1;
  return (
    <>
      <div className="barra-segmentada" aria-hidden>
        {partes.filter((p) => p.g.quantidade).map((p) => <span key={p.chave} className={`seg-${p.chave}`} style={{ flexGrow: p.g.quantidade }} title={`${p.rotulo}: ${p.g.quantidade}`} />)}
      </div>
      <ul className="partes-mensalidades">
        {partes.map((p) => (
          <li key={p.chave}>
            <span className={`ponto seg-${p.chave}`} aria-hidden /><Icone nome={p.icone} tamanho={14} />
            <b>{p.g.quantidade}</b> {p.rotulo.toLowerCase()} <span className="suave">({Math.round((100 * p.g.quantidade) / total)}%)</span>
            {dono && p.g.centavos !== undefined && <span className="valor-dono">{reais(p.g.centavos)}</span>}
          </li>
        ))}
      </ul>
    </>
  );
}

export function Painel({ usuario }: { usuario: Usuario }) {
  const { dados, erro, carregadoEm } = useDados<DadosPainel>("/painel", ["aulas", "acessos", "mensalidades", "estoque", "agentes"], { recarregarMs: 60_000, validar: ehPainel });
  const dono = usuario.papel === "dono";
  if (!dados) return (<><Cabecalho titulo="Como a Arena está" sub="A semana num olhar." />{erro ? <div className="erro">{erro}</div> : <Esqueleto linhas={6} numeros={4} />}</>);

  const { entradas, ocupacao, mensalidades: m, estoque, tarefas, agentes } = dados;
  const variacao = pct(entradas.estaSemana, entradas.semanaPassadaMesmoPeriodo);
  const media = ocupacao.length ? Math.round(ocupacao.reduce((s, o) => s + o.ocupadas, 0) / Math.max(1, ocupacao.reduce((s, o) => s + o.vagas, 0)) * 100) : null;
  const cheio = [...ocupacao].sort((a, b) => b.ocupacao - a.ocupacao)[0];
  const vazio = [...ocupacao].sort((a, b) => a.ocupacao - b.ocupacao)[0];
  const totalMens = m.recebidas.quantidade + m.aVencer.quantidade + m.atrasadas.quantidade;
  const maxAcoes = Math.max(1, ...agentes.map((a) => a.acoes));

  return (
    <>
      <Cabecalho titulo="Como a Arena está" sub="A semana num olhar: aulas, entradas, mensalidades, estoque, equipe e agentes. Só números, nenhum nome." quando={carregadoEm} />

      <div className="numeros">
        <div className="numero"><span><Icone nome="acessos" tamanho={16} />Entradas na semana</span><b><NumeroAnimado valor={entradas.estaSemana} /></b>
          <small>{variacao === null ? "Sem a semana passada para comparar" : `${variacao >= 0 ? "▲" : "▼"} ${Math.abs(variacao)}% sobre os mesmos dias da semana passada`}</small></div>
        <div className="numero"><span><Icone nome="piscina" tamanho={16} />Ocupação das aulas</span><b>{media === null ? "–" : <><NumeroAnimado valor={media} />%</>}</b>
          <small>Média das aulas desta e da próxima semana</small></div>
        <div className={`numero ${m.atrasadas.quantidade ? "alerta-n" : "ok-n"}`}><span><Icone nome="mensalidades" tamanho={16} />Mensalidades atrasadas</span><b><NumeroAnimado valor={m.atrasadas.quantidade} /></b>
          <small>{dono && m.atrasadas.centavos !== undefined ? `${reais(m.atrasadas.centavos)} em aberto` : `de ${totalMens} no mês`}</small></div>
        <div className={`numero ${tarefas.atrasadas ? "aviso-n" : "ok-n"}`}><span><Icone nome="recados" tamanho={16} />Tarefas abertas</span><b><NumeroAnimado valor={tarefas.abertas} /></b>
          <small>{tarefas.atrasadas ? `${tarefas.atrasadas} com prazo vencido` : "Nenhuma atrasada"} · {n(tarefas.feitasNaSemana, "feita", "feitas")} na semana</small></div>
      </div>

      <div className="grade-painel">
        <Figura titulo="Ocupação das aulas por horário"
          frase={cheio && vazio ? `Mais cheio: ${cheio.horario} (${cheio.ocupacao}%). Mais vazio: ${vazio.horario} (${vazio.ocupacao}%). Média das aulas dos últimos 7 dias e dos próximos 7.` : "Ainda sem aulas lidas do Next Fit."}
          tabela={<table className="tabela"><thead><tr><th>Horário</th><th className="dir">Ocupação</th><th className="dir">Vagas usadas</th><th className="dir">Aulas</th></tr></thead>
            <tbody>{ocupacao.map((o) => <tr key={o.horario}><td>{o.horario}</td><td className="dir">{o.ocupacao}%</td><td className="dir">{o.ocupadas} de {o.vagas}</td><td className="dir">{o.aulas}</td></tr>)}</tbody></table>}>
          {ocupacao.length ? <BarrasOcupacao dados={ocupacao} /> : <p className="suave">Sem aulas para mostrar.</p>}
        </Figura>

        <Figura titulo="Entradas na catraca por dia"
          frase={variacao === null ? `${n(entradas.estaSemana, "entrada", "entradas")} nesta semana.` : `${n(entradas.estaSemana, "entrada", "entradas")} nesta semana, ${variacao >= 0 ? `${variacao}% a mais` : `${Math.abs(variacao)}% a menos`} que nos mesmos dias da semana passada (${entradas.semanaPassadaMesmoPeriodo}).`}
          tabela={<table className="tabela"><thead><tr><th>Dia</th><th className="dir">Esta semana</th><th className="dir">Semana passada</th></tr></thead>
            <tbody>{entradas.dias.map((d) => <tr key={d.data}><td>{d.dia}{d.hoje ? " (hoje)" : ""}</td><td className="dir">{d.estaSemana ?? "–"}</td><td className="dir">{d.semanaPassada}</td></tr>)}</tbody></table>}>
          <ColunasEntradas dados={entradas.dias} />
        </Figura>

        <Figura titulo="Mensalidades deste mês"
          frase={totalMens ? `${m.recebidas.quantidade} de ${totalMens} já recebidas; ${n(m.aVencer.quantidade, "ainda vence", "ainda vencem")} e ${n(m.atrasadas.quantidade, "está atrasada", "estão atrasadas")}.` : "Nenhuma mensalidade com vencimento neste mês."}
          tabela={<table className="tabela"><thead><tr><th>Situação</th><th className="dir">Quantidade</th>{dono && <th className="dir">Valor</th>}</tr></thead>
            <tbody>{([["Recebidas", m.recebidas], ["A vencer", m.aVencer], ["Atrasadas", m.atrasadas]] as const).map(([r, g]) => <tr key={r}><td>{r}</td><td className="dir">{g.quantidade}</td>{dono && <td className="dir">{reais(g.centavos ?? 0)}</td>}</tr>)}</tbody></table>}>
          <BarraMensalidades m={m} dono={dono} />
        </Figura>

        <section className="cartao figura-painel">
          <h2 style={{ margin: 0 }}>Estoque</h2>
          <p className="frase-grafico">{estoque.zerados || estoque.abaixo ? `${n(estoque.zerados + estoque.abaixo, "item precisa", "itens precisam")} de reposição, de ${estoque.itens} no total.` : `Os ${estoque.itens} itens estão acima do mínimo.`}</p>
          <div className="linha" style={{ gap: 8, flexWrap: "wrap" }}>
            {estoque.zerados > 0 && <Etiqueta tom="alerta">{n(estoque.zerados, "zerado", "zerados")}</Etiqueta>}
            {estoque.abaixo > 0 && <Etiqueta tom="aviso">{n(estoque.abaixo, "abaixo do mínimo", "abaixo do mínimo")}</Etiqueta>}
            <Etiqueta tom="ok">{n(estoque.itens - estoque.zerados - estoque.abaixo, "em dia", "em dia")}</Etiqueta>
          </div>
          <a className="botao sec" href="#estoque" style={{ marginTop: 12, alignSelf: "start" }}>Abrir o estoque</a>
        </section>

        <Figura titulo="O que os agentes fizeram (7 dias)"
          frase={agentes.length ? `${n(agentes.reduce((s, a) => s + a.acoes, 0), "ação registrada", "ações registradas")} no Diário. Quem mais trabalhou: ${NOME_AGENTE[agentes[0]!.agente] ?? agentes[0]!.agente}.` : "Nenhuma ação de agente nos últimos 7 dias."}
          tabela={<table className="tabela"><thead><tr><th>Agente</th><th className="dir">Ações</th></tr></thead>
            <tbody>{agentes.map((a) => <tr key={a.agente}><td>{NOME_AGENTE[a.agente] ?? a.agente}</td><td className="dir">{a.acoes}</td></tr>)}</tbody></table>}>
          <ul className="lista-agentes-acoes">
            {agentes.map((a) => (
              <li key={a.agente}>
                <span>{NOME_AGENTE[a.agente] ?? a.agente}</span>
                <span className="trilho-html"><span style={{ width: `${(100 * a.acoes) / maxAcoes}%`, background: ehAgente(a.agente) ? VISUAL[a.agente].cor : "var(--marca)" }} /></span>
                <b>{a.acoes}</b>
              </li>
            ))}
          </ul>
        </Figura>
      </div>

      <IndicadoresMes />
    </>
  );
}

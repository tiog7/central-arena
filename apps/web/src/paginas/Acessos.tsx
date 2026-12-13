import { useState } from "react";
import { dataBr, useDados } from "../tempoReal";
import { Cabecalho, Esqueleto, NumeroAnimado, Vazio, useLargura } from "../visual/componentes";
import { Icone } from "../visual/Icone";
import { MapaCalor, useMapaCalor } from "../visual/MapaCalor";

type Painel = {
  dia: string; total: number; negados: number; totalSemanaPassada: number;
  porHora: { hora: number; hoje: number; semanaPassada: number }[];
  sumidos: { nome: string; ultimaEntrada: string; dias: number }[];
  historicoDesde: string | null;
};
const valido = (x: unknown): x is Painel => !!x && typeof x === "object" && Array.isArray((x as Painel).porHora) && Array.isArray((x as Painel).sumidos);

/** Barras de hoje por hora, com um traço marcando o mesmo dia da semana passada. Um eixo só. */
function GraficoHoras({ dados }: { dados: Painel["porHora"] }) {
  const [foco, setFoco] = useState<number | null>(null);
  const [ref, largura] = useLargura<HTMLDivElement>(680);
  const max = Math.max(4, ...dados.flatMap((d) => [d.hoje, d.semanaPassada]));
  const topo = Math.ceil(max / 4) * 4;
  const W = Math.max(300, largura), H = W < 520 ? 200 : 220, M = { e: 32, d: 8, t: 12, b: 26 };
  const larg = (W - M.e - M.d) / dados.length;
  const y = (v: number) => M.t + (H - M.t - M.b) * (1 - v / topo);
  const marcas = [0, topo / 4, topo / 2, (3 * topo) / 4, topo];
  const f = foco !== null ? dados[foco] : null;
  return (
    <div className="grafico" ref={ref}>
      <div className="legenda">
        <span><i className="sw-hoje" />Hoje</span>
        <span><i className="sw-passada" />Mesmo dia, semana passada</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Entradas por hora hoje comparadas com a semana passada" onMouseLeave={() => setFoco(null)}>
        {marcas.map((m) => (
          <g key={m}>
            <line x1={M.e} x2={W - M.d} y1={y(m)} y2={y(m)} className="grade-linha" />
            <text x={M.e - 6} y={y(m) + 4} textAnchor="end" className="eixo">{m}</text>
          </g>
        ))}
        {dados.map((d, i) => {
          const x = M.e + i * larg;
          const bw = Math.max(6, larg - 8);
          const bx = x + (larg - bw) / 2;
          return (
            <g key={d.hora} onMouseEnter={() => setFoco(i)} onFocus={() => setFoco(i)} tabIndex={0}>
              <rect x={x} y={M.t} width={larg} height={H - M.t - M.b} fill="transparent" />
              {d.hoje > 0 && <path className="barra-hoje" d={`M${bx},${y(0)} V${y(d.hoje) + 4} q0,-4 4,-4 h${bw - 8} q4,0 4,4 V${y(0)} Z`} opacity={foco === null || foco === i ? 1 : 0.55} />}
              {d.semanaPassada > 0 && <line className="traco-passada" x1={bx - 2} x2={bx + bw + 2} y1={y(d.semanaPassada)} y2={y(d.semanaPassada)} />}
              {i % (W < 520 ? 3 : 2) === 0 && <text x={x + larg / 2} y={H - 8} textAnchor="middle" className="eixo">{d.hora}h</text>}
            </g>
          );
        })}
      </svg>
      {f && (
        <div className="dica" style={{ left: `${((M.e + (foco! + 0.5) * larg) / W) * 100}%` }}>
          <b>{f.hora}h às {f.hora + 1}h</b>
          <span>Hoje: {f.hoje}</span>
          <span>Semana passada: {f.semanaPassada}</span>
        </div>
      )}
    </div>
  );
}

export function Acessos() {
  const { dados, erro, carregadoEm } = useDados<Painel>("/dados/acessos/painel", ["acessos"], { recarregarMs: 5 * 60_000, validar: valido });
  const [tabela, setTabela] = useState(false);
  const [tabelaMapa, setTabelaMapa] = useState(false);
  const mapa = useMapaCalor(dados?.dia ?? null);
  const diff = dados ? dados.total - dados.totalSemanaPassada : 0;
  const diasHistorico = dados?.historicoDesde ? Math.floor((Date.now() - new Date(dados.historicoDesde).getTime()) / 86400_000) : 0;
  return (
    <>
      <Cabecalho titulo="Acessos" sub="Entradas na catraca (natação e hidroginástica), lidas de Relatórios > Clientes > Acessos." quando={carregadoEm} />
      {erro && <div className="erro">{erro}</div>}
      {!dados && !erro && <Esqueleto numeros={3} linhas={6} />}
      {dados && (
        <>
          <div className="numeros">
            <div className="numero"><span><Icone nome="acessos" tamanho={16} />Entradas hoje</span><b><NumeroAnimado valor={dados.total} /></b>
              <small>{diff === 0 ? "igual à semana passada" : `${diff > 0 ? "▲" : "▼"} ${Math.abs(diff)} vs. semana passada (${dados.totalSemanaPassada})`}</small></div>
            <div className={`numero ${dados.negados ? "alerta-n" : ""}`}><span><Icone nome="alerta" tamanho={16} />Negadas na catraca</span><b><NumeroAnimado valor={dados.negados} /></b></div>
            <div className={`numero ${dados.sumidos.length ? "aviso-n" : "ok-n"}`}><span><Icone nome="aviso" tamanho={16} />Sumidos há +14 dias</span><b><NumeroAnimado valor={dados.sumidos.length} /></b></div>
          </div>
          <section className="cartao">
            <div className="linha" style={{ justifyContent: "space-between" }}>
              <h2 style={{ margin: 0 }}>Entradas por hora</h2>
              <button className="sec pequeno" onClick={() => setTabela((t) => !t)}>{tabela ? "Ver gráfico" : "Ver tabela"}</button>
            </div>
            {tabela ? (
              <div className="rolar"><table className="tabela">
                <thead><tr><th>Hora</th><th>Hoje</th><th>Semana passada</th></tr></thead>
                <tbody>{dados.porHora.map((h) => <tr key={h.hora}><td>{h.hora}h</td><td>{h.hoje}</td><td>{h.semanaPassada}</td></tr>)}</tbody>
              </table></div>
            ) : <GraficoHoras dados={dados.porHora} />}
          </section>
          <section className="cartao">
            <div className="linha" style={{ justifyContent: "space-between" }}>
              <h2 style={{ margin: 0 }}>Movimento da semana</h2>
              <button className="sec pequeno" onClick={() => setTabelaMapa((t) => !t)}>{tabelaMapa ? "Ver mapa" : "Ver tabela"}</button>
            </div>
            {mapa.erro && <div className="erro">{mapa.erro}</div>}
            {!mapa.mapa && !mapa.erro && <Esqueleto linhas={4} />}
            {mapa.mapa && (mapa.mapa.max > 0
              ? <MapaCalor mapa={mapa.mapa} tabela={tabelaMapa} />
              : <Vazio titulo="Ainda sem histórico" texto="O mapa aparece depois dos primeiros dias de leituras de acessos." />)}
          </section>
          <section className="cartao">
            <h2>Alunos sumidos (mais de 14 dias sem entrar)</h2>
            {diasHistorico < 14 && (
              <p className="suave">A Central guarda os acessos desde {dataBr(dados.historicoDesde)}. Esta lista fica completa depois de 14 dias de leituras.</p>
            )}
            {dados.sumidos.length ? (
              <ul className="lista-pessoas">
                {dados.sumidos.map((s) => <li key={s.nome}><span>{s.nome}</span><span className="suave">{s.dias} dias · última entrada {dataBr(s.ultimaEntrada)}</span></li>)}
              </ul>
            ) : diasHistorico >= 14 && <Vazio titulo="Ninguém sumido" texto="Todos os alunos entraram nos últimos 14 dias." />}
          </section>
        </>
      )}
    </>
  );
}

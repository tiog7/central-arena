import { useState } from "react";
import { reais } from "../api";
import { useLargura } from "./componentes";

export type Semana = { inicio: string; recebidoCentavos: number; quantidade: number; atual: boolean };
export const semanasValidas = (x: unknown): x is Semana[] =>
  Array.isArray(x) && x.every((s) => s && typeof s === "object" && typeof (s as Semana).inicio === "string" && typeof (s as Semana).recebidoCentavos === "number");

const diaMes = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const curto = (c: number) => {
  const v = c / 100;
  return v >= 1000 ? `R$ ${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil` : `R$ ${Math.round(v)}`;
};

/** Recebido por semana (uma série, um eixo). A semana atual fica tracejada porque ainda não fechou. */
export function GraficoSemanas({ dados, tabela }: { dados: Semana[]; tabela: boolean }) {
  const [foco, setFoco] = useState<number | null>(null);
  const [ref, largura] = useLargura<HTMLDivElement>(680);
  if (tabela) {
    return (
      <div className="rolar"><table className="tabela">
        <thead><tr><th>Semana de</th><th className="dir">Recebido</th><th className="dir">Pagamentos</th></tr></thead>
        <tbody>{[...dados].reverse().map((s) => (
          <tr key={s.inicio}>
            <td>{diaMes(s.inicio)}{s.atual ? " (em andamento)" : ""}</td>
            <td className="dir" data-rotulo="Recebido">{reais(s.recebidoCentavos)}</td>
            <td className="dir" data-rotulo="Pagamentos">{s.quantidade}</td>
          </tr>
        ))}</tbody>
      </table></div>
    );
  }
  const max = Math.max(1, ...dados.map((d) => d.recebidoCentavos));
  // topo "redondo" para as marcas do eixo
  const passo = Math.pow(10, Math.floor(Math.log10(max / 4)));
  const topo = Math.ceil(max / 4 / passo) * passo * 4;
  const W = Math.max(300, largura), H = W < 520 ? 200 : 220, M = { e: W < 520 ? 58 : 64, d: 8, t: 12, b: 26 };
  const larg = (W - M.e - M.d) / dados.length;
  const y = (v: number) => M.t + (H - M.t - M.b) * (1 - v / topo);
  const marcas = [0, topo / 4, topo / 2, (3 * topo) / 4, topo];
  const f = foco !== null ? dados[foco] : null;
  const ultimaFechada = dados.length >= 2 ? dados[dados.length - 2] : null;
  return (
    <div className="grafico" ref={ref}>
      <div className="legenda">
        <span><i className="sw-hoje" />Recebido na semana</span>
        <span><i className="sw-parcial" />Semana em andamento</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label={`Valor recebido por semana nas últimas ${dados.length} semanas${ultimaFechada ? `; semana de ${diaMes(ultimaFechada.inicio)}: ${reais(ultimaFechada.recebidoCentavos)}` : ""}`} onMouseLeave={() => setFoco(null)}>
        {marcas.map((m) => (
          <g key={m}>
            <line x1={M.e} x2={W - M.d} y1={y(m)} y2={y(m)} className="grade-linha" />
            <text x={M.e - 8} y={y(m) + 4} textAnchor="end" className="eixo">{curto(m)}</text>
          </g>
        ))}
        {dados.map((d, i) => {
          const x = M.e + i * larg;
          const bw = Math.max(6, Math.min(36, larg - 10));
          const bx = x + (larg - bw) / 2;
          const h = y(0) - y(d.recebidoCentavos);
          const r = Math.min(4, h);
          const caminho = `M${bx},${y(0)} V${y(d.recebidoCentavos) + r} q0,-${r} ${r},-${r} h${bw - 2 * r} q${r},0 ${r},${r} V${y(0)} Z`;
          return (
            <g key={d.inicio} role="img" onMouseEnter={() => setFoco(i)} onFocus={() => setFoco(i)} onBlur={() => setFoco(null)} tabIndex={0}
              aria-label={`Semana de ${diaMes(d.inicio)}: ${reais(d.recebidoCentavos)}${d.atual ? ", em andamento" : ""}`}>
              <rect x={x} y={M.t} width={larg} height={H - M.t - M.b} fill="transparent" />
              {d.recebidoCentavos > 0 && <path className={d.atual ? "barra-parcial" : "barra-hoje"} d={caminho} opacity={foco === null || foco === i ? 1 : 0.55} />}
              {((W < 520 ? i % 3 === (dados.length - 1) % 3 : i % 2 === dados.length % 2) || d.atual) && <text x={x + larg / 2} y={H - 8} textAnchor="middle" className="eixo">{diaMes(d.inicio)}</text>}
            </g>
          );
        })}
      </svg>
      {f && (
        <div className="dica" style={{ left: `${((M.e + (foco! + 0.5) * larg) / W) * 100}%` }}>
          <b>Semana de {diaMes(f.inicio)}{f.atual ? " (em andamento)" : ""}</b>
          <span>{reais(f.recebidoCentavos)}</span>
          <span>{f.quantidade} {f.quantidade === 1 ? "pagamento" : "pagamentos"}</span>
        </div>
      )}
    </div>
  );
}

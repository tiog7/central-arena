import { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import { horaNumero } from "../tempoReal";

/**
 * Mapa de calor dia da semana x hora das entradas na catraca, com a média das últimas 4 semanas.
 * Usa a rota que já existe (/dados/acessos?dia=), um dia por vez; dias passados ficam guardados na sessão.
 */

const DIAS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const DIAS_LONGOS = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];
const HORAS = Array.from({ length: 17 }, (_, i) => i + 6); // 6h às 22h
const SEMANAS = 4;
const fmtDia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });

type Entrada = { dataHora: string; liberado: boolean };
type RespostaDia = { acessos: Entrada[] };

/** Índice 0 = segunda ... 6 = domingo. */
const diaDaSemana = (dia: string) => (new Date(`${dia}T12:00:00Z`).getUTCDay() + 6) % 7;

async function horasDoDia(dia: string, hoje: string): Promise<number[]> {
  const chave = `arena-mapa-${dia}`;
  if (dia !== hoje) {
    const salvo = sessionStorage.getItem(chave);
    if (salvo) try { return JSON.parse(salvo) as number[]; } catch { /* refaz */ }
  }
  const r = await api<RespostaDia>(`/dados/acessos?dia=${dia}`);
  const porHora = new Array(24).fill(0) as number[];
  for (const a of Array.isArray(r?.acessos) ? r.acessos : []) if (a.liberado) porHora[horaNumero(new Date(a.dataHora))]++;
  if (dia !== hoje) sessionStorage.setItem(chave, JSON.stringify(porHora));
  return porHora;
}

export type Mapa = { media: number[][]; max: number; dias: number };

export function useMapaCalor(versao: unknown) {
  const [mapa, setMapa] = useState<Mapa | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    const hoje = fmtDia.format(new Date());
    const dias = Array.from({ length: SEMANAS * 7 }, (_, k) => fmtDia.format(new Date(Date.now() - (k + 1) * 86400_000)));
    (async () => {
      // espera a tela principal aparecer antes de buscar o histórico
      await new Promise((ok) => setTimeout(ok, 1200));
      if (!vivo) return;
      const soma = DIAS.map(() => new Array(24).fill(0) as number[]);
      const conta = new Array(7).fill(0) as number[];
      // 4 pedidos por vez, para não sobrecarregar o servidor
      for (let i = 0; i < dias.length; i += 4) {
        const lote = dias.slice(i, i + 4);
        const res = await Promise.all(lote.map((d) => horasDoDia(d, hoje)));
        res.forEach((h, j) => {
          const w = diaDaSemana(lote[j]);
          conta[w]++;
          h.forEach((v, hr) => { soma[w][hr] += v; });
        });
        if (!vivo) return;
      }
      const media = soma.map((linha, w) => linha.map((v) => (conta[w] ? v / conta[w] : 0)));
      const max = Math.max(0, ...media.flatMap((l) => HORAS.map((h) => l[h])));
      if (vivo) { setMapa({ media, max, dias: dias.length }); setErro(null); }
    })().catch((e: Error) => { if (vivo) setErro(e.message); });
    return () => { vivo = false; };
  }, [versao]);
  return { mapa, erro };
}

const fmt = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
/** 5 faixas de um mesmo azul, do claro ao forte. */
const faixa = (v: number, max: number) => (v <= 0 || max <= 0 ? 0 : Math.min(5, Math.ceil((v / max) * 5)));

export function MapaCalor({ mapa, tabela }: { mapa: Mapa; tabela: boolean }) {
  const [foco, setFoco] = useState<{ d: number; h: number } | null>(null);
  const limites = useMemo(() => [1, 2, 3, 4, 5].map((k) => (mapa.max * k) / 5), [mapa.max]);

  if (tabela) {
    return (
      <div className="rolar"><table className="tabela tabela-mapa">
        <thead><tr><th>Hora</th>{DIAS.map((d) => <th key={d} className="dir">{d}</th>)}</tr></thead>
        <tbody>{HORAS.map((h) => (
          <tr key={h}><td>{h}h</td>{DIAS.map((d, w) => <td key={d} className="dir" data-rotulo={d}>{fmt(mapa.media[w][h])}</td>)}</tr>
        ))}</tbody>
      </table></div>
    );
  }

  const f = foco ? mapa.media[foco.d][foco.h] : 0;
  return (
    <div className="mapa-calor" onMouseLeave={() => setFoco(null)}>
      <div className="mapa-grade" role="group" aria-label={`Média de entradas por dia da semana e hora nas últimas ${SEMANAS} semanas. Use "Ver tabela" para os números.`}>
        <span />
        {HORAS.map((h) => <span key={h} className="mapa-hora">{h % 2 === 0 ? `${h}h` : ""}</span>)}
        {DIAS.map((d, w) => (
          <div key={d} className="mapa-linha" style={{ display: "contents" }}>
            <span className="mapa-dia">{d}</span>
            {HORAS.map((h) => {
              const v = mapa.media[w][h];
              const ativo = foco?.d === w && foco?.h === h;
              return (
                <i
                  key={h}
                  role="img"
                  className={`mapa-celula f${faixa(v, mapa.max)}${ativo ? " ativa" : ""}`}
                  tabIndex={0}
                  aria-label={`${DIAS_LONGOS[w]}, ${h}h: média de ${fmt(v)} entradas`}
                  onMouseEnter={() => setFoco({ d: w, h })}
                  onFocus={() => setFoco({ d: w, h })}
                  onBlur={() => setFoco(null)}
                />
              );
            })}
          </div>
        ))}
      </div>
      <div className="mapa-rodape">
        <div className="mapa-escala" aria-hidden>
          <span>menos</span>
          {[1, 2, 3, 4, 5].map((k) => <i key={k} className={`mapa-celula f${k}`} title={`até ${fmt(limites[k - 1])}`} />)}
          <span>mais</span>
        </div>
        <span className="mapa-dica" aria-live="polite">
          {foco ? <><b>{DIAS_LONGOS[foco.d]}, {foco.h}h às {foco.h + 1}h</b> · média de {fmt(f)} {f === 1 ? "entrada" : "entradas"}</> : `Média das últimas ${SEMANAS} semanas. Passe o mouse ou toque num quadrinho.`}
        </span>
      </div>
    </div>
  );
}

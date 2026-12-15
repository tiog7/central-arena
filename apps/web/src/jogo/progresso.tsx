import { useDados } from "../tempoReal";

/** Barras de saúde da Arena: porcentagem com texto ao lado (nunca só a cor). Só contagens. */
export type Barra = { id: "caixa" | "casa" | "despensa" | "vitrine"; nome: string; pct: number | null; texto: string };
export const ehBarras = (x: unknown): x is Barra[] => Array.isArray(x) && x.every((b) => b && typeof b.id === "string");

const tomDe = (pct: number | null) => (pct === null ? "vazio" : pct >= 80 ? "ok" : pct >= 50 ? "aviso" : "alerta");

export function BarrasSaude({ compacta = false }: { compacta?: boolean }) {
  const { dados } = useDados<Barra[]>("/jogo/saude", ["mensalidades", "aulas", "estoque", "agentes", "jogo"], { validar: ehBarras, recarregarMs: 5 * 60_000 });
  // enquanto carrega, guarda o lugar das quatro barras (a tela não pula quando os números chegam)
  if (!dados) return (
    <ul className={`saude${compacta ? " compacta" : ""}`} aria-hidden="true">
      {["Caixa", "Casa cheia", "Despensa", "Vitrine"].map((n) => (
        <li key={n} className="saude-vazio"><div className="saude-topo"><b>{n}</b><span>–</span></div><div className="saude-barra"><i style={{ width: 0 }} /></div><span className="saude-texto">Carregando…</span></li>
      ))}
    </ul>
  );
  return (
    <ul className={`saude${compacta ? " compacta" : ""}`} aria-label="Saúde da Arena">
      {dados.map((b) => (
        <li key={b.id} className={`saude-${tomDe(b.pct)}`}>
          <div className="saude-topo"><b>{b.nome}</b><span>{b.pct === null ? "–" : `${b.pct}%`}</span></div>
          <div className="saude-barra" role="meter" aria-label={b.nome} aria-valuemin={0} aria-valuemax={100} aria-valuenow={b.pct ?? 0} aria-valuetext={b.pct === null ? "Sem dados ainda" : `${b.pct}%. ${b.texto}`}>
            <i style={{ width: `${b.pct ?? 0}%` }} />
          </div>
          <span className="saude-texto">{b.texto}</span>
        </li>
      ))}
    </ul>
  );
}

// ---------- Medalhas das conquistas (pixel art própria, 9x9) ----------
const GLIFOS: Record<string, string[]> = {
  estrela: ["....x....", "....x....", "...xxx...", "xxxxxxxxx", ".xxxxxxx.", "..xxxxx..", "..xx.xx..", ".xx...xx.", "........."],
  moeda: ["..xxxxx..", ".xx...xx.", "xx..x..xx", "xx.xxx.xx", "xx..x..xx", "xx.xxx.xx", "xx..x..xx", ".xx...xx.", "..xxxxx.."],
  trofeu: ["xxxxxxxxx", "x.xxxxx.x", "x.xxxxx.x", ".xxxxxxx.", "..xxxxx..", "...xxx...", "....x....", "..xxxxx..", "..xxxxx.."],
  raio: [".....xx..", "....xx...", "...xx....", "..xxxxx..", "....xx...", "...xx....", "..xx.....", ".xx......", "........."],
  porta: ["..xxxxx..", "..x...x..", "..x...x..", "..x...x..", "..x..xx..", "..x...x..", "..x...x..", "..x...x..", "xxxxxxxxx"],
  claquete: ["x.x.x.x.x", "xxxxxxxxx", ".........", "xxxxxxxxx", "x.......x", "x.......x", "x.......x", "xxxxxxxxx", "........."],
  caixa: ["...xxx...", ".xx...xx.", "x...x...x", "xx.....xx", "x.xx.xx.x", "x...x...x", "x...x...x", ".xx.x.xx.", "...xxx..."],
  escudo: ["xxxxxxxxx", "x.......x", "x...x...x", "x..xxx..x", "x...x...x", ".x.....x.", "..x...x..", "...x.x...", "....x...."],
};

export function Medalha({ icone, ganha, tamanho = 48 }: { icone: string; ganha: boolean; tamanho?: number }) {
  const g = GLIFOS[icone] ?? GLIFOS.estrela;
  return (
    <svg className={`medalha${ganha ? " ganha" : ""}`} width={tamanho} height={tamanho} viewBox="-3 -3 15 15" shapeRendering="crispEdges" aria-hidden="true">
      <rect x={-3} y={-3} width={15} height={15} rx={3} className="medalha-fundo" />
      {g.flatMap((linha, y) => [...linha].map((ch, x) => (ch === "x" ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} className="medalha-glifo" /> : null)))}
    </svg>
  );
}

/** O que cada nível libera (só visual, nunca função). */
export const DESBLOQUEIOS = [
  { nivel: 2, texto: "Bandeirinhas sobre a piscina" },
  { nivel: 3, texto: "Boias coloridas na água" },
  { nivel: 4, texto: "Plantas novas na recepção e no jardim" },
  { nivel: 5, texto: "Enfeite da estação no mapa" },
  { nivel: 6, texto: "Lâmpadas de festa no jardim" },
];

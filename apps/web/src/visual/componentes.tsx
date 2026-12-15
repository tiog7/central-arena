import { ReactNode, useEffect, useRef, useState } from "react";
import { Icone } from "./Icone";

/** Número que conta suavemente até o valor novo quando ele muda. */
export function NumeroAnimado({ valor, formato = (n) => String(Math.round(n)) }: { valor: number; formato?: (n: number) => string }) {
  const [mostrado, setMostrado] = useState(valor);
  const atual = useRef(valor);
  useEffect(() => {
    const de = atual.current, para = valor;
    if (de === para) return;
    const reduzir = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduzir || typeof requestAnimationFrame !== "function") { atual.current = para; setMostrado(para); return; }
    const t0 = performance.now(), dur = 450;
    let raf = 0;
    const passo = (t: number) => {
      const k = Math.min(1, (t - t0) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      const v = de + (para - de) * e;
      atual.current = v;
      setMostrado(v);
      if (k < 1) raf = requestAnimationFrame(passo);
      else atual.current = para;
    };
    raf = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(raf);
  }, [valor]);
  return <span className="num-animado">{formato(mostrado)}</span>;
}

export type Tom = "ok" | "aviso" | "alerta" | "info";
const ICONE_TOM: Record<Tom, string> = { ok: "ok", aviso: "aviso", alerta: "alerta", info: "info" };

/** Etiqueta de status: sempre ícone + texto, nunca só cor. */
export function Etiqueta({ tom, children }: { tom: Tom; children: ReactNode }) {
  return <span className={`etiqueta ${tom}`}><Icone nome={ICONE_TOM[tom]} tamanho={14} />{children}</span>;
}

/** Bloco de carregamento no formato do conteúdo que vai chegar. */
export function Esqueleto({ linhas = 3, numeros = 0 }: { linhas?: number; numeros?: number }) {
  return (
    <div className="esqueleto" aria-busy="true" aria-label="Carregando">
      {numeros > 0 && <div className="numeros">{Array.from({ length: numeros }, (_, i) => <div key={i} className="numero sk" />)}</div>}
      <div className="cartao">{Array.from({ length: linhas }, (_, i) => <div key={i} className="sk-linha" style={{ width: `${90 - (i % 3) * 18}%` }} />)}</div>
    </div>
  );
}

// ---------- Desenhos em pixel art para estados vazios (originais, feitos em grade) ----------

const PALETA: Record<string, string> = {
  k: "#1d3d5e", w: "#ffffff", c: "#e8573c", C: "#ff8a73", b: "#4a8fd0", l: "#8ccff5", d: "#2f6fae", y: "#f3b546", g: "#2bb3a3", s: "#d6e3ef",
};
const DESENHOS: Record<string, string[]> = {
  boia: [
    "....kkkkkk....",
    "..kkcCCwwckk..",
    ".kcCCkkkkwwck.",
    ".kCCk....kwwk.",
    "kcCk......kwck",
    "kwwk......kcck",
    "kwwk......kCck",
    "kcwk......kCck",
    ".kcck....kcck.",
    ".kccCkkkkwwck.",
    "..kkcCCwwckk..",
    "....kkkkkk....",
  ],
  caixa: [
    "..kkkkkkkkkk..",
    ".kyyyyyyyyyyk.",
    "kyyyyyyyyyyyyk",
    "kkkkkkkkkkkkkk",
    "kyyyyykkyyyyyk",
    "kyyyyykwkyyyyk",
    "kyyyyykkyyyyyk",
    "kyyyyyyyyyyyyk",
    "kyyyyyyyyyyyyk",
    ".kkkkkkkkkkkk.",
  ],
  ondas: [
    "..............",
    "..ll.....ll...",
    ".lbbl...lbbl..",
    "lb..bl.lb..bl.",
    "......l......l",
    "..dd.....dd...",
    ".dbbd...dbbd..",
    "db..bd.db..bd.",
    "......d......d",
  ],
};

export function PixelArt({ desenho, escala = 5, className }: { desenho: keyof typeof DESENHOS; escala?: number; className?: string }) {
  const g = DESENHOS[desenho];
  const w = g[0].length, h = g.length;
  return (
    <svg className={className} width={w * escala} height={h * escala} viewBox={`0 0 ${w} ${h}`} shapeRendering="crispEdges" aria-hidden>
      {g.flatMap((linha, y) => [...linha].map((ch, x) => (PALETA[ch] ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={PALETA[ch]} /> : null)))}
    </svg>
  );
}

/** Objetos 3D (arte/objetos.py) que substituem a pixel art nas telas vazias. */
const OBJETOS_3D: Record<string, true> = { boia: true, ondas: true, caixa: true };

export function Vazio({ desenho = "boia", titulo, texto }: { desenho?: keyof typeof DESENHOS; titulo: string; texto?: string }) {
  return (
    <div className="vazio">
      {desenho in OBJETOS_3D
        ? <img className="flutua vazio-arte" src={`/arte/objetos/${desenho}.webp`} alt="" width={96} height={96} loading="lazy" decoding="async" />
        : <PixelArt desenho={desenho} className="flutua" />}
      <strong>{titulo}</strong>
      {texto && <span>{texto}</span>}
    </div>
  );
}

/** Mostra "Atualizado agora" por alguns segundos quando o painel se atualiza sozinho. */
export function AtualizadoAgora({ quando }: { quando: Date | null }) {
  const [visivel, setVisivel] = useState(false);
  const primeira = useRef(true);
  useEffect(() => {
    if (!quando) return;
    if (primeira.current) { primeira.current = false; return; }
    setVisivel(true);
    const t = setTimeout(() => setVisivel(false), 3500);
    return () => clearTimeout(t);
  }, [quando]);
  return <span className={`atualizado ${visivel ? "on" : ""}`} aria-live="polite">{visivel ? "Atualizado agora" : ""}</span>;
}

/** Cabeçalho padrão de página: título, subtítulo e ações à direita. */
export function Cabecalho({ titulo, sub, children, quando }: { titulo: string; sub?: string; children?: ReactNode; quando?: Date | null }) {
  return (
    <header className="cabecalho">
      <div>
        <h1>{titulo}</h1>
        {sub && <p className="sub">{sub}</p>}
      </div>
      <div className="cabecalho-acoes">
        {quando !== undefined && <AtualizadoAgora quando={quando} />}
        {children}
      </div>
    </header>
  );
}

// ---------- Tabela com busca e ordenação ----------

export interface Coluna<T> {
  titulo: string;
  /** Valor usado para ordenar (e buscar, se for texto). */
  valor?: (x: T) => string | number;
  render: (x: T) => ReactNode;
  alinhar?: "direita";
}

export function Tabela<T>({ linhas, colunas, chave, busca, vazio, classeLinha, ordemInicial }: {
  linhas: T[]; colunas: Coluna<T>[]; chave: (x: T) => string; busca?: (x: T) => string; vazio?: ReactNode;
  classeLinha?: (x: T) => string; ordemInicial?: { coluna: number; desc?: boolean };
}) {
  const [termo, setTermo] = useState("");
  const [ordem, setOrdem] = useState<{ coluna: number; desc: boolean } | null>(ordemInicial ? { coluna: ordemInicial.coluna, desc: !!ordemInicial.desc } : null);
  const norm = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  let lista = busca && termo ? linhas.filter((l) => norm(busca(l)).includes(norm(termo))) : linhas;
  if (ordem && colunas[ordem.coluna]?.valor) {
    const v = colunas[ordem.coluna].valor!;
    lista = [...lista].sort((a, b) => {
      const x = v(a), y = v(b);
      const r = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "pt-BR");
      return ordem.desc ? -r : r;
    });
  }
  const clicar = (i: number) => setOrdem((o) => (o?.coluna === i ? { coluna: i, desc: !o.desc } : { coluna: i, desc: false }));
  return (
    <div className="tabela-bloco">
      {busca && linhas.length > 5 && (
        <div className="busca"><Icone nome="busca" tamanho={18} /><input type="search" placeholder="Buscar por nome" value={termo} onChange={(e) => setTermo(e.target.value)} aria-label="Buscar" /></div>
      )}
      {lista.length ? (
        <div className="rolar">
          <table className="tabela">
            <thead><tr>{colunas.map((c, i) => (
              <th key={c.titulo} className={c.alinhar === "direita" ? "dir" : ""} aria-sort={ordem?.coluna === i ? (ordem.desc ? "descending" : "ascending") : undefined}>
                {c.valor ? <button className="ordenar" onClick={() => clicar(i)}>{c.titulo}{ordem?.coluna === i ? (ordem.desc ? " ↓" : " ↑") : ""}</button> : c.titulo}
              </th>
            ))}</tr></thead>
            <tbody>{lista.map((l) => (
              <tr key={chave(l)} className={classeLinha?.(l)}>{colunas.map((c) => <td key={c.titulo} data-rotulo={c.titulo} className={c.alinhar === "direita" ? "dir" : ""}>{c.render(l)}</td>)}</tr>
            ))}</tbody>
          </table>
        </div>
      ) : termo ? <p className="suave">Ninguém com "{termo}".</p> : vazio}
    </div>
  );
}

/** Largura real de um elemento (para gráficos SVG com texto no tamanho certo em qualquer tela). */
export function useLargura<T extends HTMLElement>(inicial: number) {
  const ref = useRef<T>(null);
  const [largura, setLargura] = useState(inicial);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => { const w = Math.round(e.contentRect.width); if (w > 0) setLargura(w); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, largura] as const;
}

import { useEffect, useRef, useState } from "react";
import { periodoDe } from "../piscina/cenario";
import { horaNumero } from "../tempoReal";
import { ancora, desenharMapa, H, iso, POSTOS, W } from "./desenho";
import { estadoDaSala, SALAS, type Mundo, type Sala } from "./salas";
import { VISUAL, type AgenteId } from "../jogo/personagens";
import { ROTULO_ESTADO, type EstadoVivo } from "../jogo/estadoAgente";
import { lerEstiloMapa, type EstiloMapa } from "./estiloMapa";

const movimentoReduzido = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;


const pct = (p: { x: number; y: number }) => ({ left: (p.x / W) * 100, top: (p.y / H) * 100 });

/** A pose do personagem para cada estado; a marca em cima diz o resto. */
const POSE: Record<EstadoVivo, "ativo" | "olho" | "esperando" | "erro" | "dormindo"> = {
  trabalhando: "ativo", de_olho: "olho", esperando: "esperando", erro: "erro", dormindo: "dormindo", pausado: "dormindo", futuro: "dormindo",
};
const MARCA: Partial<Record<EstadoVivo, string>> = { esperando: "!", erro: "?", dormindo: "z", pausado: "z" };

/** Espelho d'água da piscina na maquete (mesmas medidas de arte/maquete.py), para o brilho que se mexe. */
const AGUA = [iso(7.2, 2.0), iso(14.8, 2.0), iso(14.8, 6.2), iso(7.2, 6.2)].map((p) => `${(p.x / W) * 100}% ${((p.y + 0.6) / H) * 100}%`).join(", ");

/** Liga as tiras de animação dos agentes só depois que a tela ficou pronta (e nunca com movimento reduzido). */
function useAnimarAgentes() {
  const [ligado, setLigado] = useState(false);
  useEffect(() => {
    if (movimentoReduzido()) return;
    const w = window as Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (n: number) => void };
    if (w.requestIdleCallback) { const n = w.requestIdleCallback(() => setLigado(true), { timeout: 3000 }); return () => w.cancelIdleCallback?.(n); }
    const n = setTimeout(() => setLigado(true), 1500);
    return () => clearTimeout(n);
  }, []);
  return ligado;
}

/** Um agente na maquete: a pose parada e, quando a tira de quadros carrega, o loop curto do estado. */
function AgenteMaquete({ id, estado, animar }: { id: AgenteId; estado: EstadoVivo; animar: boolean }) {
  const p = pct(iso(POSTOS[id].x, POSTOS[id].y));
  const [tira, setTira] = useState(false);
  const base = `/arte/agentes/${id}-${POSE[estado]}`;
  useEffect(() => {
    setTira(false);
    if (!animar) return;
    const i = new Image();
    i.onload = () => setTira(true);
    i.src = `${base}-anim.webp`;
    return () => { i.onload = null; };
  }, [animar, base]);
  return (
    <span className={`maquete-agente estado-${estado}${tira ? " animado" : ""}`} style={{ left: `${p.left}%`, top: `${p.top}%`, ["--cor-agente" as string]: VISUAL[id].cor }}>
      <img src={`${base}.webp`} alt="" width={96} height={160} loading="lazy" decoding="async" />
      {tira && <span className="quadros"><img src={`${base}-anim.webp`} alt="" /></span>}
      {MARCA[estado] && <b className="maquete-marca" title={ROTULO_ESTADO[estado].texto}>{MARCA[estado]}</b>}
    </span>
  );
}

function useHora(mundo: Mundo | null) {
  const q = typeof location !== "undefined" ? new URLSearchParams(location.search) : null;
  const fixa = q && q.has("debug") && q.get("hora") ? Number(q.get("hora")) : null;
  return fixa ?? horaNumero(mundo ? new Date(mundo.agora) : new Date());
}

/** A maquete: duas imagens prontas (dia e noite) feitas no Blender, com os agentes por cima. */
function Maquete({ mundo, agentes }: { mundo: Mundo | null; agentes?: Partial<Record<AgenteId, EstadoVivo>> }) {
  const periodo = periodoDe(useHora(mundo));
  const noite = periodo === "noite";
  const nome = noite ? "noite" : "dia";
  const animar = useAnimarAgentes();
  return (
    <div className={`maquete periodo-${periodo}`} aria-hidden="true">
      <img className="maquete-fundo" src={`/arte/arena-${nome}-1500.webp`} srcSet={`/arte/arena-${nome}-760.webp 760w, /arte/arena-${nome}-1500.webp 1500w`}
        sizes="(max-width: 760px) 100vw, 1100px" width={1500} height={920} alt="" decoding="async" fetchPriority="high" />
      <div className="maquete-agua" style={{ clipPath: `polygon(${AGUA})` }} />
      {(Object.entries(agentes ?? {}) as [AgenteId, EstadoVivo][]).filter(([id, e]) => e !== "futuro" && POSTOS[id]).map(([id, e]) => {
        return <AgenteMaquete key={id} id={id} estado={e} animar={animar} />;
      })}
    </div>
  );
}

/** A versão clássica, em pixel art desenhada no canvas. */
function Pixel({ mundo, agentes, nivel }: { mundo: Mundo | null; agentes?: Partial<Record<AgenteId, EstadoVivo>>; nivel: number }) {
  const tela = useRef<HTMLCanvasElement>(null);
  const dados = useRef(mundo);
  dados.current = mundo;
  const pessoal = useRef(agentes);
  pessoal.current = agentes;
  const nv = useRef(nivel);
  nv.current = nivel;

  useEffect(() => {
    const cv = tela.current;
    const c = cv?.getContext?.("2d");
    if (!cv || !c) return; // sem canvas: os links e a lista continuam
    const q = new URLSearchParams(location.search);
    const horaFixa = q.has("debug") && q.get("hora") ? Number(q.get("hora")) : null;
    const desenhar = (t: number) => {
      const m = dados.current;
      const h = horaFixa ?? horaNumero(m ? new Date(m.agora) : new Date());
      desenharMapa(c, { mundo: m, periodo: periodoDe(h), t, agentes: pessoal.current, nivel: nv.current });
    };
    if (movimentoReduzido()) { desenhar(0); const i = setInterval(() => desenhar(0), 5000); return () => clearInterval(i); }
    let pedido = 0, ultimo = 0;
    const laco = (ms: number) => {
      pedido = requestAnimationFrame(laco);
      if (document.hidden || ms - ultimo < 125) return; // 8 quadros por segundo bastam para pixel art
      ultimo = ms;
      desenhar(ms / 1000);
    };
    desenhar(0);
    pedido = requestAnimationFrame(laco);
    return () => cancelAnimationFrame(pedido);
  }, []);

  return <canvas ref={tela} width={W} height={H} aria-hidden="true" />;
}

/**
 * Mapa da Arena (carregado só quando a tela do mapa abre). O desenho é decorativo;
 * cada sala tem um link de verdade por cima, com nome e estado em texto.
 * Tocar numa sala dá um zoom curto até ela e abre a tela dela.
 */
export default function MapaArena({ mundo, agentes, nivel = 1, botoes = true }: { mundo: Mundo | null; agentes?: Partial<Record<AgenteId, EstadoVivo>>; nivel?: number; botoes?: boolean }) {
  const [foco, setFoco] = useState<Sala | null>(null);
  const [estilo, setEstilo] = useState<EstiloMapa>(lerEstiloMapa);
  useEffect(() => {
    const mudar = () => setEstilo(lerEstiloMapa());
    window.addEventListener("arena-mapa", mudar);
    return () => window.removeEventListener("arena-mapa", mudar);
  }, []);

  const abrir = (e: React.MouseEvent, s: Sala) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    if (movimentoReduzido()) return; // o link abre direto
    e.preventDefault();
    setFoco(s);
    setTimeout(() => { location.hash = s.pagina; }, 380);
  };

  const origem = foco ? ancora(foco) : null;
  return (
    <div className={`mapa-arena estilo-${estilo}`}>
      <div className={`mapa-palco${foco ? " zoom" : ""}`} style={origem ? { transformOrigin: `${origem.left}% ${origem.top}%` } : undefined}>
        {estilo === "pixel" ? <Pixel mundo={mundo} agentes={agentes} nivel={nivel} /> : <Maquete mundo={mundo} agentes={agentes} />}
        {botoes && SALAS.map((s) => {
          const e = estadoDaSala(s.id, mundo);
          const a = ancora(s);
          return (
            <a key={s.id} href={`#${s.pagina}`} className={`sala-alvo tom-${e.tom}`} style={{ left: `${a.left}%`, top: `${a.top}%` }}
              onClick={(ev) => abrir(ev, s)}>
              <b>{s.nome}</b> <span className="selo-sala">{e.selo}</span><span className="sr-only">. {e.detalhe}</span>
            </a>
          );
        })}
      </div>
    </div>
  );
}

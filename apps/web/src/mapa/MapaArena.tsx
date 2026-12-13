import { useEffect, useRef, useState } from "react";
import { periodoDe } from "../piscina/cenario";
import { horaNumero } from "../tempoReal";
import { ancora, desenharMapa, H, W } from "./desenho";
import { estadoDaSala, SALAS, type Mundo, type Sala } from "./salas";
import type { AgenteId } from "../jogo/personagens";
import type { EstadoVivo } from "../jogo/estadoAgente";

const movimentoReduzido = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * Mapa da Arena (carregado só quando a tela do mapa abre). O desenho é decorativo;
 * cada sala tem um link de verdade por cima, com nome e estado em texto.
 * Tocar numa sala dá um zoom curto até ela e abre a tela dela.
 */
export default function MapaArena({ mundo, agentes, nivel = 1, botoes = true }: { mundo: Mundo | null; agentes?: Partial<Record<AgenteId, EstadoVivo>>; nivel?: number; botoes?: boolean }) {
  const tela = useRef<HTMLCanvasElement>(null);
  const dados = useRef(mundo);
  dados.current = mundo;
  const pessoal = useRef(agentes);
  pessoal.current = agentes;
  const nv = useRef(nivel);
  nv.current = nivel;
  const [foco, setFoco] = useState<Sala | null>(null);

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

  const abrir = (e: React.MouseEvent, s: Sala) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    if (movimentoReduzido()) return; // o link abre direto
    e.preventDefault();
    setFoco(s);
    setTimeout(() => { location.hash = s.pagina; }, 380);
  };

  const origem = foco ? ancora(foco) : null;
  return (
    <div className="mapa-arena">
      <div className={`mapa-palco${foco ? " zoom" : ""}`} style={origem ? { transformOrigin: `${origem.left}% ${origem.top}%` } : undefined}>
        <canvas ref={tela} width={W} height={H} aria-hidden="true" />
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

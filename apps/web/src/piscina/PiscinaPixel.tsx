import { useEffect, useRef } from "react";
import { Cena, DadosCena, H, W } from "./cena";

/** Mostra a cena da piscina. O desenho é decorativo; os mesmos dados aparecem em texto ao lado (acessível). */
export function PiscinaPixel({ dados, rotulo }: { dados: DadosCena; rotulo: string }) {
  const tela = useRef<HTMLCanvasElement>(null);
  const nomes = useRef<HTMLCanvasElement>(null);
  const cena = useRef<Cena | null>(null);

  useEffect(() => {
    if (!tela.current) return;
    let c: Cena;
    try { c = new Cena(tela.current, nomes.current); } catch { return; } // navegador sem canvas: só o texto aparece
    cena.current = c;
    c.atualizar(dados);
    c.quadro();

    // Camada dos nomes na resolução real da tela.
    const ajustar = () => {
      const n = nomes.current;
      if (!n) return;
      const r = n.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      n.width = Math.round(r.width * dpr);
      n.height = Math.round(r.height * dpr);
      c.quadro();
    };
    ajustar();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(ajustar) : null;
    if (ro && nomes.current) ro.observe(nomes.current);

    // Só anima quando está visível na tela.
    let visivel = true;
    const io = typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver(([e]) => { visivel = e.isIntersecting; sincronizar(); })
      : null;
    if (io && tela.current) io.observe(tela.current);
    const sincronizar = () => (visivel && !document.hidden ? c.iniciar() : c.parar());
    document.addEventListener("visibilitychange", sincronizar);
    sincronizar();

    return () => {
      c.parar();
      ro?.disconnect();
      io?.disconnect();
      document.removeEventListener("visibilitychange", sincronizar);
      cena.current = null;
    };
    // A cena é criada uma vez; os dados entram pelo efeito abaixo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { cena.current?.atualizar(dados); }, [dados]);

  return (
    <div className="piscina-cena" style={{ aspectRatio: `${W} / ${H}` }}>
      <canvas ref={tela} role="img" aria-label={rotulo} />
      <canvas ref={nomes} aria-hidden className="nomes" />
    </div>
  );
}

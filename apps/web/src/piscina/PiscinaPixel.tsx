import { useCallback, useEffect, useRef, useState } from "react";
import { Cena, H, POOL, W, horaCurta, iso, type DadosCena, type InfoPessoa } from "./cena";
import { Icone } from "../visual/Icone";
import { montarCenarioFora, periodoDe, type Cenario } from "./cenario";
import type { Arte3D, ConjuntoArte } from "./cena";
import { lerEstiloMapa } from "../mapa/estiloMapa";

const imagem = (src: string) => new Promise<HTMLImageElement>((ok, falha) => { const i = new Image(); i.decoding = "async"; i.onload = () => ok(i); i.onerror = falha; i.src = src; });

/** Carrega a arte 3D da piscina (se o estilo for a maquete). Sem ela, fica a pixel art. */
/** Baixa e decodifica a imagem fora da linha principal (createImageBitmap). */
async function bitmap(src: string): Promise<CanvasImageSource> {
  if (typeof createImageBitmap !== "function") return imagem(src);
  return createImageBitmap(await (await fetch(src)).blob());
}

/** Hora de agora em São Paulo (ou a hora fixa do modo de teste, ?debug=1&hora=20). */
function horaAgora(): number {
  const q = new URLSearchParams(typeof location !== "undefined" ? location.search : "");
  if (q.has("debug") && q.get("hora")) return Number(q.get("hora"));
  const [h, m] = horaCurta(new Date().toISOString()).split(":").map(Number);
  return h + (m || 0) / 60;
}

interface InfoArte { escala: number; agua: Arte3D["aguaBox"]; quadros: number; frente?: string; periodos?: string[]; colunas: { src: string; dx: number; dy: number; w: number; h: number; chave: number }[] }

/** Imagens de um período ("" = dia, "-noite" = noite), na resolução escolhida ("" = 4x, "-2x" = celular). */
async function conjunto(info: InfoArte, res: string, per: string): Promise<ConjuntoArte> {
  const [fundo, agua, colunas, frente] = await Promise.all([
    bitmap(`/arte/piscina/fundo${res}${per}.webp`),
    Promise.all(Array.from({ length: info.quadros }, (_, q) => bitmap(`/arte/piscina/agua${q}${res}${per}.webp`))),
    Promise.all(info.colunas.map((c) => bitmap(c.src.replace(".webp", `${per}.webp`)))),
    info.frente ? bitmap(info.frente.replace(".webp", `${res}${per}.webp`)) : Promise.resolve(undefined),
  ]);
  return { fundo, agua, colunas, frente };
}

/** Baixa a arte do período de agora; a do outro período vem depois, com a página quieta. */
async function carregarArte(largura: number, noite: boolean): Promise<Arte3D | undefined> {
  if (lerEstiloMapa() !== "maquete" || typeof Image === "undefined" || typeof fetch === "undefined") return undefined;
  try {
    const info = await (await fetch("/arte/piscina/piscina.json")).json() as InfoArte;
    // resolução que a tela pede: celular e telas pequenas usam as cópias em 2x (já prontas, só decodificar)
    const dpr = typeof devicePixelRatio === "number" ? devicePixelRatio : 1;
    const k = ((largura || W * 2) * dpr) / W <= 2.5 ? 2 : info.escala;
    const res = k === info.escala ? "" : "-2x";
    const temNoite = !!info.periodos?.includes("noite");
    const agora = noite && temNoite ? "-noite" : "";
    const primeiro = await conjunto(info, res, agora);
    const colunas = info.colunas.map((c, i) => ({ img: primeiro.colunas[i], dx: c.dx, dy: c.dy, w: c.w, h: c.h, chave: c.chave }));
    const arte: Arte3D = { k, aguaBox: info.agua, colunas, ...(agora ? { noite: primeiro } : { dia: primeiro }) };
    if (temNoite) {
      const depois = () => conjunto(info, res, agora ? "" : "-noite").then((o) => { if (agora) arte.dia = o; else arte.noite = o; }).catch(() => { /* fica só um período */ });
      setTimeout(() => (typeof requestIdleCallback === "function" ? requestIdleCallback(() => void depois()) : void depois()), 8000);
    }
    return arte;
  } catch { return undefined; }
}

const PAPEL: Record<InfoPessoa["papel"], string> = { agua: "Na água", espera: "Esperando a aula", professor: "Professor" };

/**
 * Mostra a cena da piscina. O desenho é decorativo; os mesmos dados aparecem em texto ao lado (acessível).
 * Zoom inteiro (1x, 2x, 3x), arrastar para mover e cartão com os detalhes de quem está sob o mouse ou o dedo.
 */
export function PiscinaPixel({ dados, rotulo, interativo = true }: { dados: DadosCena; rotulo: string; interativo?: boolean }) {
  const caixa = useRef<HTMLDivElement>(null);
  const tela = useRef<HTMLCanvasElement>(null);
  const nomes = useRef<HTMLCanvasElement>(null);
  const cena = useRef<Cena | null>(null);
  // os dados mais novos: a cena fica pronta depois deles chegarem e precisa começar já com as pessoas
  const ultimos = useRef(dados);
  ultimos.current = dados;
  const cam = useRef({ zoom: 1, x: 0, y: 0, escala: 1, centrado: false });
  const [zoom, setZoom] = useState(1);
  const [cartao, setCartao] = useState<(InfoPessoa & { px: number; py: number }) | null>(null);

  /** Recalcula a câmera: cobre a caixa, centra na piscina na primeira vez e limita o arraste. */
  const aplicar = useCallback((centrar = false) => {
    const c = cena.current, cx = caixa.current, t = tela.current;
    if (!c || !cx || !t) return;
    const cw = cx.clientWidth, ch = cx.clientHeight;
    if (!cw || !ch) return;
    const k = cam.current;
    const escala = Math.max(cw / W, ch / H) * k.zoom;
    if (centrar || !k.centrado) {
      const meio = iso((POOL.x0 + POOL.x1) / 2, (POOL.y0 + POOL.y1) / 2);
      k.x = meio.x * escala - cw / 2;
      k.y = meio.y * escala - ch / 2;
      k.centrado = true;
    } else if (k.escala !== escala) {
      // mantém o centro da vista ao mudar o zoom
      const fx = (k.x + cw / 2) / k.escala, fy = (k.y + ch / 2) / k.escala;
      k.x = fx * escala - cw / 2;
      k.y = fy * escala - ch / 2;
    }
    k.x = Math.max(0, Math.min(W * escala - cw, k.x));
    k.y = Math.max(0, Math.min(H * escala - ch, k.y));
    k.escala = escala;
    t.style.width = `${W * escala}px`;
    t.style.height = `${H * escala}px`;
    t.style.transform = `translate(${-k.x}px, ${-k.y}px)`;
    c.nomesNaAgua = k.zoom >= 2;
    c.camera.escala = escala;
    c.camera.x = k.x;
    c.camera.y = k.y;
  }, []);

  useEffect(() => {
    // A cena é montada depois que a página aparece (o texto ao lado já está na tela).
    let desfazer: (() => void) | undefined;
    let cancelado = false;
    const ocioso = (f: () => void) => typeof requestIdleCallback === "function" ? requestIdleCallback(f, { timeout: 1500 }) : setTimeout(f, 200);
    ocioso(() => { carregarArte(tela.current?.clientWidth ?? 0, periodoDe(horaAgora()) === "noite").then(async (arte) => [await montarCenarioFora(!!arte), arte] as const).then(async ([cen, arte]) => {
      // monta em partes, uma por vez, para a página não travar (nenhuma tarefa longa no carregamento)
      const pausa = () => new Promise<void>((ok) => setTimeout(ok, 0));
      if (cancelado || !tela.current) return;
      let c: Cena;
      try { c = new Cena(tela.current, nomes.current, cen, arte); } catch { return; } // navegador sem canvas: só o texto aparece
      for (const passo of c.aquecimento()) { await pausa(); if (cancelado) return; passo(); }
      await pausa();
      if (!cancelado) desfazer = montar(c, !!arte);
    }).catch(() => { /* sem canvas: só o texto */ }); });
    return () => { cancelado = true; desfazer?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const montar = (c: Cena, temArte: boolean) => {
    if (!tela.current) return;
    if (temArte) tela.current.classList.add("arte-3d");
    cena.current = c;
    const q = new URLSearchParams(typeof location !== "undefined" ? location.search : "");
    c.debug = q.get("debug") === "1";
    if (q.has("debug") && q.get("hora")) c.horaFixa = Number(q.get("hora"));
    c.atualizar(ultimos.current);

    const ajustar = () => {
      const n = nomes.current;
      if (n) {
        const r = n.getBoundingClientRect();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        n.width = Math.max(1, Math.round(r.width * dpr));
        n.height = Math.max(1, Math.round(r.height * dpr));
      }
      aplicar();
      c.quadro(0);
    };
    ajustar();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(ajustar) : null;
    if (ro && caixa.current) ro.observe(caixa.current);

    // Só anima quando está visível na tela.
    let visivel = true;
    const sincronizar = () => (visivel && !document.hidden ? c.iniciar() : c.parar());
    const io = typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver(([e]) => { visivel = e.isIntersecting; sincronizar(); })
      : null;
    if (io && caixa.current) io.observe(caixa.current);
    document.addEventListener("visibilitychange", sincronizar);
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const movimento = () => { c.reduzir = !!mq?.matches; };
    mq?.addEventListener?.("change", movimento);
    sincronizar();

    return () => {
      c.parar();
      ro?.disconnect();
      io?.disconnect();
      document.removeEventListener("visibilitychange", sincronizar);
      mq?.removeEventListener?.("change", movimento);
      cena.current = null;
    };
  };

  useEffect(() => { cena.current?.atualizar(dados); }, [dados]);

  const mudarZoom = (z: number) => {
    const novo = Math.max(1, Math.min(3, z));
    cam.current.zoom = novo;
    setZoom(novo);
    setCartao(null);
    aplicar();
    cena.current?.quadro(0);
  };

  // Arrastar e tocar
  const arraste = useRef<{ id: number; x: number; y: number; cx: number; cy: number; moveu: boolean } | null>(null);
  const pessoaEm = (clientX: number, clientY: number) => {
    const c = cena.current, cx = caixa.current;
    if (!c || !cx) return null;
    const r = cx.getBoundingClientRect();
    const k = cam.current;
    const info = c.pegar((clientX - r.left + k.x) / k.escala, (clientY - r.top + k.y) / k.escala);
    return info ? { ...info, px: info.x * k.escala - k.x, py: info.y * k.escala - k.y } : null;
  };
  const aoDescer = (e: React.PointerEvent) => {
    arraste.current = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: cam.current.x, cy: cam.current.y, moveu: false };
  };
  const aoMover = (e: React.PointerEvent) => {
    const a = arraste.current;
    if (a && a.id === e.pointerId) {
      const dx = e.clientX - a.x, dy = e.clientY - a.y;
      if (!a.moveu && Math.hypot(dx, dy) > 5) { a.moveu = true; (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); setCartao(null); }
      if (a.moveu) { cam.current.x = a.cx - dx; cam.current.y = a.cy - dy; aplicar(); }
      return;
    }
    if (e.pointerType === "mouse") {
      const p = pessoaEm(e.clientX, e.clientY);
      setCartao((atual) => (p?.nome === atual?.nome && p?.px === atual?.px ? atual : p));
    }
  };
  const aoSubir = (e: React.PointerEvent) => {
    const a = arraste.current;
    arraste.current = null;
    if (a && !a.moveu && e.pointerType !== "mouse") {
      const p = pessoaEm(e.clientX, e.clientY);
      setCartao((atual) => (p && atual?.nome === p.nome ? null : p));
    }
  };

  return (
    <div
      ref={caixa}
      className={`piscina-cena${interativo ? " interativa" : ""}${zoom > 1 ? " ampliada" : ""}`}
      onPointerDown={interativo ? aoDescer : undefined}
      onPointerMove={interativo ? aoMover : undefined}
      onPointerUp={interativo ? aoSubir : undefined}
      onPointerCancel={() => { arraste.current = null; }}
      onPointerLeave={(e) => { if (e.pointerType === "mouse") setCartao(null); }}
    >
      <canvas ref={tela} className="mundo" role="img" aria-label={rotulo} />
      <canvas ref={nomes} aria-hidden className="nomes" />
      {cartao && (
        <div className="cartao-pessoa" style={{ left: cartao.px, top: cartao.py }} role="status">
          <strong>{cartao.nome}</strong>
          <span>{PAPEL[cartao.papel]}{cartao.turma ? ` · ${cartao.turma}` : ""}</span>
          {cartao.chegada && <span>Chegou às {horaCurta(cartao.chegada)}</span>}
        </div>
      )}
      {interativo && (
        <div className="zoom" role="group" aria-label="Zoom da piscina">
          <button type="button" className="botao-icone" onClick={() => mudarZoom(zoom - 1)} disabled={zoom <= 1} aria-label="Diminuir zoom"><Icone nome="zoomMenos" /></button>
          <span aria-live="polite">{zoom}x</span>
          <button type="button" className="botao-icone" onClick={() => mudarZoom(zoom + 1)} disabled={zoom >= 3} aria-label="Aumentar zoom"><Icone nome="zoomMais" /></button>
        </div>
      )}
    </div>
  );
}

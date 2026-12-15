import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { api } from "../api";
import { useDados } from "../tempoReal";

export type Preferencias = { modoJogo: boolean; som: boolean; tutorialVisto: boolean; notificacoes: Record<string, boolean> };
export type EstadoJogo = { pontos: number; pontosHoje: number; nivel: number; noNivel: number; paraProximo: number; sequencia: number; preferencias: Preferencias };

const PADRAO: Preferencias = { modoJogo: true, som: false, tutorialVisto: false, notificacoes: {} };
type Ctx = { estado: EstadoJogo | null; prefs: Preferencias; mudar: (p: Partial<Preferencias>) => Promise<void>; recarregar: () => void };
const JogoCtx = createContext<Ctx>({ estado: null, prefs: PADRAO, mudar: async () => {}, recarregar: () => {} });

const valido = (x: unknown): x is EstadoJogo => !!x && typeof x === "object" && typeof (x as EstadoJogo).pontos === "number";

/** Estado do jogo (pontos, nível, sequência) e preferências da pessoa. Sem servidor, fica no modo painel padrão. */
export function JogoProvider({ children }: { children: ReactNode }) {
  const { dados, recarregar } = useDados<EstadoJogo>("/jogo/estado", ["jogo", "agentes"], { validar: valido, recarregarMs: 60_000 });
  const [prefs, setPrefs] = useState<Preferencias>(PADRAO);
  useEffect(() => { if (dados?.preferencias) setPrefs({ ...PADRAO, ...dados.preferencias }); }, [dados?.preferencias]);
  useEffect(() => { document.documentElement.toggleAttribute("data-modo-jogo", prefs.modoJogo); }, [prefs.modoJogo]);
  const mudar = useCallback(async (p: Partial<Preferencias>) => {
    setPrefs((atual) => ({ ...atual, ...p }));
    await api("/jogo/preferencias", { metodo: "PUT", corpo: p }).catch(() => undefined);
  }, []);
  return <JogoCtx.Provider value={{ estado: dados, prefs, mudar, recarregar }}>{children}</JogoCtx.Provider>;
}

export const useJogo = () => useContext(JogoCtx);

/** Mostrador compacto no topo: nível, pontos de hoje e sequência. Só no modo jogo. */
export function Placar() {
  const { estado, prefs } = useJogo();
  if (!prefs.modoJogo || !estado) return null;
  const pct = Math.round((estado.noNivel / estado.paraProximo) * 100);
  return (
    <a href="#missoes" className="placar" aria-label={`Nv ${estado.nivel}, ${estado.pontosHoje > 0 ? `+${estado.pontosHoje} hoje` : `${estado.pontos} pts`}. Arena nível ${estado.nivel}, ${estado.pontos} pontos no total, sequência de ${estado.sequencia} dias com a fila zerada`}>
      <span className="placar-nivel"><b>Nv {estado.nivel}</b><i style={{ width: `${pct}%` }} /></span>
      <span className="placar-moeda" aria-hidden>●</span><span>{estado.pontosHoje > 0 ? `+${estado.pontosHoje} hoje` : `${estado.pontos} pts`}</span>
      {estado.sequencia > 0 && <span className="placar-seq" title="Dias seguidos com a fila de aprovação zerada">◆ {estado.sequencia}</span>}
    </a>
  );
}

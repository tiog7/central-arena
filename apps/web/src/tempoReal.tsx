import { createContext, ReactNode, useContext, useEffect, useRef, useState } from "react";
import { api } from "./api";

/**
 * Tempo real: o app abre um canal com o servidor (Server-Sent Events).
 * Quando o robô do Next Fit grava uma leitura nova, o servidor avisa quais painéis mudaram e só eles são recarregados.
 * Se a conexão cair, o navegador reconecta sozinho; ao voltar, tudo é recarregado para não perder nada.
 */

export type Fonte = "aulas" | "acessos" | "mensalidades" | "estoque" | "turmas" | "caixa" | "agentes" | "jogo";
type Versoes = Record<Fonte, number>;
type Estado = { conectado: boolean; versoes: Versoes; ultimaMudanca: Date | null };

const inicial: Estado = { conectado: false, versoes: { aulas: 0, acessos: 0, mensalidades: 0, estoque: 0, turmas: 0, caixa: 0, agentes: 0, jogo: 0 }, ultimaMudanca: null };
const Ctx = createContext<Estado>(inicial);

export function TempoRealProvider({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<Estado>(inicial);
  useEffect(() => {
    if (typeof EventSource === "undefined") return;
    let fonte: EventSource | null = null;
    let jaConectou = false;
    let espera: ReturnType<typeof setTimeout> | undefined;
    let ultimoSinal = Date.now();
    // Se a conexão morrer sem avisar (Wi-Fi caiu, celular dormiu), em 50 s sem batida o app reabre o canal.
    const vigia = setInterval(() => {
      if (fonte && Date.now() - ultimoSinal > 50_000) {
        fonte.close();
        setEstado((e) => ({ ...e, conectado: false }));
        ultimoSinal = Date.now();
        abrir();
      }
    }, 5_000);
    const tudo = (v: Versoes): Versoes => ({ aulas: v.aulas + 1, acessos: v.acessos + 1, mensalidades: v.mensalidades + 1, estoque: v.estoque + 1, turmas: v.turmas + 1, caixa: v.caixa + 1, agentes: v.agentes + 1, jogo: v.jogo + 1 });

    const abrir = () => {
      fonte = new EventSource("/api/tempo-real", { withCredentials: true });
      fonte.addEventListener("batida", () => { ultimoSinal = Date.now(); });
      fonte.addEventListener("pronto", () => {
        ultimoSinal = Date.now();
        // Na reconexão, recarrega tudo: pode ter mudado algo enquanto estava fora.
        setEstado((e) => ({ ...e, conectado: true, versoes: jaConectou ? tudo(e.versoes) : e.versoes }));
        jaConectou = true;
      });
      fonte.addEventListener("mudou", (ev) => {
        ultimoSinal = Date.now();
        let fontes: Fonte[] = [];
        try { fontes = JSON.parse((ev as MessageEvent).data).fontes ?? []; } catch { /* ignora aviso mal formado */ }
        setEstado((e) => {
          const v = { ...e.versoes };
          for (const f of fontes) if (f in v) v[f]++;
          return { ...e, versoes: v, ultimaMudanca: new Date() };
        });
      });
      fonte.onerror = () => {
        setEstado((e) => ({ ...e, conectado: false }));
        // Se o navegador desistir (ex.: sessão expirou), tenta de novo em 10 s.
        if (fonte?.readyState === EventSource.CLOSED) { fonte.close(); espera = setTimeout(abrir, 10_000); }
      };
    };
    abrir();
    return () => { fonte?.close(); clearTimeout(espera); clearInterval(vigia); };
  }, []);
  return <Ctx.Provider value={estado}>{children}</Ctx.Provider>;
}

export const useTempoReal = () => useContext(Ctx);

/**
 * Busca dados de uma rota e recarrega quando o servidor avisa que uma das fontes mudou
 * (e a cada `recarregarMs`, como reserva). Em erro, mantém o último dado bom.
 */
export function useDados<T>(caminho: string, fontes: Fonte[], opts: { recarregarMs?: number; validar?: (x: unknown) => x is T } = {}) {
  const { versoes } = useTempoReal();
  const chave = fontes.map((f) => versoes[f]).join(",");
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregadoEm, setCarregadoEm] = useState<Date | null>(null);
  const [extra, setExtra] = useState(0);
  const validar = useRef(opts.validar);

  useEffect(() => {
    if (!opts.recarregarMs) return;
    const t = setInterval(() => { if (!document.hidden) setExtra((n) => n + 1); }, opts.recarregarMs);
    return () => clearInterval(t);
  }, [opts.recarregarMs]);

  useEffect(() => {
    let vivo = true;
    api<T>(caminho)
      .then((r) => {
        if (!vivo) return;
        if (validar.current && !validar.current(r)) { setErro("Estes dados chegaram incompletos. Atualize a página daqui a pouco."); return; }
        setDados(r); setErro(null); setCarregadoEm(new Date());
      })
      .catch((e: Error) => { if (vivo) setErro(e.message); });
    return () => { vivo = false; };
  }, [caminho, chave, extra]);

  return { dados, erro, carregadoEm, recarregar: () => setExtra((n) => n + 1) };
}

export function Conexao() {
  const { conectado } = useTempoReal();
  return (
    <span className={`conexao ${conectado ? "on" : ""}`} role="status">
      <i aria-hidden />{conectado ? "Ao vivo" : "Reconectando…"}
    </span>
  );
}

const fmtHora = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
const fmtData = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" });
const fmtHoraNum = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", hourCycle: "h23" });
/** Horários sempre no fuso da Arena (America/Sao_Paulo), em qualquer aparelho. */
export const hora = (d: string | Date | null | undefined) => (d ? fmtHora.format(new Date(d)) : "--:--");
export const dataBr = (d: string | Date | null | undefined) => (d ? fmtData.format(new Date(d)) : "--");
export const horaNumero = (d: Date) => Number(fmtHoraNum.format(d));

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Icone } from "./Icone";

export type ItemComando = { id: string; nome: string; icone: string; dica?: string; fazer: () => void };

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Barra de comando (Ctrl+K ou ⌘K): procura uma tela ou ação pelo nome e abre com Enter.
 * Setas sobem e descem, Esc fecha. Funciona igual no teclado e no toque.
 */
export function Comando({ itens }: { itens: ItemComando[] }) {
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState("");
  const [sel, setSel] = useState(0);
  const caixa = useRef<HTMLInputElement>(null);
  const voltar = useRef<HTMLElement | null>(null);
  const idLista = useId();

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setAberto((a) => !a);
      }
    };
    const abrir = () => setAberto(true);
    window.addEventListener("keydown", tecla);
    window.addEventListener("arena-comando", abrir);
    return () => { window.removeEventListener("keydown", tecla); window.removeEventListener("arena-comando", abrir); };
  }, []);

  useEffect(() => {
    if (aberto) {
      voltar.current = document.activeElement as HTMLElement | null;
      setBusca("");
      setSel(0);
      setTimeout(() => caixa.current?.focus(), 0);
    } else voltar.current?.focus?.();
  }, [aberto]);

  const achados = useMemo(() => {
    const q = semAcento(busca.trim());
    if (!q) return itens;
    return itens
      .map((i) => ({ i, p: semAcento(`${i.nome} ${i.dica ?? ""}`) }))
      .filter(({ p }) => q.split(/\s+/).every((t) => p.includes(t)))
      .sort((a, b) => Number(!semAcento(a.i.nome).startsWith(q)) - Number(!semAcento(b.i.nome).startsWith(q)))
      .map(({ i }) => i);
  }, [busca, itens]);

  if (!aberto) return null;
  const escolher = (i: ItemComando | undefined) => { if (!i) return; voltar.current = null; setAberto(false); i.fazer(); };
  const ativo = achados[Math.min(sel, achados.length - 1)];

  return (
    <div className="comando-fundo" onMouseDown={() => setAberto(false)}>
      <div className="comando" role="dialog" aria-modal="true" aria-label="Ir para" onMouseDown={(e) => e.stopPropagation()}>
        <div className="comando-busca">
          <Icone nome="busca" />
          <input ref={caixa} autoFocus value={busca} placeholder="Ir para uma tela ou fazer uma ação…" aria-label="Procurar tela ou ação"
            role="combobox" aria-expanded="true" aria-controls={idLista} aria-autocomplete="list"
            aria-activedescendant={ativo ? `${idLista}-${ativo.id}` : undefined}
            onChange={(e) => { setBusca(e.target.value); setSel(0); }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(s + 1, achados.length - 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
              else if (e.key === "Enter") { e.preventDefault(); escolher(ativo); }
              else if (e.key === "Escape") { e.preventDefault(); setAberto(false); }
            }} />
          <kbd>Esc</kbd>
        </div>
        <ul id={idLista} role="listbox" aria-label="Resultados" className="comando-lista">
          {achados.map((i, n) => (
            <li key={i.id} id={`${idLista}-${i.id}`} role="option" aria-selected={i === ativo}
              className={i === ativo ? "ativo" : ""} onMouseEnter={() => setSel(n)} onClick={() => escolher(i)}>
              <Icone nome={i.icone} /><span>{i.nome}</span>{i.dica && <small>{i.dica}</small>}
            </li>
          ))}
          {achados.length === 0 && <li className="comando-vazio" role="presentation">Nada com “{busca}”.</li>}
        </ul>
      </div>
    </div>
  );
}

/** Botão do topo que abre a barra de comando (mostra o atalho do teclado). */
export function BotaoComando() {
  const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
  return (
    <button type="button" className="botao-comando" onClick={() => window.dispatchEvent(new Event("arena-comando"))} aria-label="Procurar (atalho Ctrl K)">
      <Icone nome="busca" /><span>Procurar</span><kbd aria-hidden="true">{mac ? "⌘K" : "Ctrl K"}</kbd>
    </button>
  );
}

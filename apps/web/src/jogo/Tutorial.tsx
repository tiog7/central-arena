import { useEffect, useRef, useState } from "react";
import { useJogo } from "./jogo";
import { Retrato } from "./personagens";

/** Tutorial de 5 passos na primeira vez. Dá para pular (botão ou Esc) e rever na Minha conta. */
const PASSOS = [
  { agente: "gerente", titulo: "Esta é a Arena", texto: "A tela inicial é o mapa da Arena. Cada sala mostra o que está acontecendo e, ao tocar nela, abre a tela daquela área. No celular, as salas viram cartões." },
  { agente: "gerente", titulo: "Missões do dia", texto: "As pendências viram missões. Elas são concluídas quando vocês fazem a ação de verdade, e os pontos são da Arena inteira, sem ranking entre pessoas." },
  { agente: "financeiro", titulo: "Quem aprova são vocês", texto: "Os agentes preparam lembretes, vídeos e posts, mas nada sai da Arena sem aprovação. O jogo nunca aprova nada sozinho." },
  { agente: "producao", titulo: "A equipe de agentes", texto: "Cada agente tem uma sala e mostra o que está fazendo: trabalhando, esperando vocês ou descansando. A fala dele resume o que precisa." },
  { agente: "publicacao", titulo: "Do seu jeito", texto: "Em Minha conta dá para desligar o modo jogo (fica só lista e tabela), ligar as notificações no celular e instalar o app na tela inicial." },
];

export function Tutorial({ forcar = false, aoFechar }: { forcar?: boolean; aoFechar?: () => void }) {
  const { estado, prefs, mudar } = useJogo();
  const [passo, setPasso] = useState(0);
  const [fechado, setFechado] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const aberto = !fechado && (forcar || (!!estado && !estado.preferencias?.tutorialVisto && !prefs.tutorialVisto));

  const fechar = () => {
    setFechado(true);
    if (!prefs.tutorialVisto) void mudar({ tutorialVisto: true });
    aoFechar?.();
  };

  useEffect(() => {
    if (!aberto) return;
    const antes = document.activeElement as HTMLElement | null;
    caixa.current?.querySelector<HTMLElement>("button.principal")?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); fechar(); }
      if (e.key === "Tab" && caixa.current) { // mantém o foco dentro do diálogo
        const f = [...caixa.current.querySelectorAll<HTMLElement>("button")];
        const i = f.indexOf(document.activeElement as HTMLElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1]?.focus(); }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0]?.focus(); }
      }
    };
    document.addEventListener("keydown", tecla);
    return () => { document.removeEventListener("keydown", tecla); antes?.focus?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto]);

  useEffect(() => { caixa.current?.querySelector<HTMLElement>("button.principal")?.focus(); }, [passo]);

  if (!aberto) return null;
  const p = PASSOS[passo];
  const ultimo = passo === PASSOS.length - 1;
  return (
    <div className="tutorial-fundo">
      <div className="tutorial" role="dialog" aria-modal="true" aria-labelledby="tutorial-titulo" aria-describedby="tutorial-texto" ref={caixa}>
        <div className="tutorial-cabeca">
          <Retrato agente={p.agente} tamanho={64} />
          <div>
            <span className="suave">Passo {passo + 1} de {PASSOS.length}</span>
            <h2 id="tutorial-titulo">{p.titulo}</h2>
          </div>
        </div>
        <p id="tutorial-texto">{p.texto}</p>
        <div className="tutorial-pontos" aria-hidden>{PASSOS.map((_, i) => <i key={i} className={i === passo ? "atual" : ""} />)}</div>
        <div className="tutorial-acoes">
          <button className="sec" onClick={fechar}>Pular</button>
          <span>
            {passo > 0 && <button className="sec" onClick={() => setPasso(passo - 1)}>Voltar</button>}
            <button className="principal" onClick={() => (ultimo ? fechar() : setPasso(passo + 1))}>{ultimo ? "Começar" : "Próximo"}</button>
          </span>
        </div>
      </div>
    </div>
  );
}

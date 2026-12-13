import { lazy, Suspense, useEffect, useState } from "react";
import { useDados } from "../tempoReal";
import { useJogo } from "../jogo/jogo";
import { Cabecalho } from "../visual/componentes";
import { Icone } from "../visual/Icone";
import { ehMundo, estadoDaSala, SALAS, type Mundo } from "../mapa/salas";

// O desenho do mapa só é baixado quando esta tela abre no modo jogo.
const MapaArena = lazy(() => import("../mapa/MapaArena"));

function useTelaPequena(limite = 760) {
  const consulta = `(max-width: ${limite}px)`;
  const [pequena, setPequena] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.(consulta).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(consulta);
    if (!mq) return;
    const mudar = () => setPequena(mq.matches);
    mq.addEventListener?.("change", mudar);
    return () => mq.removeEventListener?.("change", mudar);
  }, [consulta]);
  return pequena;
}

/** As salas como cartões: a versão em texto do mapa (modo painel, celular e leitores de tela). */
function ListaSalas({ mundo }: { mundo: Mundo | null }) {
  return (
    <ul className="lista-salas" aria-label="Salas da Arena">
      {SALAS.map((s) => {
        const e = estadoDaSala(s.id, mundo);
        return (
          <li key={s.id}>
            <a href={`#${s.pagina}`} className={`cartao-sala tom-${e.tom}`} style={{ "--cor-sala": s.piso } as React.CSSProperties}>
              <span className="cartao-sala-icone" aria-hidden><Icone nome={s.icone} /></span>
              <span className="cartao-sala-texto"><b>{s.nome}</b><span>{e.detalhe}</span></span>
              <span className="selo-sala">{e.selo}</span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}

/** Exemplo para prints e testes visuais (?debug=1&exemplo=cheio). Sempre marcado como exemplo na tela. */
export function exemploMundo(agora = new Date()): Mundo {
  return {
    agora: agora.toISOString(), naAgua: 9, esperando: 3, turma: { nome: "Natação adulto", ocupadas: 9, vagas: 10 },
    entradasRecentes: 4, negadosRecentes: 0, estoque: { total: 12, baixo: 3 }, financeiro: { pendentes: 4, aprovados: 1 },
    avisos: 1, conteudo: { gravando: 1, videos: 2, postsHoje: 1 }, tarefas: 5, missoes: 7, leituraOk: true,
  };
}

export function Arena() {
  const { dados, erro } = useDados<Mundo>("/jogo/mundo", ["aulas", "acessos", "mensalidades", "estoque", "agentes", "jogo"], { validar: ehMundo, recarregarMs: 60_000 });
  const { prefs } = useJogo();
  const pequena = useTelaPequena();
  const [exemplo] = useState(() => {
    const q = new URLSearchParams(typeof location !== "undefined" ? location.search : "");
    return q.has("debug") && q.get("exemplo") === "cheio" ? exemploMundo() : null;
  });
  const mundo = exemplo ?? dados ?? null;
  const semLeitura = mundo && !mundo.leituraOk;

  return (
    <div className="pagina-arena">
      <Cabecalho titulo={prefs.modoJogo ? "A Arena agora" : "Visão geral"} sub={prefs.modoJogo ? "Toque numa sala para entrar nela." : "Cada área da Arena e o que está pendente."} />
      {exemplo && <p className="aviso-faixa" role="status"><Icone nome="info" /> Exemplo para visualizar o mapa. Não são os números de agora.</p>}
      {semLeitura && (
        <p className="aviso-faixa" role="status"><Icone nome="aviso" /> Voltamos já: a última leitura do NextFit tem mais de uma hora. Os números de aulas e acessos podem estar parados.</p>
      )}
      {erro && !dados && <p className="erro">Não deu para buscar o estado da Arena agora. As telas de cada área continuam funcionando.</p>}
      {prefs.modoJogo && (
        <Suspense fallback={<div className="mapa-arena carregando" aria-hidden />}>
          <MapaArena mundo={mundo} botoes={!pequena} />
        </Suspense>
      )}
      {(!prefs.modoJogo || pequena) && <ListaSalas mundo={mundo} />}
    </div>
  );
}

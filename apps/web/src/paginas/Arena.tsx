import { lazy, Suspense, useEffect, useState } from "react";
import { useDados } from "../tempoReal";
import { BarrasSaude } from "../jogo/progresso";
import { useJogo } from "../jogo/jogo";
import { Cabecalho } from "../visual/componentes";
import { Icone } from "../visual/Icone";
import { ehMundo, estadoDaSala, SALAS, type Mundo } from "../mapa/salas";
import { horaNumero } from "../tempoReal";
import { Retrato, ehAgente, type AgenteId } from "../jogo/personagens";
import { ehAtividade, ehListaAgentes, estadoVivo, fala, ROTULO_ESTADO, type Agente, type Atividade, type EstadoVivo } from "../jogo/estadoAgente";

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

type Pessoal = { agente: Agente; estado: EstadoVivo; fala: string }[];

const EXEMPLO_ESTADOS: Record<string, EstadoVivo> = { gerente: "trabalhando", financeiro: "esperando", operacoes: "de_olho", pesquisa: "dormindo", producao: "trabalhando", publicacao: "erro", atendimento: "futuro" };

/** A equipe de agentes agora: retrato, estado e a fala de cada um (versão em texto dos personagens do mapa). */
function EquipeAgora({ pessoal, modoJogo }: { pessoal: Pessoal; modoJogo: boolean }) {
  if (!pessoal.length) return null;
  return (
    <section aria-labelledby="titulo-equipe">
      <h2 id="titulo-equipe" className="titulo-secao">{modoJogo ? "A equipe agora" : "Agentes agora"}</h2>
      <ul className="equipe-agora">
        {pessoal.map(({ agente: a, estado, fala: f }) => (
          <li key={a.id}>
            <a href="#agentes">
              {modoJogo && <Retrato agente={a.id} tamanho={44} dormindo={estado === "dormindo" || estado === "pausado"} />}
              <span><b>{a.nome}</b> <span className={`marca-estado tom-${ROTULO_ESTADO[estado].tom}`}>{ROTULO_ESTADO[estado].texto}</span><br />{f}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Arena() {
  const { dados, erro } = useDados<Mundo>("/jogo/mundo", ["aulas", "acessos", "mensalidades", "estoque", "agentes", "jogo"], { validar: ehMundo, recarregarMs: 60_000 });
  const { prefs, estado } = useJogo();
  const pequena = useTelaPequena();
  const [exemplo] = useState(() => {
    const q = new URLSearchParams(typeof location !== "undefined" ? location.search : "");
    return q.has("debug") && q.get("exemplo") === "cheio" ? exemploMundo() : null;
  });
  const mundo = exemplo ?? dados ?? null;
  const agentes = useDados<Agente[]>("/agentes", ["agentes"], { validar: ehListaAgentes });
  const atividade = useDados<Atividade>("/agentes/atividade", ["agentes"], { recarregarMs: 60_000, validar: ehAtividade });
  const agora = mundo ? new Date(mundo.agora) : new Date();
  const pessoal: Pessoal = [...(agentes.dados ?? [])].sort((a, b) => Number(a.id === "atendimento") - Number(b.id === "atendimento")).map((a) => {
    const at = atividade.dados?.[a.id];
    const estado = exemplo ? EXEMPLO_ESTADOS[a.id] ?? "de_olho" : estadoVivo(a, at, agora, horaNumero(agora));
    return { agente: a, estado, fala: fala(a.id, estado, exemplo ? { ultimaAcao: null, pendentes: estado === "esperando" ? 4 : 0, avisos: 0, execucoes: [] } : at) };
  });
  const estados: Partial<Record<AgenteId, EstadoVivo>> = {};
  for (const p of pessoal) if (ehAgente(p.agente.id)) estados[p.agente.id] = p.estado;
  const semLeitura = mundo && !mundo.leituraOk;

  return (
    <div className="pagina-arena">
      <Cabecalho titulo={prefs.modoJogo ? "A Arena agora" : "Visão geral"} sub={prefs.modoJogo ? "Toque numa sala para entrar nela." : "Cada área da Arena e o que está pendente."} />
      {exemplo && <p className="aviso-faixa" role="status"><Icone nome="info" /> Exemplo para visualizar o mapa. Não são os números de agora.</p>}
      <BarrasSaude compacta />
      {erro && !dados && <p className="erro">Não deu para buscar o estado da Arena agora. As telas de cada área continuam funcionando.</p>}
      {prefs.modoJogo && (
        <Suspense fallback={<div className="mapa-arena carregando" aria-hidden />}>
          <MapaArena mundo={mundo} agentes={estados} nivel={exemplo ? 5 : estado?.nivel ?? 1} botoes={!pequena} />
        </Suspense>
      )}
      {semLeitura && (
        <p className="aviso-faixa" role="status"><Icone nome="aviso" /> Voltamos já: a última leitura do NextFit tem mais de uma hora. Os números de aulas e acessos podem estar parados.</p>
      )}
      {(!prefs.modoJogo || pequena) && <ListaSalas mundo={mundo} />}
      <EquipeAgora pessoal={pessoal} modoJogo={prefs.modoJogo} />
    </div>
  );
}

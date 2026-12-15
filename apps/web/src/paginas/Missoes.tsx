import { useState } from "react";
import { api, ErroApi, Usuario } from "../api";
import { hora, useDados } from "../tempoReal";
import { Cabecalho, Esqueleto, Tabela, Vazio } from "../visual/componentes";
import { Icone } from "../visual/Icone";
import { useJogo } from "../jogo/jogo";
import { Retrato, VISUAL, ehAgente } from "../jogo/personagens";

export type Missao = {
  id: string; chave: string; origem: string; referenciaId: string | null; agenteId: string; titulo: string; motivo: string;
  pontos: number; para: "todos" | "dono" | "recepcao"; link: string; situacao: string; concluidaPor: string | null; concluidaEm: string | null; criadoEm: string;
};
type Resposta = { abertas: Missao[]; feitasHoje: Missao[] };
const valida = (x: unknown): x is Resposta => !!x && Array.isArray((x as Resposta).abertas) && Array.isArray((x as Resposta).feitasHoje);

const nomeAgente = (id: string) => (ehAgente(id) ? VISUAL[id].nome : "Central");
const PARA = { todos: "Equipe", dono: "Fabiano", recepcao: "Recepção" } as const;

/** Ação que resolve a missão ali mesmo, quando é segura sem abrir a tela (o resto leva ao item real). */
function acaoRapida(m: Missao): { rotulo: string; fazer: () => Promise<unknown> } | null {
  switch (m.origem) {
    case "tarefa": return { rotulo: "Feito", fazer: () => api(`/tarefas/${m.referenciaId}`, { metodo: "PATCH", corpo: { feita: true } }) };
    case "aviso": return { rotulo: "Resolvido", fazer: () => api(`/avisos/${m.referenciaId}`, { metodo: "PATCH", corpo: { resolvido: true } }) };
    case "manutencao": return { rotulo: "Feito", fazer: () => api(`/jogo/missoes/${m.id}/feito`, { metodo: "POST" }) };
    default: return null;
  }
}

function CartaoMissao({ m, aoConcluir }: { m: Missao; aoConcluir: (m: Missao, erro?: string) => void }) {
  const [ocupado, setOcupado] = useState(false);
  const rapida = acaoRapida(m);
  const fazer = async () => {
    if (!rapida) return;
    setOcupado(true);
    try { await rapida.fazer(); aoConcluir(m); } catch (e) { aoConcluir(m, (e as ErroApi).message); } finally { setOcupado(false); }
  };
  return (
    <li className={`missao agente-${m.agenteId}`}>
      <Retrato agente={m.agenteId} tamanho={52} titulo={nomeAgente(m.agenteId)} />
      <div className="missao-corpo">
        <span className="missao-quem">{nomeAgente(m.agenteId)} pede{m.para !== "todos" ? ` · para ${PARA[m.para]}` : ""}</span>
        <strong>{m.titulo}</strong>
        <span className="suave">{m.motivo}</span>
      </div>
      <div className="missao-lado">
        <span className="moeda" aria-label={`${m.pontos} pontos para a Arena`}><i aria-hidden />+{m.pontos}</span>
        <div className="linha">
          {rapida && <button className="pequeno" disabled={ocupado} onClick={fazer}>{rapida.rotulo}</button>}
          <a className={`botao pequeno ${rapida ? "sec" : ""}`} href={m.link}>{rapida ? "Ver" : "Resolver"}</a>
        </div>
      </div>
    </li>
  );
}

function Ganho({ pontos, chave }: { pontos: number; chave: number }) {
  return <div key={chave} className="ganho" aria-live="polite">+{pontos} para a Arena!</div>;
}

export function Missoes({ usuario }: { usuario: Usuario }) {
  const { prefs, estado, recarregar: recarregarEstado } = useJogo();
  const [de, setDe] = useState<"minhas" | "todas">("minhas");
  const { dados, erro, recarregar, carregadoEm } = useDados<Resposta>(`/jogo/missoes?de=${de}`, ["jogo", "agentes"], { validar: valida, recarregarMs: 60_000 });
  const [aviso, setAviso] = useState("");
  const [ganho, setGanho] = useState<{ pontos: number; n: number } | null>(null);
  const aoConcluir = (m: Missao, e?: string) => {
    setAviso(e ?? "");
    if (!e) { setGanho({ pontos: m.pontos, n: Date.now() }); setTimeout(() => setGanho(null), 2200); }
    recarregar(); recarregarEstado();
  };
  const jogo = prefs.modoJogo;
  const abertas = dados?.abertas ?? [];
  const pct = estado ? Math.round((estado.noNivel / estado.paraProximo) * 100) : 0;

  return (
    <>
      <Cabecalho
        titulo={jogo ? "Missões do dia" : "Pendências"}
        sub={jogo ? "O que a Arena precisa hoje. Cada missão vem de algo real e se conclui fazendo a ação de verdade." : "Tudo o que está esperando alguém, em uma lista."}
        quando={carregadoEm}
      >
        <div className="abas" role="tablist" style={{ margin: 0 }}>
          <button role="tab" aria-selected={de === "minhas"} className={de === "minhas" ? "ativa" : ""} onClick={() => setDe("minhas")}>{usuario.papel === "dono" ? "Minhas" : "Minhas e da equipe"}</button>
          <button role="tab" aria-selected={de === "todas"} className={de === "todas" ? "ativa" : ""} onClick={() => setDe("todas")}>Todas</button>
        </div>
      </Cabecalho>
      {(erro || aviso) && <div className="erro">{aviso || erro}</div>}
      {ganho && jogo && <Ganho pontos={ganho.pontos} chave={ganho.n} />}

      {jogo && estado && (
        <section className="hud">
          <div className="hud-nivel">
            <span className="hud-rotulo">Arena nível</span>
            <b>{estado.nivel}</b>
            <div className="barra-xp" role="progressbar" aria-label="Progresso até o próximo nível" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${pct}%` }} /></div>
            <span className="suave">{estado.noNivel} de {estado.paraProximo} pontos para o nível {estado.nivel + 1}</span>
          </div>
          <div className="hud-num"><span className="hud-rotulo">Hoje</span><b>+{estado.pontosHoje}</b><span className="suave">pontos do time</span></div>
          <div className="hud-num"><span className="hud-rotulo">Sequência</span><b>{estado.sequencia}</b><span className="suave">{estado.sequencia === 1 ? "dia" : "dias"} com a fila zerada</span></div>
          <div className="hud-num"><span className="hud-rotulo">Abertas</span><b>{abertas.length}</b><span className="suave">{abertas.length === 1 ? "missão" : "missões"}</span></div>
        </section>
      )}

      {!dados && !erro && <Esqueleto linhas={5} />}
      {dados && (jogo ? (
        <>
          {abertas.length === 0
            ? <Vazio desenho="boia" titulo="Tudo em dia!" texto="Nenhuma missão aberta. A Arena agradece." />
            : <ul className="lista-missoes">{abertas.map((m) => <CartaoMissao key={m.id} m={m} aoConcluir={aoConcluir} />)}</ul>}
          {dados.feitasHoje.length > 0 && (
            <section className="cartao feitas">
              <h2>Feitas hoje</h2>
              <ul>
                {dados.feitasHoje.map((m) => (
                  <li key={m.id}><Icone nome="ok" tamanho={18} /><span>{m.titulo}</span><span className="suave">{hora(m.concluidaEm)}{m.concluidaPor ? ` · ${m.concluidaPor}` : ""}</span><span className="moeda pequena">+{m.pontos}</span></li>
                ))}
              </ul>
            </section>
          )}
        </>
      ) : (
        <section className="cartao">
          <Tabela
            linhas={abertas} chave={(m) => m.id} busca={(m) => `${m.titulo} ${m.motivo}`}
            vazio={<Vazio desenho="boia" titulo="Nada pendente" />}
            colunas={[
              { titulo: "Pendência", valor: (m) => m.titulo, render: (m) => <><strong>{m.titulo}</strong><span className="suave">{m.motivo}</span></> },
              { titulo: "Quem pediu", valor: (m) => nomeAgente(m.agenteId), render: (m) => nomeAgente(m.agenteId) },
              { titulo: "Para", valor: (m) => PARA[m.para], render: (m) => PARA[m.para] },
              { titulo: "", valor: (m) => m.link, render: (m) => <a href={m.link}>Abrir</a> },
            ]}
          />
        </section>
      ))}
    </>
  );
}

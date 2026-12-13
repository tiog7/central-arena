import { useState } from "react";
import { api, ErroApi, Usuario } from "../api";
import { dataBr, hora, useDados } from "../tempoReal";
import { Cabecalho, Esqueleto, Etiqueta, Tom, Vazio } from "../visual/componentes";
import { FilaAprovacoes } from "./FilaAprovacoes";

type Agente = { id: string; nome: string; quandoEntra: string; faz: string; naoFaz: string; exigeAprovacao: boolean; ativo: boolean };
type Execucao = { chave: string; ultimaEm: string; ok: boolean; erro: string | null };
type Atividade = Record<string, { ultimaAcao: { acao: string; motivo: string | null; criadoEm: string } | null; pendentes: number; avisos: number; execucoes: Execucao[] }>;
type Aviso = { id: string; agenteId: string; nivel: "info" | "aviso" | "alerta"; titulo: string; texto: string; criadoEm: string };

/** Agentes que já trabalham. O Atendimento entra com a integração do WhatsApp e do Instagram. */
const TRABALHANDO = new Set(["gerente", "financeiro", "operacoes", "pesquisa", "producao", "publicacao"]);
const TOM_AVISO: Record<Aviso["nivel"], Tom> = { info: "info", aviso: "aviso", alerta: "alerta" };
const quando = (d: string) => `${dataBr(d) === dataBr(new Date()) ? "hoje" : dataBr(d)} às ${hora(d)}`;

function situacao(a: Agente, at: Atividade[string] | undefined): { tom: Tom; texto: string } {
  if (!TRABALHANDO.has(a.id)) return { tom: "info", texto: "Chega numa próxima fase" };
  if (!a.ativo) return { tom: "aviso", texto: "Pausado" };
  const falha = at?.execucoes.find((e) => !e.ok);
  if (falha) return { tom: "alerta", texto: "Com erro na última rodada" };
  const ultima = at?.execucoes.reduce<string | null>((m, e) => (!m || e.ultimaEm > m ? e.ultimaEm : m), null);
  if (!ultima) return { tom: "aviso", texto: "Ainda não rodou" };
  if (Date.now() - new Date(ultima).getTime() > (a.id === "pesquisa" ? 8 * 86400_000 : 15 * 60_000)) return { tom: "alerta", texto: `Parado desde ${quando(ultima)}` };
  return { tom: "ok", texto: "Trabalhando" };
}

function Avisos() {
  const { dados, recarregar } = useDados("/avisos", ["agentes"], { validar: (x): x is Aviso[] => Array.isArray(x) });
  const [erro, setErro] = useState("");
  const resolver = async (a: Aviso) => {
    try { await api(`/avisos/${a.id}`, { metodo: "PATCH", corpo: { resolvido: true } }); setErro(""); recarregar(); }
    catch (e) { setErro((e as ErroApi).message); }
  };
  if (!dados) return <Esqueleto linhas={2} />;
  if (!dados.length) return <Vazio desenho="boia" titulo="Nenhum aviso aberto" texto="Estoque, leituras do Next Fit e cobranças longas aparecem aqui quando precisam de alguém." />;
  return (
    <>
      {erro && <div className="erro">{erro}</div>}
      <ul className="lista-avisos">
        {dados.map((a) => (
          <li key={a.id}>
            <div>
              <Etiqueta tom={TOM_AVISO[a.nivel]}>{a.titulo}</Etiqueta>
              <p>{a.texto}</p>
              <span className="suave">{a.agenteId === "financeiro" ? "Financeiro" : a.agenteId === "operacoes" ? "Operações" : "Gerente"} · {quando(a.criadoEm)}</span>
            </div>
            <button className="sec pequeno" onClick={() => resolver(a)}>Resolvido</button>
          </li>
        ))}
      </ul>
    </>
  );
}

export function Agentes({ usuario }: { usuario: Usuario }) {
  const agentes = useDados("/agentes", ["agentes"], { validar: (x): x is Agente[] => Array.isArray(x) });
  const atividade = useDados<Atividade>("/agentes/atividade", ["agentes"], { recarregarMs: 60_000 });
  const [erro, setErro] = useState("");
  const dono = usuario.papel === "dono";

  const alternar = async (a: Agente, campo: "exigeAprovacao" | "ativo") => {
    try { await api(`/agentes/${a.id}`, { metodo: "PATCH", corpo: { [campo]: !a[campo] } }); setErro(""); agentes.recarregar(); }
    catch (e) { setErro((e as ErroApi).message); }
  };
  const lista = [...(agentes.dados ?? [])].sort((a, b) => Number(TRABALHANDO.has(b.id)) - Number(TRABALHANDO.has(a.id)));

  return (
    <>
      <Cabecalho titulo="Agentes" sub="O que cada agente fez, o que espera aprovação e o que precisa de alguém." quando={atividade.carregadoEm} />
      {(erro || agentes.erro) && <div className="erro">{erro || agentes.erro}</div>}

      <section className="cartao">
        <h2>Fila de aprovação</h2>
        <FilaAprovacoes />
      </section>

      <section className="cartao">
        <h2>Avisos dos agentes</h2>
        <Avisos />
      </section>

      <h2 className="titulo-secao">Equipe de agentes</h2>
      {!agentes.dados && !agentes.erro && <Esqueleto linhas={4} />}
      <div className="grade">
        {lista.map((a) => {
          const at = atividade.dados?.[a.id];
          const s = situacao(a, at);
          return (
            <div className={`cartao agente ${TRABALHANDO.has(a.id) ? "" : "futuro"}`} key={a.id}>
              <div className="linha" style={{ justifyContent: "space-between" }}>
                <h2 style={{ margin: 0 }}>{a.nome}</h2>
                <Etiqueta tom={s.tom}>{s.texto}</Etiqueta>
              </div>
              <div className="linha" style={{ margin: "8px 0" }}>
                <span className={a.exigeAprovacao ? "chip" : "chip off"}>{a.exigeAprovacao ? "Pede aprovação" : "Age sozinho"}</span>
                {!!at?.pendentes && <span className="chip aviso">{at.pendentes} para aprovar</span>}
                {!!at?.avisos && <span className="chip alerta">{at.avisos} {at.avisos === 1 ? "aviso" : "avisos"}</span>}
              </div>
              {at?.ultimaAcao ? (
                <p className="ultima-acao"><strong>Última ação:</strong> {at.ultimaAcao.acao} <span className="suave">({quando(at.ultimaAcao.criadoEm)})</span></p>
              ) : TRABALHANDO.has(a.id) ? <p className="suave">Nenhuma ação registrada ainda.</p> : null}
              {at?.execucoes.filter((e) => !e.ok).map((e) => <p key={e.chave} className="erro pequeno-texto">{e.erro}</p>)}
              <p style={{ margin: "4px 0" }}><strong>Entra:</strong> {a.quandoEntra}</p>
              <p style={{ margin: "4px 0" }}>{a.faz}</p>
              <p className="suave" style={{ margin: "4px 0" }}>{a.naoFaz}</p>
              {dono && (
                <div className="linha" style={{ marginTop: 10 }}>
                  <button className="sec" onClick={() => alternar(a, "exigeAprovacao")}>{a.exigeAprovacao ? "Liberar para agir sozinho" : "Exigir aprovação"}</button>
                  <button className="sec" onClick={() => alternar(a, "ativo")}>{a.ativo ? "Pausar" : "Ativar"}</button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

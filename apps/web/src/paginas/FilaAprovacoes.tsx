import { useEffect, useState } from "react";
import { api, ErroApi } from "../api";
import { dataBr, hora, useDados } from "../tempoReal";
import { Esqueleto, Etiqueta, Vazio } from "../visual/componentes";

export type Aprovacao = {
  id: string; agenteId: string; tipo: string; titulo: string; texto: string; para: string | null; telefone: string | null;
  motivo: string; situacao: "pendente" | "aprovada" | "recusada" | "enviada" | "vencida";
  decididoPor: string | null; decididoEm: string | null; criadoEm: string;
};
const lista = (x: unknown): x is Aprovacao[] => Array.isArray(x);

/** Link do WhatsApp com o texto pronto. Quem envia é a pessoa, pelo próprio WhatsApp. */
export function linkWhatsapp(telefone: string | null, texto: string) {
  let n = (telefone ?? "").replace(/\D/g, "");
  if (n.length === 10 || n.length === 11) n = `55${n}`;
  if (n.length < 12 || n.length > 13) return null;
  return `https://wa.me/${n}?text=${encodeURIComponent(texto)}`;
}

function Item({ a, aoMudar }: { a: Aprovacao; aoMudar: (erro?: string) => void }) {
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState(a.texto);
  const [recusando, setRecusando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [copiado, setCopiado] = useState(false);

  const agir = async (acao: "aprovar" | "recusar" | "enviada" | "reabrir", extra: object = {}) => {
    setOcupado(true);
    try { await api(`/aprovacoes/${a.id}`, { metodo: "PATCH", corpo: { acao, ...extra } }); aoMudar(); }
    catch (e) { aoMudar((e as ErroApi).message); }
    finally { setOcupado(false); }
  };
  const copiar = async () => {
    try { await navigator.clipboard.writeText(a.texto); setCopiado(true); setTimeout(() => setCopiado(false), 2500); }
    catch { aoMudar("Não deu para copiar. Selecione o texto e copie à mão."); }
  };
  const wa = a.situacao === "aprovada" ? linkWhatsapp(a.telefone, a.texto) : null;

  return (
    <li className={`aprovacao ${a.situacao}`}>
      <div className="aprovacao-topo">
        <strong>{a.titulo}</strong>
        <span className="suave">{dataBr(a.criadoEm)} {hora(a.criadoEm)}</span>
      </div>
      <p className="aprovacao-motivo"><Etiqueta tom="info">Por quê</Etiqueta> {a.motivo}</p>
      {editando ? (
        <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={5} aria-label="Texto do lembrete" />
      ) : (
        <blockquote className="aprovacao-texto">{a.texto}</blockquote>
      )}
      {recusando && (
        <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Motivo (opcional), por ex.: já pagou no balcão" aria-label="Motivo da recusa" />
      )}
      <div className="linha aprovacao-acoes">
        {a.situacao === "pendente" && !recusando && (editando ? (
          <>
            <button disabled={ocupado || texto.trim().length < 5} onClick={() => agir("aprovar", { texto: texto.trim() })}>Aprovar com esta edição</button>
            <button className="sec" disabled={ocupado} onClick={() => { setEditando(false); setTexto(a.texto); }}>Cancelar</button>
          </>
        ) : (
          <>
            <button disabled={ocupado} onClick={() => agir("aprovar")}>Aprovar</button>
            <button className="sec" disabled={ocupado} onClick={() => setEditando(true)}>Editar</button>
            <button className="sec" disabled={ocupado} onClick={() => setRecusando(true)}>Recusar</button>
          </>
        ))}
        {recusando && (
          <>
            <button disabled={ocupado} onClick={() => agir("recusar", motivo.trim() ? { motivo: motivo.trim() } : {})}>Confirmar recusa</button>
            <button className="sec" disabled={ocupado} onClick={() => setRecusando(false)}>Voltar</button>
          </>
        )}
        {a.situacao === "aprovada" && (
          <>
            <button className="sec" onClick={copiar}>{copiado ? "Copiado!" : "Copiar texto"}</button>
            {wa && <a className="botao sec" href={wa} target="_blank" rel="noreferrer">Abrir no WhatsApp</a>}
            <button disabled={ocupado} onClick={() => agir("enviada")}>Já enviei</button>
            <button className="sec" disabled={ocupado} onClick={() => setRecusando(true)}>Não enviar</button>
          </>
        )}
      </div>
      {a.situacao === "aprovada" && (
        <p className="suave pequeno-texto">Aprovado por {a.decididoPor}. Nada é enviado sozinho: mande pelo WhatsApp da recepção e marque "Já enviei".</p>
      )}
    </li>
  );
}

/** Fila de aprovações: tudo que um agente quer mandar para cliente passa por aqui antes. */
export function FilaAprovacoes({ tipo, vazio, aoCarregar }: { tipo?: string; vazio?: string; aoCarregar?: () => void }) {
  const pend = useDados("/aprovacoes", ["agentes"], { validar: lista });
  const carregou = !!(pend.dados || pend.erro);
  useEffect(() => { if (carregou) aoCarregar?.(); }, [carregou]); // eslint-disable-line react-hooks/exhaustive-deps
  const apr = useDados("/aprovacoes?situacao=aprovada", ["agentes"], { validar: lista });
  const [erro, setErro] = useState("");
  const filtro = (l: Aprovacao[] | null) => (l ?? []).filter((a) => !tipo || a.tipo === tipo);
  const pendentes = filtro(pend.dados), aprovadas = filtro(apr.dados);
  const aoMudar = (e?: string) => { setErro(e ?? ""); pend.recarregar(); apr.recarregar(); };

  if (!pend.dados && !pend.erro) return <Esqueleto linhas={3} />;
  return (
    <div className="fila">
      {(erro || pend.erro) && <div className="erro">{erro || pend.erro}</div>}
      {pendentes.length === 0 && aprovadas.length === 0 && <Vazio desenho="ondas" titulo="Nada para aprovar" texto={vazio ?? "Quando um agente preparar algo para um cliente, aparece aqui primeiro."} />}
      {pendentes.length > 0 && (
        <>
          <h3>Esperando aprovação <span className="contagem">{pendentes.length}</span></h3>
          <ul className="lista-aprovacoes">{pendentes.map((a) => <Item key={a.id + a.texto} a={a} aoMudar={aoMudar} />)}</ul>
        </>
      )}
      {aprovadas.length > 0 && (
        <>
          <h3>Aprovados, prontos para enviar <span className="contagem">{aprovadas.length}</span></h3>
          <ul className="lista-aprovacoes">{aprovadas.map((a) => <Item key={a.id + a.texto} a={a} aoMudar={aoMudar} />)}</ul>
        </>
      )}
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { api, ErroApi, Usuario } from "../api";
import { dataBr, hora, useDados } from "../tempoReal";
import { Cabecalho, Esqueleto, Etiqueta, Vazio } from "../visual/componentes";

type Recado = { id: string; autor: string; autorNome: string; para: "todos" | "dono" | "recepcao"; texto: string; criadoEm: string };
type Tarefa = { id: string; titulo: string; responsavel: "dono" | "recepcao"; responsavelNome: string; prazo: string | null; feita: boolean; criadaPor: string };

const AGENTES_QUE_FALAM = new Set(["gerente", "producao", "publicacao", "pesquisa"]);
const PARA = { todos: "Todos", dono: "Fabiano", recepcao: "Recepção" } as const;
const lista = <T,>(x: unknown): x is T[] => Array.isArray(x);

function dia(d: string) {
  const hoje = dataBr(new Date()), ontem = dataBr(new Date(Date.now() - 86400_000)), x = dataBr(d);
  return x === hoje ? "Hoje" : x === ontem ? "Ontem" : x;
}

function Conversa({ usuario }: { usuario: Usuario }) {
  const { dados, erro, recarregar } = useDados("/recados", ["agentes"], { validar: lista<Recado> });
  const [texto, setTexto] = useState("");
  const [para, setPara] = useState<Recado["para"]>(usuario.papel === "dono" ? "recepcao" : "dono");
  const [enviando, setEnviando] = useState(false);
  const [falha, setFalha] = useState("");
  const fim = useRef<HTMLDivElement>(null);
  useEffect(() => { fim.current?.scrollIntoView?.({ block: "nearest" }); }, [dados?.length]);

  const enviar = async () => {
    if (!texto.trim()) return;
    setEnviando(true);
    try { await api("/recados", { metodo: "POST", corpo: { texto: texto.trim(), para } }); setTexto(""); setFalha(""); recarregar(); }
    catch (e) { setFalha((e as ErroApi).message); }
    finally { setEnviando(false); }
  };

  let ultimoDia = "";
  return (
    <section className="cartao conversa">
      <h2>Recados</h2>
      {(erro || falha) && <div className="erro">{falha || erro}</div>}
      <div className="mensagens" aria-live="polite">
        {!dados && !erro && <Esqueleto linhas={4} />}
        {dados?.length === 0 && <Vazio desenho="ondas" titulo="Nenhum recado ainda" texto="Escreva abaixo. O Gerente lê, anota as tarefas e lembra os prazos." />}
        {dados?.map((r) => {
          const d = dia(r.criadoEm);
          const separador = d !== ultimoDia ? (ultimoDia = d) : null;
          const meu = r.autor === usuario.id, gerente = AGENTES_QUE_FALAM.has(r.autor);
          return (
            <div key={r.id}>
              {separador && <div className="dia-separador"><span>{separador}</span></div>}
              <div className={`balao ${meu ? "meu" : gerente ? "gerente" : "outro"}`}>
                <div className="balao-autor">{gerente ? `${r.autorNome} (agente)` : r.autorNome}{r.para !== "todos" && <span> para {PARA[r.para]}</span>}</div>
                <div className="balao-texto">{r.texto}</div>
                <div className="balao-hora">{hora(r.criadoEm)}</div>
              </div>
            </div>
          );
        })}
        <div ref={fim} />
      </div>
      <form className="escrever" onSubmit={(e) => { e.preventDefault(); enviar(); }}>
        <label className="suave" htmlFor="recado-para">Para</label>
        <select id="recado-para" aria-label="Para quem vai o recado" value={para} onChange={(e) => setPara(e.target.value as Recado["para"])}>
          <option value="todos">Todos</option>
          <option value="dono">Fabiano</option>
          <option value="recepcao">Recepção</option>
        </select>
        <textarea
          value={texto} onChange={(e) => setTexto(e.target.value)} rows={2} maxLength={2000} aria-label="Escreva um recado"
          placeholder="Ex.: Jaque, compra 10 toucas até sexta" onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(); } }}
        />
        <button disabled={enviando || !texto.trim()}>Enviar</button>
      </form>
    </section>
  );
}

function prazoTom(t: Tarefa) {
  if (!t.prazo || t.feita) return null;
  const ms = new Date(t.prazo).getTime() - Date.now();
  if (ms < 0) return <Etiqueta tom="alerta">Atrasada · {dataBr(t.prazo)} {hora(t.prazo)}</Etiqueta>;
  if (ms < 24 * 3600_000) return <Etiqueta tom="aviso">Até {dia(t.prazo).toLowerCase()} {hora(t.prazo)}</Etiqueta>;
  return <Etiqueta tom="info">Até {dataBr(t.prazo)} {hora(t.prazo)}</Etiqueta>;
}

function Tarefas({ usuario }: { usuario: Usuario }) {
  const [verFeitas, setVerFeitas] = useState(false);
  const { dados, erro, recarregar } = useDados(`/tarefas${verFeitas ? "?feitas=true" : ""}`, ["agentes"], { validar: lista<Tarefa> });
  const [titulo, setTitulo] = useState("");
  const [resp, setResp] = useState<Tarefa["responsavel"]>(usuario.papel);
  const [prazo, setPrazo] = useState("");
  const [falha, setFalha] = useState("");

  const agir = async (f: () => Promise<unknown>) => {
    try { await f(); setFalha(""); recarregar(); } catch (e) { setFalha((e as ErroApi).message); }
  };
  const criar = () => agir(async () => {
    await api("/tarefas", { metodo: "POST", corpo: { titulo: titulo.trim(), responsavel: resp, prazo: prazo ? `${prazo}:00-03:00` : null } });
    setTitulo(""); setPrazo("");
  });
  const grupos = (["recepcao", "dono"] as const).map((p) => ({ papel: p, itens: (dados ?? []).filter((t) => t.responsavel === p) }));

  return (
    <section className="cartao">
      <div className="linha" style={{ justifyContent: "space-between" }}>
        <h2 style={{ margin: 0 }}>Tarefas</h2>
        <label className="linha suave"><input type="checkbox" checked={verFeitas} onChange={(e) => setVerFeitas(e.target.checked)} /> Mostrar feitas</label>
      </div>
      {(erro || falha) && <div className="erro">{falha || erro}</div>}
      <form className="nova-tarefa" onSubmit={(e) => { e.preventDefault(); if (titulo.trim().length >= 2) criar(); }}>
        <input value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Nova tarefa" aria-label="Nova tarefa" maxLength={200} />
        <select value={resp} onChange={(e) => setResp(e.target.value as Tarefa["responsavel"])} aria-label="Responsável">
          <option value="recepcao">Recepção</option>
          <option value="dono">Fabiano</option>
        </select>
        <input type="datetime-local" value={prazo} onChange={(e) => setPrazo(e.target.value)} aria-label="Prazo (opcional)" />
        <button disabled={titulo.trim().length < 2}>Criar</button>
      </form>
      {!dados && !erro && <Esqueleto linhas={3} />}
      {dados?.length === 0 && <Vazio desenho="caixa" titulo="Nenhuma tarefa aberta" texto="As tarefas que o Gerente tirar dos recados também aparecem aqui." />}
      {grupos.filter((g) => g.itens.length).map((g) => (
        <div key={g.papel}>
          <h3>{g.itens[0].responsavelNome}</h3>
          <ul className="lista-tarefas">
            {g.itens.map((t) => (
              <li key={t.id} className={t.feita ? "feita" : ""}>
                <label>
                  <input type="checkbox" checked={t.feita} onChange={() => agir(() => api(`/tarefas/${t.id}`, { metodo: "PATCH", corpo: { feita: !t.feita } }))} />
                  <span>{t.titulo}</span>
                </label>
                <span className="tarefa-info">
                  {prazoTom(t)}
                  {t.criadaPor === "gerente" && <span className="suave pequeno-texto">pelo Gerente</span>}
                  <button className="botao-icone" aria-label={`Apagar a tarefa ${t.titulo}`} onClick={() => agir(() => api(`/tarefas/${t.id}`, { metodo: "DELETE" }))}>×</button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

export function Recados({ usuario }: { usuario: Usuario }) {
  return (
    <>
      <Cabecalho titulo="Recados" sub="Fabiano e recepção conversam aqui. O Gerente resume, transforma em tarefa e lembra os prazos." />
      <div className="recados-layout">
        <Conversa usuario={usuario} />
        <Tarefas usuario={usuario} />
      </div>
    </>
  );
}

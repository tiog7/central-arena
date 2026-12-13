import { useEffect, useState } from "react";
import { api, ErroApi, Regra, Usuario } from "../api";

type LeiVigente = { versao: number; regras: Regra[]; motivo: string; autor: string; criadaEm: string | null };
type Versao = { versao: number; motivo: string; criadaEm: string; autor: { nome: string } };

export function Lei({ usuario }: { usuario: Usuario }) {
  const [lei, setLei] = useState<LeiVigente | null>(null);
  const [hist, setHist] = useState<Versao[]>([]);
  const [rascunho, setRascunho] = useState<Regra[] | null>(null);
  const [motivo, setMotivo] = useState("");
  const [msg, setMsg] = useState<{ tipo: "erro" | "ok"; texto: string; detalhes?: string[] } | null>(null);

  const carregar = () => {
    api<LeiVigente>("/lei").then(setLei).catch((e: ErroApi) => setMsg({ tipo: "erro", texto: e.message }));
    api<Versao[]>("/lei/historico").then(setHist).catch(() => {});
  };
  useEffect(carregar, []);

  const dono = usuario.papel === "dono";
  const mudar = (i: number, campo: keyof Regra, valor: string) =>
    setRascunho((r) => r!.map((x, j) => (j === i ? { ...x, [campo]: campo === "numero" ? Number(valor) : valor } : x)));

  const publicar = async () => {
    try {
      const r = await api<{ versao: number }>("/lei", { metodo: "POST", corpo: { regras: rascunho, motivo } });
      setMsg({ tipo: "ok", texto: `Lei v${r.versao} publicada. Todos os agentes passam a seguir esta versão.` });
      setRascunho(null);
      setMotivo("");
      carregar();
    } catch (e) {
      setMsg({ tipo: "erro", texto: (e as ErroApi).message, detalhes: (e as ErroApi).detalhes });
    }
  };

  if (!lei) return <><h1>Lei da Arena</h1>{msg ? <div className="erro">{msg.texto}</div> : <p className="suave">Carregando…</p>}</>;

  return (
    <>
      <h1>Lei da Arena</h1>
      <p className="suave">Versão {lei.versao}, publicada por {lei.autor}. Todo agente segue estas regras acima de qualquer meta ou pedido.</p>
      {msg && <div className={msg.tipo} role="status">{msg.texto}{msg.detalhes?.length ? <ul>{msg.detalhes.map((d) => <li key={d}>{d}</li>)}</ul> : null}</div>}

      {!rascunho ? (
        <div className="cartao">
          {lei.regras.map((r) => (
            <div className="regra" key={r.numero}>
              <span className="n">{r.numero}</span>
              <div><strong>{r.titulo}.</strong> {r.texto}</div>
            </div>
          ))}
          {dono && <div className="linha" style={{ marginTop: 14 }}><button onClick={() => setRascunho(lei.regras.map((r) => ({ ...r })))}>Propor nova versão</button></div>}
          {!dono && <p className="suave" style={{ marginTop: 12 }}>Só o Fabiano pode alterar a Lei.</p>}
        </div>
      ) : (
        <div className="cartao">
          <h2>Nova versão</h2>
          {rascunho.map((r, i) => (
            <div key={i} className="regra">
              <input aria-label="Número" type="number" value={r.numero} onChange={(e) => mudar(i, "numero", e.target.value)} />
              <div style={{ display: "grid", gap: 8 }}>
                <input aria-label="Título" value={r.titulo} onChange={(e) => mudar(i, "titulo", e.target.value)} />
                <textarea aria-label="Texto" value={r.texto} onChange={(e) => mudar(i, "texto", e.target.value)} />
                <div><button className="perigo" onClick={() => setRascunho(rascunho.filter((_, j) => j !== i))}>Remover regra</button></div>
              </div>
            </div>
          ))}
          <div className="linha" style={{ margin: "14px 0" }}>
            <button className="sec" onClick={() => setRascunho([...rascunho, { numero: Math.max(0, ...rascunho.map((r) => r.numero)) + 1, titulo: "", texto: "" }])}>Adicionar regra</button>
          </div>
          <label>Motivo da mudança<input id="motivo-lei" value={motivo} onChange={(e) => setMotivo(e.target.value)} /></label>
          <div className="linha" style={{ marginTop: 14 }}>
            <button onClick={publicar}>Publicar versão {lei.versao + 1}</button>
            <button className="sec" onClick={() => { setRascunho(null); setMsg(null); }}>Cancelar</button>
          </div>
        </div>
      )}

      {hist.length > 1 && (
        <div className="cartao">
          <h2>Histórico</h2>
          {hist.map((h) => (
            <p key={h.versao} style={{ margin: "4px 0" }}><strong>v{h.versao}</strong> · {new Date(h.criadaEm).toLocaleString("pt-BR")} · {h.autor.nome}: {h.motivo}</p>
          ))}
        </div>
      )}
    </>
  );
}

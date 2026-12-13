import { useEffect, useState } from "react";
import { api, ErroApi } from "../api";

type Registro = { id: string; ator: string; acao: string; motivo: string | null; criadoEm: string; usuario: { nome: string } | null };

export function Diario() {
  const [lista, setLista] = useState<Registro[] | null>(null);
  const [erro, setErro] = useState("");
  useEffect(() => { api<Registro[]>("/diario?limite=100").then(setLista).catch((e: ErroApi) => setErro(e.message)); }, []);
  return (
    <>
      <h1>Diário do time</h1>
      <p className="suave">Toda ação de pessoa ou agente fica registrada com data, hora e motivo.</p>
      {erro && <div className="erro">{erro}</div>}
      <div className="cartao rolar" tabIndex={0} role="region" aria-label="Registros do diário">
        {lista === null ? <p className="suave">Carregando…</p> : lista.length === 0 ? <p className="suave">Nada registrado ainda.</p> : (
          <table className="tabela">
            <thead><tr><th>Quando</th><th>Quem</th><th>O quê</th></tr></thead>
            <tbody>
              {lista.map((r) => (
                <tr key={r.id}>
                  <td>{new Date(r.criadoEm).toLocaleString("pt-BR")}</td>
                  <td>{r.usuario?.nome ?? r.ator}</td>
                  <td>{r.acao}{r.motivo ? <span className="suave"> · {r.motivo}</span> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}

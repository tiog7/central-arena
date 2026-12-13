import { useEffect, useState } from "react";
import { api, ErroApi, Usuario } from "../api";

type Agente = { id: string; nome: string; quandoEntra: string; faz: string; naoFaz: string; exigeAprovacao: boolean; ativo: boolean };

export function Agentes({ usuario }: { usuario: Usuario }) {
  const [lista, setLista] = useState<Agente[]>([]);
  const [erro, setErro] = useState("");
  const carregar = () => api<Agente[]>("/agentes").then(setLista).catch((e: ErroApi) => setErro(e.message));
  useEffect(() => { carregar(); }, []);

  const alternar = async (a: Agente, campo: "exigeAprovacao" | "ativo") => {
    try {
      await api(`/agentes/${a.id}`, { metodo: "PATCH", corpo: { [campo]: !a[campo] } });
      carregar();
    } catch (e) {
      setErro((e as ErroApi).message);
    }
  };
  const dono = usuario.papel === "dono";

  return (
    <>
      <h1>Agentes</h1>
      <p className="suave">Os agentes começam a trabalhar nas fases 4 a 6. Aqui o Fabiano decide quem age sozinho e quem precisa de aprovação.</p>
      {erro && <div className="erro">{erro}</div>}
      <div className="grade">
        {lista.map((a) => (
          <div className="cartao" key={a.id}>
            <h2>{a.nome}</h2>
            <div className="linha" style={{ marginBottom: 8 }}>
              <span className={a.ativo ? "chip" : "chip off"}>{a.ativo ? "Ativo" : "Pausado"}</span>
              <span className={a.exigeAprovacao ? "chip" : "chip off"}>{a.exigeAprovacao ? "Pede aprovação" : "Age sozinho"}</span>
            </div>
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
        ))}
      </div>
    </>
  );
}

import { FormEvent, useState } from "react";
import { api, ErroApi, Usuario } from "../api";

export function Conta({ usuario }: { usuario: Usuario }) {
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [msg, setMsg] = useState<{ tipo: "erro" | "ok"; texto: string } | null>(null);
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api("/auth/trocar-senha", { metodo: "POST", corpo: { atual, nova } });
      setMsg({ tipo: "ok", texto: "Senha alterada." });
      setAtual(""); setNova("");
    } catch (e) {
      const err = e as ErroApi;
      setMsg({ tipo: "erro", texto: [err.message, ...err.detalhes].join(" ") });
    }
  };
  return (
    <>
      <h1>Minha conta</h1>
      <p className="suave">{usuario.nome} · {usuario.papel === "dono" ? "Dono" : "Recepção"}</p>
      <form className="cartao" onSubmit={enviar} style={{ display: "grid", gap: 12, maxWidth: 420 }}>
        <h2>Trocar senha</h2>
        {msg && <div className={msg.tipo}>{msg.texto}</div>}
        <label>Senha atual<input id="senha-atual" type="password" autoComplete="current-password" value={atual} onChange={(e) => setAtual(e.target.value)} required /></label>
        <label>Nova senha (mínimo 8 caracteres)<input id="senha-nova" type="password" autoComplete="new-password" value={nova} onChange={(e) => setNova(e.target.value)} required minLength={8} /></label>
        <button>Salvar</button>
      </form>
    </>
  );
}

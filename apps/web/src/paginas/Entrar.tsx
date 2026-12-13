import { FormEvent, useState } from "react";
import { api, ErroApi, Usuario } from "../api";

export function Entrar({ aoEntrar }: { aoEntrar: (u: Usuario) => void }) {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setErro("");
    setEnviando(true);
    try {
      const r = await api<{ usuario: Usuario }>("/auth/login", { metodo: "POST", corpo: { email, senha } });
      aoEntrar(r.usuario);
    } catch (e) {
      setErro((e as ErroApi).message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="entrar">
      <form onSubmit={enviar}>
        <img src="/logo.jpg" alt="Arena Petrovale" />
        <h1 style={{ textAlign: "center" }}>Central Arena</h1>
        {erro && <div className="erro" role="alert">{erro}</div>}
        <label>E-mail<input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label>Senha<input id="senha" type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} required /></label>
        <button disabled={enviando}>{enviando ? "Entrando…" : "Entrar"}</button>
      </form>
    </div>
  );
}

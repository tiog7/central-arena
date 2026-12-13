import { FormEvent, useState } from "react";
import { api, ErroApi, Usuario } from "../api";
import { PiscinaPixel } from "../piscina/PiscinaPixel";
import { exemploPiscina, paraCena } from "./Piscina";

const CENA_FUNDO = paraCena(exemploPiscina(), new Date());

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
    <main className="entrar">
      <div className="fundo-piscina" aria-hidden><PiscinaPixel dados={CENA_FUNDO} rotulo="" interativo={false} /></div>
      <form onSubmit={enviar}>
        <img className="logo" src="/logo-256.jpg" width="251" height="256" alt="Arena Petrovale" />
        <h1 style={{ textAlign: "center", margin: 0 }}>Central Arena</h1>
        <p className="suave" style={{ textAlign: "center", margin: 0 }}>Painel da Arena Petrovale</p>
        {erro && <div className="erro" role="alert">{erro}</div>}
        <label>E-mail<input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label>Senha<input id="senha" type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} required /></label>
        <button disabled={enviando}>{enviando ? "Entrando…" : "Entrar"}</button>
      </form>
    </main>
  );
}

import { FormEvent, useEffect, useState } from "react";
import { Tutorial } from "../jogo/Tutorial";
import { desligarPush, ligarPush, situacaoPush, useInstalar, type SituacaoPush } from "../pwa";
import { api, ErroApi, Usuario } from "../api";
import { useJogo } from "../jogo/jogo";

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
      <PreferenciasJogo />
      <AppENotificacoes dono={usuario.papel === "dono"} />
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

function PreferenciasJogo() {
  const { prefs, mudar } = useJogo();
  return (
    <section className="cartao preferencias" style={{ maxWidth: 520 }}>
      <h2>Jeito de usar</h2>
      <label className="interruptor">
        <input type="checkbox" checked={prefs.modoJogo} onChange={(e) => mudar({ modoJogo: e.target.checked })} />
        <span><b>Modo jogo</b><small>Missões com pontos da Arena, personagens e animações. Desligado, o app mostra só listas e tabelas.</small></span>
      </label>
      <label className="interruptor">
        <input type="checkbox" checked={prefs.som} onChange={(e) => mudar({ som: e.target.checked })} />
        <span><b>Sons</b><small>Sons curtos ao concluir uma missão. Começa desligado.</small></span>
      </label>
    </section>
  );
}

const TEXTO_PUSH: Record<SituacaoPush, string> = {
  "sem-suporte": "Este navegador não recebe notificações. No iPhone, instale o app na tela inicial primeiro.",
  "sem-servidor": "As notificações ainda não foram ligadas no servidor (chaves VAPID no .env, veja o GUIA).",
  bloqueado: "As notificações estão bloqueadas nas configurações do navegador para este site.",
  desligado: "Desligadas neste aparelho.",
  ligado: "Ligadas neste aparelho.",
};

function AppENotificacoes({ dono }: { dono: boolean }) {
  const { prefs, mudar } = useJogo();
  const { instalado, podeInstalar, dicaIphone, instalar } = useInstalar();
  const [push, setPush] = useState<SituacaoPush | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [tutorial, setTutorial] = useState(false);
  useEffect(() => { situacaoPush().then(setPush).catch(() => setPush("sem-suporte")); }, []);
  const alternarPush = async () => {
    setOcupado(true);
    try { setPush(push === "ligado" ? await desligarPush() : await ligarPush()); } catch { setPush(await situacaoPush().catch(() => "sem-suporte" as const)); } finally { setOcupado(false); }
  };
  const tipo = (k: string) => prefs.notificacoes[k] !== false;
  const marcar = (k: string, v: boolean) => mudar({ notificacoes: { ...prefs.notificacoes, [k]: v } });
  return (
    <section className="cartao preferencias" style={{ maxWidth: 520 }}>
      <h2>App e notificações</h2>
      {instalado ? <p className="suave">O app já está instalado neste aparelho.</p>
        : podeInstalar ? <button onClick={instalar}>Instalar o app</button>
        : dicaIphone ? <p className="suave">No iPhone: toque em Compartilhar e depois em "Adicionar à Tela de Início".</p>
        : <p className="suave">Para instalar, use o menu do navegador ("Instalar app" ou "Adicionar à tela inicial").</p>}
      <div className="linha" style={{ alignItems: "center", gap: 12, marginTop: 8 }}>
        <span style={{ flex: 1 }}><b>Notificações no celular</b><br /><small className="suave">{push ? TEXTO_PUSH[push] : "Conferindo…"}</small></span>
        {(push === "ligado" || push === "desligado") && <button className="sec" disabled={ocupado} onClick={alternarPush}>{push === "ligado" ? "Desligar" : "Ligar"}</button>}
      </div>
      <p className="suave" style={{ fontSize: 13 }}>As notificações dizem só quantidades (por exemplo, "2 itens para aprovar"), nunca nomes de alunos.</p>
      <label className="interruptor"><input type="checkbox" checked={tipo("fila")} onChange={(e) => marcar("fila", e.target.checked)} /><span><b>Fila de aprovação</b><small>Quando chega algo novo para aprovar.</small></span></label>
      <label className="interruptor"><input type="checkbox" checked={tipo("conquistas")} onChange={(e) => marcar("conquistas", e.target.checked)} /><span><b>Conquistas da Arena</b><small>Quando a Arena ganha uma conquista.</small></span></label>
      {dono && <label className="interruptor"><input type="checkbox" checked={tipo("servicos")} onChange={(e) => marcar("servicos", e.target.checked)} /><span><b>Serviço parado</b><small>Se o robô ou os agentes pararem. O ntfy continua como reserva.</small></span></label>}
      <button className="sec" onClick={() => setTutorial(true)}>Rever o tutorial</button>
      {tutorial && <Tutorial forcar aoFechar={() => setTutorial(false)} />}
    </section>
  );
}

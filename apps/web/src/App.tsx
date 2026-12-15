import { Component, lazy, ReactNode, Suspense, useEffect, useState } from "react";
import { api, ErroApi, Usuario } from "./api";
import { Entrar } from "./paginas/Entrar";
const Lei = lazy(() => import("./paginas/Lei").then((m) => ({ default: m.Lei })));
const Base = lazy(() => import("./paginas/Base").then((m) => ({ default: m.Base })));
const Agentes = lazy(() => import("./paginas/Agentes").then((m) => ({ default: m.Agentes })));
const Recados = lazy(() => import("./paginas/Recados").then((m) => ({ default: m.Recados })));
const Conteudo = lazy(() => import("./paginas/Conteudo").then((m) => ({ default: m.Conteudo })));
const Missoes = lazy(() => import("./paginas/Missoes").then((m) => ({ default: m.Missoes })));
import { Arena } from "./paginas/Arena";
const Progresso = lazy(() => import("./paginas/Progresso").then((m) => ({ default: m.Progresso })));
import { JogoProvider, Placar, useJogo } from "./jogo/jogo";
const Diario = lazy(() => import("./paginas/Diario").then((m) => ({ default: m.Diario })));
const Conta = lazy(() => import("./paginas/Conta").then((m) => ({ default: m.Conta })));
const Piscina = lazy(() => import("./paginas/Piscina").then((m) => ({ default: m.Piscina })));
const Mensalidades = lazy(() => import("./paginas/Mensalidades").then((m) => ({ default: m.Mensalidades })));
const Acessos = lazy(() => import("./paginas/Acessos").then((m) => ({ default: m.Acessos })));
const Painel = lazy(() => import("./paginas/Painel").then((m) => ({ default: m.Painel })));
const Estoque = lazy(() => import("./paginas/Estoque").then((m) => ({ default: m.Estoque })));
const Caixa = lazy(() => import("./paginas/Caixa").then((m) => ({ default: m.Caixa })));
import { Conexao, hora, TempoRealProvider } from "./tempoReal";
import { Icone } from "./visual/Icone";
import { BotaoComando, Comando, type ItemComando } from "./visual/Comando";
import { Tutorial } from "./jogo/Tutorial";
import { limparDadosOffline, useInstalar, useOnline } from "./pwa";

const PAGINAS = [
  { id: "arena", nome: "Arena", curto: "Arena", icone: "arena", C: Arena, principal: true },
  { id: "painel", nome: "Como a Arena está", curto: "Painel", icone: "painel", C: Painel, principal: true },
  { id: "missoes", nome: "Missões do dia", curto: "Missões", icone: "missoes", C: Missoes, principal: true },
  { id: "piscina", nome: "Piscina ao vivo", curto: "Piscina", icone: "piscina", C: Piscina, principal: true },
  { id: "mensalidades", nome: "Mensalidades", curto: "Mensal.", icone: "mensalidades", C: Mensalidades, principal: false },
  { id: "caixa", nome: "Caixa", curto: "Caixa", icone: "caixa", C: Caixa, principal: false },
  { id: "acessos", nome: "Acessos", curto: "Acessos", icone: "acessos", C: Acessos, principal: false },
  { id: "estoque", nome: "Estoque", curto: "Estoque", icone: "estoque", C: Estoque, principal: false },
  { id: "recados", nome: "Recados e tarefas", curto: "Recados", icone: "recados", C: Recados, principal: false },
  { id: "conteudo", nome: "Conteúdo", curto: "Conteúdo", icone: "conteudo", C: Conteudo, principal: false },
  { id: "progresso", nome: "Progresso", curto: "Progresso", icone: "trofeu", C: Progresso, principal: false },
  { id: "agentes", nome: "Agentes", curto: "Agentes", icone: "agentes", C: Agentes, principal: false },
  { id: "diario", nome: "Diário", curto: "Diário", icone: "diario", C: Diario, principal: false },
  { id: "lei", nome: "Lei da Arena", curto: "Lei", icone: "lei", C: Lei, principal: false },
  { id: "base", nome: "Base da Arena", curto: "Base", icone: "base", C: Base, principal: false },
  { id: "conta", nome: "Minha conta", curto: "Conta", icone: "conta", C: Conta, principal: false },
] as const;

const paginaDoHash = () => {
  const h = location.hash.slice(1).split("?")[0];
  return PAGINAS.some((p) => p.id === h) ? h : "arena";
};

/** Se uma tela tiver um erro inesperado, só ela mostra o aviso; o resto do app continua funcionando. */
class Protecao extends Component<{ children: ReactNode }, { erro: boolean }> {
  state = { erro: false };
  static getDerivedStateFromError() { return { erro: true }; }
  componentDidCatch(e: unknown) { console.error(e); }
  render() {
    return this.state.erro
      ? <div className="erro">Esta tela teve um problema ao mostrar os dados. Recarregue a página; se continuar, o erro já ficou registrado.</div>
      : this.props.children;
  }
}

type Tema = "auto" | "claro" | "escuro";
const lerLocal = (k: string, padrao: string) => { try { return localStorage.getItem(k) ?? padrao; } catch { return padrao; } };
const gravarLocal = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* modo privado */ } };

function useTema() {
  const [tema, setTema] = useState<Tema>(() => lerLocal("arena-tema", "auto") as Tema);
  useEffect(() => {
    if (tema === "auto") document.documentElement.removeAttribute("data-tema");
    else document.documentElement.setAttribute("data-tema", tema);
    gravarLocal("arena-tema", tema);
  }, [tema]);
  const proximo = () => setTema((t) => (t === "auto" ? "claro" : t === "claro" ? "escuro" : "auto"));
  return { tema, proximo };
}

function BotaoTema({ tema, proximo, rotulo }: { tema: Tema; proximo: () => void; rotulo?: boolean }) {
  const nome = { auto: "Tema do aparelho", claro: "Tema claro", escuro: "Tema escuro" }[tema];
  return (
    <button className="botao-icone" onClick={proximo} title={`${nome} (toque para trocar)`} aria-label={`${nome}. Trocar tema`}>
      <Icone nome={tema === "auto" ? "auto" : tema === "claro" ? "sol" : "lua"} />{rotulo && <span>{nome}</span>}
    </button>
  );
}

/** "Missões do dia" no modo jogo, "Pendências" no modo painel. */
function NomeDaPagina({ id, nome, curto }: { id: string; nome: string; curto?: boolean }) {
  const { prefs } = useJogo();
  if (id === "arena") return <>{prefs.modoJogo ? nome : "Visão geral"}</>;
  if (id === "progresso") return <>{prefs.modoJogo ? nome : "Indicadores"}</>;
  if (id !== "missoes") return <>{nome}</>;
  return <>{prefs.modoJogo ? (curto ? "Missões" : "Missões do dia") : "Pendências"}</>;
}

function Relogio() {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setAgora(new Date()), 15_000); return () => clearInterval(t); }, []);
  const dia = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "2-digit", month: "long" }).format(agora);
  return <div className="relogio"><b>{hora(agora)}</b><span>{dia}</span></div>;
}

/** Só id, nome e papel da equipe, para o app abrir sem internet. Sai da conta = apaga. */
const lembrarUsuario = (u: Usuario | null) => { try { if (u) localStorage.setItem("arena-usuario", JSON.stringify({ id: u.id, nome: u.nome, papel: u.papel })); else localStorage.removeItem("arena-usuario"); } catch { /* modo privado */ } };
const usuarioLembrado = (): Usuario | null => { try { const u = JSON.parse(localStorage.getItem("arena-usuario") ?? "null"); return u && typeof u.nome === "string" ? u : null; } catch { return null; } };

function FaixaOffline() {
  const online = useOnline();
  if (online) return null;
  return <div className="faixa-offline" role="status"><Icone nome="aviso" tamanho={18} /> Sem internet: mostrando a última cópia dos dados. Aprovar e editar voltam quando a conexão voltar.</div>;
}

function BotaoInstalar() {
  const { podeInstalar, instalar } = useInstalar();
  if (!podeInstalar) return null;
  return <button className="botao-icone" onClick={instalar}><Icone nome="baixar" /><span>Instalar o app</span></button>;
}

export function App() {
  const [usuario, setUsuario] = useState<Usuario | null | undefined>(undefined);
  const [pagina, setPagina] = useState(paginaDoHash);
  const [recolhido, setRecolhido] = useState(() => lerLocal("arena-menu", "aberto") === "recolhido");
  const [mais, setMais] = useState(false);
  const { tema, proximo } = useTema();

  useEffect(() => {
    api<{ usuario: Usuario }>("/auth/eu")
      .then((r) => { setUsuario(r?.usuario ?? null); lembrarUsuario(r?.usuario ?? null); })
      // sem internet: continua com quem estava conectado neste aparelho (só leitura da última cópia)
      .catch((e) => setUsuario(e instanceof ErroApi && e.status === 0 ? usuarioLembrado() : null));
    const aoMudar = () => { setPagina(paginaDoHash()); setMais(false); };
    addEventListener("hashchange", aoMudar);
    return () => removeEventListener("hashchange", aoMudar);
  }, []);

  useEffect(() => { gravarLocal("arena-menu", recolhido ? "recolhido" : "aberto"); }, [recolhido]);

  if (usuario === undefined) return <div className="carregando-app"><img src="/logo-256.jpg" width="251" height="256" alt="" /><span>Carregando…</span></div>;
  if (usuario === null) return <Entrar aoEntrar={(u) => { setUsuario(u); lembrarUsuario(u); }} />;

  const atual = PAGINAS.find((p) => p.id === pagina) ?? PAGINAS[0];
  const sair = async () => {
    await api("/auth/logout", { metodo: "POST" }).catch(() => {});
    await limparDadosOffline();
    lembrarUsuario(null);
    setUsuario(null);
  };

  return (
    <TempoRealProvider>
      <JogoProvider>
      <div className={`casca ${recolhido ? "recolhido" : ""}`}>
        <button type="button" className="pular" onClick={() => document.getElementById("conteudo")?.focus()}>Pular para o conteúdo</button>
        <nav className="lateral" aria-label="Menu principal">
          <a href="#arena" className="marca" aria-label="Central Arena, início">
            <img src="/logo-256.jpg" width="251" height="256" alt="" />
            <span><b>Central</b> Arena</span>
          </a>
          <div className="lateral-links">
            {PAGINAS.map((p, i) => (
              <a key={p.id} href={`#${p.id}`} className={p.id === atual.id ? "ativo" : ""} aria-current={p.id === atual.id ? "page" : undefined} title={recolhido ? p.nome : undefined}>
                {i === 6 && <hr />}
                <Icone nome={p.icone} /><span><NomeDaPagina id={p.id} nome={p.nome} /></span>
              </a>
            ))}
          </div>
          <button className="recolher" onClick={() => setRecolhido((r) => !r)} aria-label={recolhido ? "Abrir menu" : "Recolher menu"}>
            <Icone nome={recolhido ? "expandir" : "recolher"} /><span>Recolher</span>
          </button>
        </nav>

        <header className="topo">
          <Relogio />
          <div className="topo-dir">
            <BotaoComando />
            <Placar />
            <Conexao />
            <BotaoTema tema={tema} proximo={proximo} />
            <div className="usuario">
              <span className="avatar" aria-hidden>{usuario.nome.slice(0, 1)}</span>
              <span className="usuario-nome">{usuario.nome}</span>
            </div>
            <button className="botao-icone" onClick={sair} aria-label="Sair" title="Sair"><Icone nome="sair" /></button>
          </div>
        </header>

        <FaixaOffline />
        <main id="conteudo" key={atual.id} tabIndex={-1}>
          <Protecao key={atual.id}><Suspense fallback={<div className="carregando-tela" aria-busy="true"><span className="sr-only">Carregando…</span></div>}><atual.C usuario={usuario} /></Suspense></Protecao>
        </main>

        <nav className="barra-celular" aria-label="Atalhos">
          {PAGINAS.filter((p) => p.principal).map((p) => (
            <a key={p.id} href={`#${p.id}`} className={p.id === atual.id ? "ativo" : ""} aria-current={p.id === atual.id ? "page" : undefined}>
              <Icone nome={p.icone} /><span><NomeDaPagina id={p.id} nome={p.curto} curto /></span>
            </a>
          ))}
          <button className={!atual.principal || mais ? "ativo" : ""} onClick={() => setMais((m) => !m)} aria-expanded={mais}>
            <Icone nome="mais" /><span>Mais</span>
          </button>
        </nav>
        {mais && (
          <div className="folha-fundo" onClick={() => setMais(false)}>
            <div className="folha" role="dialog" aria-label="Mais opções" onClick={(e) => e.stopPropagation()}>
              <div className="folha-alca" />
              {PAGINAS.filter((p) => !p.principal).map((p) => (
                <a key={p.id} href={`#${p.id}`} className={p.id === atual.id ? "ativo" : ""}><Icone nome={p.icone} /><span>{p.nome}</span></a>
              ))}
              <hr />
              <BotaoInstalar />
              <BotaoTema tema={tema} proximo={proximo} rotulo />
              <button className="botao-icone" onClick={sair}><Icone nome="sair" /><span>Sair ({usuario.nome})</span></button>
            </div>
          </div>
        )}
      </div>
      <Comando itens={[
        ...PAGINAS.map((p): ItemComando => ({ id: p.id, nome: p.nome, icone: p.icone, dica: "Tela", fazer: () => { location.hash = p.id; setTimeout(() => document.getElementById("conteudo")?.focus(), 60); } })),
        { id: "tema", nome: "Trocar tema (claro, escuro ou do aparelho)", icone: tema === "escuro" ? "lua" : "sol", dica: "Ação", fazer: proximo },
        { id: "sair", nome: "Sair da conta", icone: "sair", dica: "Ação", fazer: sair },
      ]} />
      <Tutorial />
      </JogoProvider>
    </TempoRealProvider>
  );
}

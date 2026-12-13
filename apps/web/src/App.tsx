import { Component, ReactNode, useEffect, useState } from "react";
import { api, ErroApi, Usuario } from "./api";
import { Entrar } from "./paginas/Entrar";
import { Lei } from "./paginas/Lei";
import { Base } from "./paginas/Base";
import { Agentes } from "./paginas/Agentes";
import { Diario } from "./paginas/Diario";
import { Conta } from "./paginas/Conta";
import { Piscina } from "./paginas/Piscina";
import { Mensalidades } from "./paginas/Mensalidades";
import { Acessos } from "./paginas/Acessos";
import { Estoque } from "./paginas/Estoque";
import { Conexao, TempoRealProvider } from "./tempoReal";

const PAGINAS = [
  { id: "piscina", nome: "Piscina ao vivo", C: Piscina },
  { id: "mensalidades", nome: "Mensalidades", C: Mensalidades },
  { id: "acessos", nome: "Acessos", C: Acessos },
  { id: "estoque", nome: "Estoque", C: Estoque },
  { id: "lei", nome: "Lei da Arena", C: Lei },
  { id: "base", nome: "Base da Arena", C: Base },
  { id: "agentes", nome: "Agentes", C: Agentes },
  { id: "diario", nome: "Diário", C: Diario },
  { id: "conta", nome: "Minha conta", C: Conta },
] as const;

const paginaDoHash = () => {
  const h = location.hash.slice(1);
  return PAGINAS.some((p) => p.id === h) ? h : "piscina";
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

export function App() {
  const [usuario, setUsuario] = useState<Usuario | null | undefined>(undefined);
  const [pagina, setPagina] = useState(paginaDoHash);

  useEffect(() => {
    api<{ usuario: Usuario }>("/auth/eu")
      .then((r) => setUsuario(r.usuario))
      .catch((e: ErroApi) => setUsuario(e.status === 401 ? null : null));
    const aoMudar = () => setPagina(paginaDoHash());
    addEventListener("hashchange", aoMudar);
    return () => removeEventListener("hashchange", aoMudar);
  }, []);

  if (usuario === undefined) return <div className="entrar"><p style={{ color: "#fff" }}>Carregando…</p></div>;
  if (usuario === null) return <Entrar aoEntrar={setUsuario} />;

  const atual = PAGINAS.find((p) => p.id === pagina) ?? PAGINAS[0];
  const sair = async () => {
    await api("/auth/logout", { metodo: "POST" }).catch(() => {});
    setUsuario(null);
  };

  return (
    <TempoRealProvider>
    <div className="casca">
      <nav className="lateral">
        <img src="/logo.jpg" alt="Arena Petrovale" />
        {PAGINAS.map((p) => (
          <a key={p.id} href={`#${p.id}`} className={p.id === atual.id ? "ativo" : ""}>{p.nome}</a>
        ))}
        <div className="rodape">
          <Conexao />
          <span>{usuario.nome}</span>
          <button onClick={sair}>Sair</button>
        </div>
      </nav>
      <main>
        <Protecao key={atual.id}><atual.C usuario={usuario} /></Protecao>
      </main>
    </div>
    </TempoRealProvider>
  );
}

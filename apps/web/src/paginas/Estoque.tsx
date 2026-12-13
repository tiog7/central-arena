import { useState } from "react";
import { api, ErroApi, reais } from "../api";
import { useDados } from "../tempoReal";
import { Cabecalho, Esqueleto, Etiqueta, NumeroAnimado, Tabela, Vazio } from "../visual/componentes";
import { Icone } from "../visual/Icone";

type Produto = { id: string; descricao: string; quantidade: number; minimo: number; precoCentavos: number | null; abaixoDoMinimo: boolean };

function Minimo({ p, aoSalvar }: { p: Produto; aoSalvar: (erro?: string) => void }) {
  const [valor, setValor] = useState(String(p.minimo));
  const [salvando, setSalvando] = useState(false);
  const mudou = valor !== String(p.minimo);
  const salvar = async () => {
    const n = Number(valor);
    if (!Number.isInteger(n) || n < 0) return aoSalvar("O mínimo precisa ser um número inteiro, 0 ou mais.");
    setSalvando(true);
    try { await api(`/dados/estoque/${p.id}/minimo`, { metodo: "PATCH", corpo: { minimo: n } }); aoSalvar(); }
    catch (e) { aoSalvar((e as ErroApi).message); }
    finally { setSalvando(false); }
  };
  return (
    <form className="minimo" onSubmit={(e) => { e.preventDefault(); salvar(); }}>
      <input type="number" min={0} inputMode="numeric" value={valor} onChange={(e) => setValor(e.target.value)} aria-label={`Mínimo de ${p.descricao}`} />
      {mudou && <button disabled={salvando}>Salvar</button>}
    </form>
  );
}

export function Estoque() {
  const { dados, erro, recarregar, carregadoEm } = useDados<Produto[]>("/dados/estoque", ["estoque"], { validar: (x): x is Produto[] => Array.isArray(x) });
  const [aviso, setAviso] = useState("");
  const lista = [...(dados ?? [])].sort((a, b) => Number(b.abaixoDoMinimo) - Number(a.abaixoDoMinimo) || a.descricao.localeCompare(b.descricao));
  const baixos = lista.filter((p) => p.abaixoDoMinimo).length;
  return (
    <>
      <Cabecalho titulo="Estoque" sub="Quantidade lida do Next Fit. O mínimo é da Central e vale na hora para os dois." quando={carregadoEm} />
      {erro && <div className="erro">{erro}</div>}
      {aviso && <div className="erro">{aviso}</div>}
      {!dados && !erro && <Esqueleto numeros={2} linhas={5} />}
      {dados && (
        <>
          <div className="numeros">
            <div className="numero"><span><Icone nome="estoque" tamanho={16} />Produtos</span><b><NumeroAnimado valor={lista.length} /></b></div>
            <div className={`numero ${baixos ? "alerta-n" : "ok-n"}`}><span><Icone nome={baixos ? "alerta" : "ok"} tamanho={16} />Abaixo do mínimo</span><b><NumeroAnimado valor={baixos} /></b></div>
          </div>
          <div className="cartao">
            <Tabela
              linhas={lista} chave={(p) => p.id} busca={(p) => p.descricao}
              classeLinha={(p) => (p.abaixoDoMinimo ? "linha-alerta" : "")}
              vazio={<Vazio desenho="caixa" titulo="Nenhum produto lido ainda" />}
              colunas={[
                { titulo: "Produto", valor: (p) => p.descricao, render: (p) => <strong>{p.descricao}</strong> },
                { titulo: "Situação", valor: (p) => Number(p.abaixoDoMinimo), render: (p) => p.abaixoDoMinimo ? <Etiqueta tom="alerta">Repor</Etiqueta> : <Etiqueta tom="ok">Ok</Etiqueta> },
                { titulo: "Em estoque", valor: (p) => p.quantidade, alinhar: "direita", render: (p) => <b>{p.quantidade}</b> },
                { titulo: "Mínimo", valor: (p) => p.minimo, render: (p) => <Minimo key={p.minimo} p={p} aoSalvar={(e) => { setAviso(e ?? ""); if (!e) recarregar(); }} /> },
                { titulo: "Preço", valor: (p) => p.precoCentavos ?? 0, alinhar: "direita", render: (p) => (p.precoCentavos != null ? reais(p.precoCentavos) : "-") },
              ]}
            />
          </div>
        </>
      )}
    </>
  );
}

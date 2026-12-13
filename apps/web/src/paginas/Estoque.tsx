import { useState } from "react";
import { api, ErroApi, reais } from "../api";
import { useDados } from "../tempoReal";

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
  const { dados, erro, recarregar } = useDados<Produto[]>("/dados/estoque", ["estoque"], { validar: (x): x is Produto[] => Array.isArray(x) });
  const [aviso, setAviso] = useState("");
  const lista = [...(dados ?? [])].sort((a, b) => Number(b.abaixoDoMinimo) - Number(a.abaixoDoMinimo) || a.descricao.localeCompare(b.descricao));
  const baixos = lista.filter((p) => p.abaixoDoMinimo).length;
  return (
    <>
      <h1>Estoque</h1>
      {erro && <div className="erro">{erro}</div>}
      {aviso && <div className="erro">{aviso}</div>}
      {!dados && !erro && <p className="suave">Aguardando leitura.</p>}
      {dados && (
        <>
          <div className="numeros">
            <div className="numero"><span>Produtos</span><b>{lista.length}</b></div>
            <div className={`numero ${baixos ? "alerta-n" : "ok-n"}`}><span>Abaixo do mínimo</span><b>{baixos}</b></div>
          </div>
          <div className="cartao rolar">
            <table className="tabela">
              <thead><tr><th>Produto</th><th>Em estoque</th><th>Mínimo</th><th>Preço</th></tr></thead>
              <tbody>{lista.map((p) => (
                <tr key={p.id} className={p.abaixoDoMinimo ? "linha-alerta" : ""}>
                  <td>{p.descricao} {p.abaixoDoMinimo && <span className="chip alerta">⚠ Repor</span>}</td>
                  <td><b>{p.quantidade}</b></td>
                  <td><Minimo key={p.minimo} p={p} aoSalvar={(e) => { setAviso(e ?? ""); if (!e) recarregar(); }} /></td>
                  <td>{p.precoCentavos != null ? reais(p.precoCentavos) : "-"}</td>
                </tr>
              ))}</tbody>
            </table>
            {!lista.length && <p className="suave">Nenhum produto lido ainda.</p>}
          </div>
          <p className="suave">A quantidade vem do Next Fit. O mínimo é da Central: ajuste e salve; o alerta muda na hora para os dois.</p>
        </>
      )}
    </>
  );
}

import { reais } from "../api";
import { dataBr, useDados } from "../tempoReal";

type Conta = { id: string; clienteNome: string; descricao: string | null; vencimento: string; valorCentavos: number };
type Resposta = {
  resumo: { recebidas: number; recebidoCentavos: number; aVencer7Dias: number; aVencerCentavos: number; atrasadas: number; atrasadoCentavos: number };
  atrasadas: (Conta & { diasAtraso: number })[];
  aVencer: Conta[];
};
const valida = (x: unknown): x is Resposta => !!x && typeof x === "object" && "resumo" in x && Array.isArray((x as Resposta).atrasadas) && Array.isArray((x as Resposta).aVencer);

export function Mensalidades() {
  const { dados, erro } = useDados<Resposta>("/dados/mensalidades", ["mensalidades"], { validar: valida });
  const r = dados?.resumo;
  return (
    <>
      <h1>Mensalidades</h1>
      <p className="suave">Natação e hidroginástica, lidas do Next Fit (contas a receber a partir de 01/11/2026).</p>
      {erro && <div className="erro">{erro}{dados ? " Mostrando a última leitura." : ""}</div>}
      {!dados && !erro && <p className="suave">Aguardando leitura.</p>}
      {r && (
        <div className="numeros">
          <div className="numero ok-n"><span>Recebidas</span><b>{r.recebidas}</b><small>{reais(r.recebidoCentavos)}</small></div>
          <div className="numero"><span>Vencem em 7 dias</span><b>{r.aVencer7Dias}</b><small>{reais(r.aVencerCentavos)}</small></div>
          <div className="numero alerta-n"><span>Atrasadas</span><b>{r.atrasadas}</b><small>{reais(r.atrasadoCentavos)}</small></div>
        </div>
      )}
      {dados && (
        <>
          <section className="cartao">
            <h2>Atrasadas</h2>
            {dados.atrasadas.length ? (
              <div className="rolar"><table className="tabela">
                <thead><tr><th>Aluno</th><th>Venceu em</th><th>Atraso</th><th>Valor</th></tr></thead>
                <tbody>{[...dados.atrasadas].sort((a, b) => b.diasAtraso - a.diasAtraso).map((m) => (
                  <tr key={m.id}><td>{m.clienteNome}<div className="suave">{m.descricao}</div></td><td>{dataBr(m.vencimento)}</td>
                    <td><span className={`chip ${m.diasAtraso > 15 ? "alerta" : "aviso"}`}>{m.diasAtraso} {m.diasAtraso === 1 ? "dia" : "dias"}</span></td><td>{reais(m.valorCentavos)}</td></tr>
                ))}</tbody>
              </table></div>
            ) : <p className="suave">Nenhuma mensalidade atrasada. 🎉</p>}
          </section>
          <section className="cartao">
            <h2>Vencem nos próximos 7 dias</h2>
            {dados.aVencer.length ? (
              <div className="rolar"><table className="tabela">
                <thead><tr><th>Aluno</th><th>Vence em</th><th>Valor</th></tr></thead>
                <tbody>{dados.aVencer.map((m) => (
                  <tr key={m.id}><td>{m.clienteNome}<div className="suave">{m.descricao}</div></td><td>{dataBr(m.vencimento)}</td><td>{reais(m.valorCentavos)}</td></tr>
                ))}</tbody>
              </table></div>
            ) : <p className="suave">Nada vencendo nesta semana.</p>}
          </section>
          <p className="suave">Os lembretes gentis para aprovar (sem envio automático) chegam com o agente Financeiro, na fase 4.</p>
        </>
      )}
    </>
  );
}

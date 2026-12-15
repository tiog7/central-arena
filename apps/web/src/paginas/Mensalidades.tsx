import { reais } from "../api";
import { dataBr, useDados } from "../tempoReal";
import { Cabecalho, Esqueleto, Etiqueta, NumeroAnimado, Tabela, Vazio } from "../visual/componentes";
import { Icone } from "../visual/Icone";
import { useState } from "react";
import { GraficoSemanas, semanasValidas } from "../visual/GraficoSemanas";
import { FilaAprovacoes } from "./FilaAprovacoes";

type Conta = { id: string; clienteNome: string; descricao: string | null; vencimento: string; valorCentavos: number };
type Resposta = {
  /** Em aberto de aluno inativo ou vencidas há mais de 30 dias: não contam (regra de 14/12/2026). */
  foraDaRegra?: number;
  resumo: { recebidas: number; recebidoCentavos: number; aVencer7Dias: number; aVencerCentavos: number; atrasadas: number; atrasadoCentavos: number };
  atrasadas: (Conta & { diasAtraso: number })[];
  aVencer: Conta[];
};
const valida = (x: unknown): x is Resposta => !!x && typeof x === "object" && "resumo" in x && Array.isArray((x as Resposta).atrasadas) && Array.isArray((x as Resposta).aVencer);
const nomeEDescricao = (m: Conta) => <><strong>{m.clienteNome}</strong>{m.descricao && <span className="suave">{m.descricao}</span>}</>;

export function Mensalidades() {
  const { dados, erro, carregadoEm } = useDados<Resposta>("/dados/mensalidades", ["mensalidades"], { validar: valida });
  const r = dados?.resumo;
  const semanas = useDados("/dados/mensalidades/semanas", ["mensalidades"], { validar: semanasValidas });
  const [tabela, setTabela] = useState(false);
  return (
    <>
      <Cabecalho titulo="Mensalidades" sub="Natação e hidroginástica, lidas do Next Fit (a partir de 01/11/2026)." quando={carregadoEm} />
      {erro && <div className="erro">{erro}{dados ? " Mostrando a última leitura." : ""}</div>}
      {!dados && !erro && <Esqueleto numeros={3} linhas={5} />}
      {r && dados && (
        <>
          <div className="numeros">
            <div className="numero ok-n"><span><Icone nome="ok" tamanho={16} />Recebidas</span><b><NumeroAnimado valor={r.recebidas} /></b><small>{reais(r.recebidoCentavos)}</small></div>
            <div className="numero aviso-n"><span><Icone nome="aviso" tamanho={16} />Vencem em 7 dias</span><b><NumeroAnimado valor={r.aVencer7Dias} /></b><small>{reais(r.aVencerCentavos)}</small></div>
            <div className={`numero ${r.atrasadas ? "alerta-n" : "ok-n"}`}><span><Icone nome="alerta" tamanho={16} />Atrasadas</span><b><NumeroAnimado valor={r.atrasadas} /></b><small>{reais(r.atrasadoCentavos)}</small></div>
          </div>
          <p className="suave nota-regra">Só alunos ativos: em aberto de quem está inativo no Next Fit ou vencidas há mais de 30 dias não entram nas contas{dados.foraDaRegra ? ` (${dados.foraDaRegra} ${dados.foraDaRegra === 1 ? "ficou" : "ficaram"} de fora)` : ""}.</p>
          <section className="cartao">
            <h2>Lembretes prontos para aprovar</h2>
            <p className="suave">O agente Financeiro prepara um lembrete gentil para quem vence logo ou atrasou. Nada é enviado sozinho: aprove, copie e mande pelo WhatsApp da recepção.</p>
            <FilaAprovacoes tipo="lembrete_mensalidade" vazio="Nenhum lembrete esperando. O Financeiro revisa as mensalidades toda manhã e a cada leitura do Next Fit." />
          </section>
          <section className="cartao">
            <div className="linha" style={{ justifyContent: "space-between" }}>
              <h2 style={{ margin: 0 }}>Recebido por semana</h2>
              <button className="sec pequeno" onClick={() => setTabela((t) => !t)}>{tabela ? "Ver gráfico" : "Ver tabela"}</button>
            </div>
            {semanas.erro && <div className="erro">{semanas.erro}</div>}
            {!semanas.dados && !semanas.erro && <Esqueleto linhas={4} />}
            {semanas.dados && (semanas.dados.some((s) => s.recebidoCentavos > 0)
              ? <GraficoSemanas dados={semanas.dados} tabela={tabela} />
              : <Vazio desenho="ondas" titulo="Nenhum recebimento nas últimas semanas" texto="O gráfico aparece quando o Next Fit registrar pagamentos com data." />)}
          </section>
          <section className="cartao">
            <h2>Atrasadas</h2>
            <Tabela
              linhas={dados.atrasadas} chave={(m) => m.id} busca={(m) => m.clienteNome} ordemInicial={{ coluna: 2, desc: true }}
              vazio={<Vazio titulo="Nada atrasado" texto="Todo mundo em dia por aqui." />}
              colunas={[
                { titulo: "Aluno", valor: (m) => m.clienteNome, render: nomeEDescricao },
                { titulo: "Venceu em", valor: (m) => m.vencimento, render: (m) => dataBr(m.vencimento) },
                { titulo: "Atraso", valor: (m) => m.diasAtraso, render: (m) => <Etiqueta tom={m.diasAtraso > 15 ? "alerta" : "aviso"}>{m.diasAtraso} {m.diasAtraso === 1 ? "dia" : "dias"}</Etiqueta> },
                { titulo: "Valor", valor: (m) => m.valorCentavos, alinhar: "direita", render: (m) => reais(m.valorCentavos) },
              ]}
            />
          </section>
          <section className="cartao">
            <h2>Vencem nos próximos 7 dias</h2>
            <Tabela
              linhas={dados.aVencer} chave={(m) => m.id} busca={(m) => m.clienteNome}
              vazio={<Vazio desenho="ondas" titulo="Nada vencendo nesta semana" />}
              colunas={[
                { titulo: "Aluno", valor: (m) => m.clienteNome, render: nomeEDescricao },
                { titulo: "Vence em", valor: (m) => m.vencimento, render: (m) => dataBr(m.vencimento) },
                { titulo: "Valor", valor: (m) => m.valorCentavos, alinhar: "direita", render: (m) => reais(m.valorCentavos) },
              ]}
            />
          </section>
        </>
      )}
    </>
  );
}

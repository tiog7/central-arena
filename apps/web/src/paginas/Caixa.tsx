import { useState } from "react";
import { api, ErroApi, reais, Usuario } from "../api";
import { dataBr, hora, useDados } from "../tempoReal";
import { Cabecalho, Esqueleto, Etiqueta, Tabela, Vazio } from "../visual/componentes";
import { Icone } from "../visual/Icone";

/**
 * Caixa da recepção: lido do Next Fit (só leitura) e conferido aqui.
 * Valores em reais só chegam para o dono (a API já filtra). A recepção vê quem pagou, a forma e se a contagem bateu.
 */

type Forma = "dinheiro" | "pix" | "debito" | "credito" | "cheque" | "outro";
type Lancamento = { id: string; dataHora: string; tipo: string; forma: Forma; quem: string; descricao: string | null; valorCentavos?: number };
type Conferencia = {
  id: string; contadoEm: string; contadoPorNome: string; situacao: "pendente" | "aprovada" | "comentada"; comentario: string | null; revisadoEm: string | null;
  bateu: boolean | null; contadoCentavos?: number; esperadoCentavos?: number | null; diferencaCentavos?: number | null;
};
type Sessao = { id: string; abertura: string; fechamento: string | null; aberto: boolean; abertoPor: string | null; fechadoPor: string | null; entradasCentavos: number; saidasCentavos: number; trocoCentavos: number | null };
type Resposta = {
  lidoEm: string | null;
  caixa: null | {
    id: string; aberto: boolean; abertura: string; fechamento: string | null; abertoPor: string | null; fechadoPor: string | null; recebimentos: Record<Forma, number>;
    porForma?: Record<Forma, number> | null; entradasCentavos?: number; saidasCentavos?: number; saldoInicialDinheiro?: number | null; saldoDinheiroCentavos?: number | null; trocoCentavos?: number | null;
  };
  lancamentos: Lancamento[]; historico: Sessao[];
  vendas?: null | { quantidade: number; totalCentavos: number; descontoCentavos: number;
    comDesconto: { id: string; data: string; descricao: string; clienteNome: string | null; consultor: string | null; descontoCentavos: number; totalCentavos: number; incomum: boolean }[] };
  pontos: { nivel: "info" | "aviso" | "alerta"; titulo: string; texto: string }[];
  conferencias: Conferencia[];
};
const ehResposta = (x: unknown): x is Resposta => !!x && typeof x === "object" && Array.isArray((x as Resposta).lancamentos) && Array.isArray((x as Resposta).conferencias);

const NOME_FORMA: Record<Forma, string> = { dinheiro: "Dinheiro", pix: "PIX ou depósito", debito: "Débito", credito: "Crédito", cheque: "Cheque", outro: "Outra" };
const ORDEM_FORMAS: Forma[] = ["dinheiro", "pix", "debito", "credito", "cheque", "outro"];
const CEDULAS: { valor: number; nome: string }[] = [
  { valor: 20000, nome: "R$ 200" }, { valor: 10000, nome: "R$ 100" }, { valor: 5000, nome: "R$ 50" }, { valor: 2000, nome: "R$ 20" }, { valor: 1000, nome: "R$ 10" },
  { valor: 500, nome: "R$ 5" }, { valor: 200, nome: "R$ 2" }, { valor: 100, nome: "R$ 1" }, { valor: 50, nome: "50 centavos" }, { valor: 25, nome: "25 centavos" },
  { valor: 10, nome: "10 centavos" }, { valor: 5, nome: "5 centavos" },
];
const quando = (s: string) => `${dataBr(s)} ${hora(s)}`;

function Contagem({ aoTerminar }: { aoTerminar: () => void }) {
  const [qtd, setQtd] = useState<Record<number, string>>({});
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<{ tipo: "ok" | "erro" | "aviso"; texto: string } | null>(null);
  const total = CEDULAS.reduce((s, c) => s + c.valor * (Number(qtd[c.valor]) || 0), 0);
  const enviar = async () => {
    const cedulas = Object.fromEntries(CEDULAS.filter((c) => Number(qtd[c.valor]) > 0).map((c) => [String(c.valor), Math.floor(Number(qtd[c.valor]))]));
    if (!Object.keys(cedulas).length) return setResultado({ tipo: "erro", texto: "Informe quantas cédulas e moedas há na gaveta." });
    setEnviando(true);
    try {
      const r = await api<{ bateu: boolean | null; contadoCentavos: number }>("/caixa/conferencia", { metodo: "POST", corpo: { cedulas } });
      setResultado(r.bateu === null
        ? { tipo: "aviso", texto: `Contagem de ${reais(r.contadoCentavos)} registrada. Ainda não há leitura do caixa no Next Fit para comparar; o Fabiano confere depois.` }
        : r.bateu ? { tipo: "ok", texto: `Bateu com o Next Fit: ${reais(r.contadoCentavos)} na gaveta. O Fabiano foi avisado.` }
          : { tipo: "erro", texto: `Não bateu com o Next Fit. Conte de novo; se continuar diferente, o Fabiano já foi avisado e vai olhar.` });
      setQtd({});
      aoTerminar();
    } catch (e) { setResultado({ tipo: "erro", texto: (e as ErroApi).message }); }
    finally { setEnviando(false); }
  };
  return (
    <section className="cartao" aria-labelledby="contar-titulo">
      <h2 id="contar-titulo" style={{ margin: 0 }}>Conferir o caixa</h2>
      <p className="frase-grafico">Ao fechar o turno, conte o dinheiro da gaveta e informe quantas cédulas e moedas há de cada valor. A Central soma e compara com o Next Fit. Nada é lançado no Next Fit.</p>
      <form className="contar-caixa" onSubmit={(e) => { e.preventDefault(); void enviar(); }}>
        <div className="contagem-grade">
          {CEDULAS.map((c) => (
            <label key={c.valor} className="contagem-item">
              <span>{c.nome}</span>
              <input type="number" min={0} max={10000} inputMode="numeric" value={qtd[c.valor] ?? ""} placeholder="0"
                onChange={(e) => setQtd({ ...qtd, [c.valor]: e.target.value })} aria-label={`Quantidade de ${c.nome}`} />
            </label>
          ))}
        </div>
        <div className="linha" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 12, marginTop: 12 }}>
          <p style={{ margin: 0 }} aria-live="polite">Total contado: <b>{reais(total)}</b></p>
          <button disabled={enviando || total <= 0}>{enviando ? "Enviando…" : "Registrar contagem"}</button>
        </div>
      </form>
      {resultado && <div className={resultado.tipo === "ok" ? "ok" : resultado.tipo === "erro" ? "erro" : "aviso-caixa"} role="status" style={{ marginTop: 12 }}>{resultado.texto}</div>}
    </section>
  );
}

function Revisar({ c, aoTerminar }: { c: Conferencia; aoTerminar: () => void }) {
  const [comentario, setComentario] = useState("");
  const [erro, setErro] = useState("");
  const enviar = async (acao: "aprovar" | "comentar") => {
    try { await api(`/caixa/conferencia/${c.id}`, { metodo: "PATCH", corpo: { acao, ...(comentario.trim() ? { comentario: comentario.trim() } : {}) } }); setErro(""); aoTerminar(); }
    catch (e) { setErro((e as ErroApi).message); }
  };
  return (
    <div className="revisar-conferencia">
      <label className="sr-only" htmlFor={`com-${c.id}`}>Comentário sobre a conferência de {c.contadoPorNome}</label>
      <input id={`com-${c.id}`} placeholder="Comentário (opcional para aprovar)" value={comentario} maxLength={500} onChange={(e) => setComentario(e.target.value)} />
      <div className="linha" style={{ gap: 8 }}>
        <button type="button" onClick={() => void enviar("aprovar")}>Aprovar</button>
        <button type="button" className="sec" disabled={!comentario.trim()} onClick={() => void enviar("comentar")}>Comentar</button>
      </div>
      {erro && <div className="erro">{erro}</div>}
    </div>
  );
}

export function Caixa({ usuario }: { usuario: Usuario }) {
  const dono = usuario.papel === "dono";
  const { dados, erro, recarregar, carregadoEm } = useDados<Resposta>("/caixa", ["caixa"], { validar: ehResposta, recarregarMs: 60_000 });
  const sub = dono
    ? "Lido do Next Fit (só leitura): quanto tem no caixa, quem pagou e como. A recepção confere a gaveta aqui ao fechar o turno."
    : "Lido do Next Fit: quem pagou e como. Ao fechar o turno, conte a gaveta e registre a contagem aqui.";
  if (!dados) return (<><Cabecalho titulo="Caixa" sub={sub} />{erro ? <div className="erro">{erro}</div> : <Esqueleto numeros={3} linhas={6} />}</>);
  const cx = dados.caixa;
  const totalRecebimentos = cx ? ORDEM_FORMAS.reduce((s, f) => s + (cx.recebimentos[f] ?? 0), 0) : 0;
  const pendentes = dados.conferencias.filter((c) => c.situacao === "pendente");

  return (
    <>
      <Cabecalho titulo="Caixa" sub={sub} quando={carregadoEm} />

      {!cx ? (
        <div className="cartao"><Vazio desenho="caixa" titulo="Nenhum caixa lido ainda" texto="Assim que o robô ler o caixa da recepção no Next Fit, ele aparece aqui." /></div>
      ) : (
        <div className="numeros">
          <div className={`numero ${cx.aberto ? "ok-n" : ""}`}><span><Icone nome="caixa" tamanho={16} />{cx.aberto ? "Caixa aberto" : "Último caixa"}</span>
            <b>{cx.aberto ? hora(cx.abertura) : cx.fechamento ? hora(cx.fechamento) : "–"}</b>
            <small>{cx.aberto ? `Aberto ${dataBr(cx.abertura)}${cx.abertoPor ? ` por ${cx.abertoPor}` : ""}` : `Fechado ${cx.fechamento ? dataBr(cx.fechamento) : ""}${cx.fechadoPor ? ` por ${cx.fechadoPor}` : ""}`}</small></div>
          {dono && cx.aberto && cx.saldoDinheiroCentavos != null && (
            <div className="numero reais"><span><Icone nome="mensalidades" tamanho={16} />Dinheiro na gaveta</span><b>{reais(cx.saldoDinheiroCentavos)}</b>
              <small>Abriu com {reais(cx.saldoInicialDinheiro ?? 0)} de troco{cx.saidasCentavos ? `; retiradas de ${reais(cx.saidasCentavos)}` : ""}</small></div>
          )}
          {dono && !cx.aberto && cx.trocoCentavos != null && (
            <div className="numero reais"><span><Icone nome="mensalidades" tamanho={16} />Troco deixado</span><b>{reais(cx.trocoCentavos)}</b><small>Dinheiro que ficou na gaveta ao fechar</small></div>
          )}
          <div className="numero"><span><Icone nome="ok" tamanho={16} />Recebimentos</span><b>{totalRecebimentos}</b>
            <small>{dono && cx.entradasCentavos != null ? `${reais(cx.entradasCentavos)} neste caixa` : "Lançados neste caixa"}</small></div>
          <div className={`numero ${pendentes.length ? "aviso-n" : "ok-n"}`}><span><Icone nome="lei" tamanho={16} />Conferências</span><b>{pendentes.length}</b>
            <small>{pendentes.length ? (dono ? "Esperando sua revisão" : "Esperando o Fabiano") : "Nenhuma pendente"}</small></div>
        </div>
      )}

      {cx && (
        <section className="cartao" aria-labelledby="formas-titulo">
          <h2 id="formas-titulo" style={{ margin: 0 }}>Por forma de pagamento</h2>
          <p className="frase-grafico">{totalRecebimentos ? `${totalRecebimentos} ${totalRecebimentos === 1 ? "recebimento" : "recebimentos"} neste caixa.` : "Nenhum recebimento neste caixa ainda."}</p>
          <dl className="indicadores-grade">
            {ORDEM_FORMAS.filter((f) => (cx.recebimentos[f] ?? 0) > 0 || (dono && (cx.porForma?.[f] ?? 0) > 0) || f === "dinheiro" || f === "pix").map((f) => (
              <div key={f} className="indicador">
                <dt>{NOME_FORMA[f]}</dt>
                <dd><b>{dono && cx.porForma ? reais(cx.porForma[f] ?? 0) : cx.recebimentos[f] ?? 0}</b>
                  <small>{dono && cx.porForma ? `${cx.recebimentos[f] ?? 0} ${(cx.recebimentos[f] ?? 0) === 1 ? "recebimento" : "recebimentos"}` : (cx.recebimentos[f] ?? 0) === 1 ? "recebimento" : "recebimentos"}</small></dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {dados.pontos.length > 0 && (
        <section className="cartao" aria-labelledby="pontos-titulo">
          <h2 id="pontos-titulo" style={{ margin: 0 }}>Pontos de atenção</h2>
          <ul className="lista-pontos">
            {dados.pontos.map((p, i) => (
              <li key={i}><Etiqueta tom={p.nivel === "alerta" ? "alerta" : p.nivel === "aviso" ? "aviso" : "info"}>{p.nivel === "alerta" ? "Conferir" : p.nivel === "aviso" ? "Atenção" : "Para saber"}</Etiqueta>
                <div><strong>{p.titulo}</strong><div className="suave">{p.texto}</div></div></li>
            ))}
          </ul>
        </section>
      )}

      <Contagem aoTerminar={recarregar} />

      <section className="cartao" aria-labelledby="conf-titulo">
        <h2 id="conf-titulo" style={{ margin: 0 }}>Conferências</h2>
        {dados.conferencias.length === 0 ? <p className="suave">Nenhuma contagem registrada ainda.</p> : (
          <ul className="lista-conferencias">
            {dados.conferencias.map((c) => (
              <li key={c.id}>
                <div className="linha" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                  <span><strong>{c.contadoPorNome}</strong> <span className="suave">{quando(c.contadoEm)}</span></span>
                  {c.bateu === null ? <Etiqueta tom="info">Sem Next Fit para comparar</Etiqueta> : c.bateu ? <Etiqueta tom="ok">Bateu</Etiqueta> : <Etiqueta tom="alerta">Não bateu</Etiqueta>}
                </div>
                <p className="suave" style={{ margin: "4px 0 0" }}>
                  {c.contadoCentavos !== undefined && <>Contado: {reais(c.contadoCentavos)}</>}
                  {dono && c.esperadoCentavos != null && <> · Next Fit: {reais(c.esperadoCentavos)}</>}
                  {dono && c.diferencaCentavos != null && c.diferencaCentavos !== 0 && <> · Diferença: {reais(c.diferencaCentavos)}</>}
                  {c.situacao === "aprovada" && <> · Aprovada pelo Fabiano</>}
                  {c.situacao === "comentada" && <> · Fabiano comentou</>}
                  {c.comentario && <>: “{c.comentario}”</>}
                </p>
                {dono && c.situacao === "pendente" && <Revisar c={c} aoTerminar={recarregar} />}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="cartao" aria-labelledby="lanc-titulo">
        <h2 id="lanc-titulo" style={{ margin: 0 }}>Lançamentos {cx?.aberto ? "do caixa aberto" : "do último caixa"}</h2>
        <Tabela
          linhas={dados.lancamentos} chave={(l) => l.id} busca={(l) => `${l.quem} ${l.descricao ?? ""}`}
          vazio={<Vazio desenho="caixa" titulo="Nenhum lançamento neste caixa" />}
          colunas={[
            { titulo: "Hora", valor: (l) => l.dataHora, render: (l) => hora(l.dataHora) },
            { titulo: "Quem", valor: (l) => l.quem, render: (l) => <><strong>{l.quem}</strong>{l.descricao && <div className="suave">{l.descricao}</div>}</> },
            { titulo: "Forma", valor: (l) => NOME_FORMA[l.forma] ?? l.forma, render: (l) => l.tipo === "saida" ? <Etiqueta tom="aviso">Retirada</Etiqueta> : NOME_FORMA[l.forma] ?? l.forma },
            ...(dono ? [{ titulo: "Valor", valor: (l: Lancamento) => l.valorCentavos ?? 0, alinhar: "direita" as const, render: (l: Lancamento) => <b>{l.tipo === "saida" ? "−" : ""}{reais(l.valorCentavos ?? 0)}</b> }] : []),
          ]}
        />
      </section>

      {dono && dados.vendas && (
        <section className="cartao" aria-labelledby="vendas-titulo">
          <h2 id="vendas-titulo" style={{ margin: 0 }}>Vendas do mês</h2>
          <p className="frase-grafico">{dados.vendas.quantidade ? `${dados.vendas.quantidade} ${dados.vendas.quantidade === 1 ? "venda" : "vendas"} somando ${reais(dados.vendas.totalCentavos)}, com ${reais(dados.vendas.descontoCentavos)} em descontos. Descontos de 25% ou mais aparecem marcados.` : "Nenhuma venda lida neste mês."}</p>
          {dados.vendas.comDesconto.length > 0 && (
            <Tabela
              linhas={dados.vendas.comDesconto} chave={(v) => v.id} busca={(v) => `${v.clienteNome ?? ""} ${v.descricao}`}
              ordemInicial={{ coluna: 3, desc: true }}
              colunas={[
                { titulo: "Data", valor: (v) => v.data, render: (v) => dataBr(v.data) },
                { titulo: "Venda", valor: (v) => v.descricao, render: (v) => <><strong>{v.clienteNome ?? "Sem aluno"}</strong><div className="suave">{v.descricao}{v.consultor ? ` · por ${v.consultor}` : ""}</div></> },
                { titulo: "Pago", valor: (v) => v.totalCentavos, alinhar: "direita", render: (v) => reais(v.totalCentavos) },
                { titulo: "Desconto", valor: (v) => v.descontoCentavos, alinhar: "direita", render: (v) => <>{v.incomum && <Etiqueta tom="aviso">Fora do comum</Etiqueta>} <b>{reais(v.descontoCentavos)}</b></> },
              ]}
            />
          )}
        </section>
      )}

      {dono && dados.historico.length > 0 && (
        <section className="cartao" aria-labelledby="hist-titulo">
          <h2 id="hist-titulo" style={{ margin: 0 }}>Caixas anteriores</h2>
          <Tabela
            linhas={dados.historico} chave={(s) => s.id}
            colunas={[
              { titulo: "Abertura", valor: (s) => s.abertura, render: (s) => <>{quando(s.abertura)}{s.abertoPor && <div className="suave">{s.abertoPor}</div>}</> },
              { titulo: "Fechamento", valor: (s) => s.fechamento ?? "", render: (s) => s.aberto ? <Etiqueta tom="ok">Aberto</Etiqueta> : s.fechamento ? <>{quando(s.fechamento)}{s.fechadoPor && <div className="suave">{s.fechadoPor}</div>}</> : "–" },
              { titulo: "Entradas", valor: (s) => s.entradasCentavos, alinhar: "direita", render: (s) => reais(s.entradasCentavos) },
              { titulo: "Retiradas", valor: (s) => s.saidasCentavos, alinhar: "direita", render: (s) => (s.saidasCentavos ? reais(s.saidasCentavos) : "–") },
              { titulo: "Troco deixado", valor: (s) => s.trocoCentavos ?? -1, alinhar: "direita", render: (s) => (s.trocoCentavos != null ? reais(s.trocoCentavos) : "–") },
            ]}
          />
        </section>
      )}
    </>
  );
}

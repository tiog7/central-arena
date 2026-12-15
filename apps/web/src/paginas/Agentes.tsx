import { useEffect, useState } from "react";
import { api, ErroApi, Usuario } from "../api";
import { dataBr, hora, horaNumero, useDados } from "../tempoReal";
import { Cabecalho, Esqueleto, Etiqueta, Tom, Vazio } from "../visual/componentes";
import { FilaAprovacoes } from "./FilaAprovacoes";
import { useJogo } from "../jogo/jogo";
import { Retrato, VISUAL, ehAgente } from "../jogo/personagens";
import { ehAtividade, ehListaAgentes, estadoVivo, fala, ROTULO_ESTADO, situacao, TRABALHANDO, type Agente, type Atividade, type AtividadeNextFit } from "../jogo/estadoAgente";

type Aviso = { id: string; agenteId: string; nivel: "info" | "aviso" | "alerta"; titulo: string; texto: string; criadoEm: string };

const TOM_AVISO: Record<Aviso["nivel"], Tom> = { info: "info", aviso: "aviso", alerta: "alerta" };
const quando = (d: string) => `${dataBr(d) === dataBr(new Date()) ? "hoje" : dataBr(d)} às ${hora(d)}`;

function Avisos({ aoCarregar }: { aoCarregar?: () => void }) {
  const { dados, erro: erroCarga, recarregar } = useDados("/avisos", ["agentes"], { validar: (x): x is Aviso[] => Array.isArray(x) });
  const carregou = !!(dados || erroCarga);
  useEffect(() => { if (carregou) aoCarregar?.(); }, [carregou]); // eslint-disable-line react-hooks/exhaustive-deps
  const [erro, setErro] = useState("");
  const resolver = async (a: Aviso) => {
    try { await api(`/avisos/${a.id}`, { metodo: "PATCH", corpo: { resolvido: true } }); setErro(""); recarregar(); }
    catch (e) { setErro((e as ErroApi).message); }
  };
  if (!dados) return <Esqueleto linhas={2} />;
  if (!dados.length) return <Vazio desenho="boia" titulo="Nenhum aviso aberto" texto="Estoque, leituras do Next Fit e cobranças longas aparecem aqui quando precisam de alguém." />;
  return (
    <>
      {erro && <div className="erro">{erro}</div>}
      <ul className="lista-avisos">
        {dados.map((a) => (
          <li key={a.id}>
            <div>
              <Etiqueta tom={TOM_AVISO[a.nivel]}>{a.titulo}</Etiqueta>
              <p>{a.texto}</p>
              <span className="suave">{a.agenteId === "financeiro" ? "Financeiro" : a.agenteId === "operacoes" ? "Operações" : "Gerente"} · {quando(a.criadoEm)}</span>
            </div>
            <button className="sec pequeno" onClick={() => resolver(a)}>Resolvido</button>
          </li>
        ))}
      </ul>
    </>
  );
}

const NOME_FONTE: Record<string, string> = { aulas: "Agenda", acessos: "Acessos", mensalidades: "Mensalidades", estoque: "Estoque", clientes: "Alunos", turmas: "Turmas", indicadores: "Indicadores", caixa: "Caixa", caixas: "Caixas", operacional: "Operacional", vendas: "Vendas" };

/** Última leitura de cada fonte do Next Fit (só horários e contagens). */
function LeiturasNextFit({ nf }: { nf: AtividadeNextFit }) {
  return (
    <div style={{ margin: "6px 0" }}>
      <table className="tabela-compacta">
        <caption className="sr-only">Últimas leituras do Next Fit</caption>
        <thead><tr><th scope="col">Fonte</th><th scope="col">Última leitura</th><th scope="col">Registros</th></tr></thead>
        <tbody>
          {nf.fontes.map((f) => (
            <tr key={f.fonte}>
              <th scope="row">{NOME_FONTE[f.fonte] ?? f.fonte}</th>
              <td>{f.ok ? quando(f.ultimaEm) : <Etiqueta tom="alerta">com erro</Etiqueta>}</td>
              <td>{f.ok ? f.itens : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="suave" style={{ margin: "4px 0" }}>{nf.certasHoje} {nf.certasHoje === 1 ? "leitura certa" : "leituras certas"} hoje.</p>
    </div>
  );
}

export function Agentes({ usuario }: { usuario: Usuario }) {
  const agentes = useDados<Agente[]>("/agentes", ["agentes"], { validar: ehListaAgentes });
  const atividade = useDados<Atividade>("/agentes/atividade", ["agentes"], { recarregarMs: 60_000, validar: ehAtividade });
  const { prefs } = useJogo();
  const agora = new Date();
  const [erro, setErro] = useState("");
  const dono = usuario.papel === "dono";
  // cada parte aparece depois da de cima estar pronta: assim nada pula de lugar enquanto a página carrega
  const [filaPronta, setFilaPronta] = useState(false);
  const [avisosProntos, setAvisosProntos] = useState(false);

  const alternar = async (a: Agente, campo: "exigeAprovacao" | "ativo") => {
    try { await api(`/agentes/${a.id}`, { metodo: "PATCH", corpo: { [campo]: !a[campo] } }); setErro(""); agentes.recarregar(); }
    catch (e) { setErro((e as ErroApi).message); }
  };
  const lista = [...(agentes.dados ?? [])].sort((a, b) => Number(TRABALHANDO.has(b.id)) - Number(TRABALHANDO.has(a.id)));

  return (
    <>
      <Cabecalho titulo="Agentes" sub="O que cada agente fez, o que espera aprovação e o que precisa de alguém." quando={atividade.carregadoEm} />
      {(erro || agentes.erro) && <div className="erro">{erro || agentes.erro}</div>}

      <section className="cartao">
        <h2>Fila de aprovação</h2>
        <FilaAprovacoes aoCarregar={() => setFilaPronta(true)} />
      </section>

      <section className="cartao" hidden={!filaPronta}>
        <h2>Avisos dos agentes</h2>
        <Avisos aoCarregar={() => setAvisosProntos(true)} />
      </section>

      <div hidden={!(filaPronta && avisosProntos)}>

      <h2 className="titulo-secao">Equipe de agentes</h2>
      {!agentes.dados && !agentes.erro && <Esqueleto linhas={4} />}
      <div className="grade">
        {lista.map((a) => {
          const at = atividade.dados?.[a.id];
          const vivo = estadoVivo(a, at, agora, horaNumero(agora));
          const s = prefs.modoJogo ? ROTULO_ESTADO[vivo] : situacao(a, at);
          return (
            <div className={`cartao agente ${TRABALHANDO.has(a.id) ? "" : "futuro"} estado-${vivo}`} key={a.id}>
              {prefs.modoJogo ? (
                <div className="ficha-agente">
                  <Retrato agente={a.id} tamanho={72} dormindo={vivo === "dormindo" || vivo === "pausado"} />
                  <div className="ficha-agente-texto">
                    <div className="linha" style={{ justifyContent: "space-between" }}>
                      <h2 style={{ margin: 0 }}>{a.nome}</h2>
                      <Etiqueta tom={s.tom}>{s.texto}</Etiqueta>
                    </div>
                    {ehAgente(a.id) && <span className="suave">Sala: {VISUAL[a.id].sala}</span>}
                    <p className="fala"><span className="sr-only">{a.nome} diz: </span>{fala(a.id, vivo, at)}</p>
                  </div>
                </div>
              ) : (
                <div className="linha" style={{ justifyContent: "space-between" }}>
                  <h2 style={{ margin: 0 }}>{a.nome}</h2>
                  <Etiqueta tom={s.tom}>{s.texto}</Etiqueta>
                </div>
              )}
              <div className="linha" style={{ margin: "8px 0" }}>
                {a.soLeitura ? <span className="chip">Só lê o Next Fit</span> : <span className={a.exigeAprovacao ? "chip" : "chip off"}>{a.exigeAprovacao ? "Pede aprovação" : "Age sozinho"}</span>}
                {!!at?.pendentes && <span className="chip aviso">{at.pendentes} para aprovar</span>}
                {!!at?.avisos && <span className="chip alerta">{at.avisos} {at.avisos === 1 ? "aviso" : "avisos"}</span>}
              </div>
              {at?.ultimaAcao ? (
                <p className="ultima-acao"><strong>Última ação:</strong> {at.ultimaAcao.acao} <span className="suave">({quando(at.ultimaAcao.criadoEm)})</span></p>
              ) : TRABALHANDO.has(a.id) ? <p className="suave">Nenhuma ação registrada ainda.</p> : null}
              {at?.execucoes.filter((e) => !e.ok).map((e) => <p key={e.chave} className="erro pequeno-texto">{e.erro}</p>)}
              {at?.nextfit && <LeiturasNextFit nf={at.nextfit} />}
              <p style={{ margin: "4px 0" }}><strong>Entra:</strong> {a.quandoEntra}</p>
              <p style={{ margin: "4px 0" }}>{a.faz}</p>
              <p className="suave" style={{ margin: "4px 0" }}>{a.naoFaz}</p>
              {dono && !a.soLeitura && (
                <div className="linha" style={{ marginTop: 10 }}>
                  <button className="sec" onClick={() => alternar(a, "exigeAprovacao")}>{a.exigeAprovacao ? "Liberar para agir sozinho" : "Exigir aprovação"}</button>
                  <button className="sec" onClick={() => alternar(a, "ativo")}>{a.ativo ? "Pausar" : "Ativar"}</button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      </div>
    </>
  );
}

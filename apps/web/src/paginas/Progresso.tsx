import { useState } from "react";
import { dataBr, hora, useDados } from "../tempoReal";
import { useJogo } from "../jogo/jogo";
import { BarrasSaude, DESBLOQUEIOS, Medalha } from "../jogo/progresso";
import { Retrato } from "../jogo/personagens";
import { Cabecalho, Esqueleto, Tabela } from "../visual/componentes";

type Ganha = { id: string; chave: string; titulo: string; como: string; icone: string; conquistadaEm: string };
type AGanhar = { chave: string; titulo: string; criterio: string; icone: string; porMes: boolean };
type Conquistas = { ganhas: Ganha[]; aGanhar: AGanhar[] };
type Carta = { id: string; titulo: string; valor: string; texto: string };
type Temporada = { mes: string; parcial: boolean; cartas: Carta[]; meses: string[] };

const ehConquistas = (x: unknown): x is Conquistas => !!x && Array.isArray((x as Conquistas).ganhas) && Array.isArray((x as Conquistas).aGanhar);
const ehTemporada = (x: unknown): x is Temporada => !!x && Array.isArray((x as Temporada).cartas);
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const nomeMes = (m: string) => `${MESES[Number(m.slice(5, 7)) - 1]} de ${m.slice(0, 4)}`;

function Nivel() {
  const { estado, prefs } = useJogo();
  if (!estado) return <Esqueleto linhas={2} />;
  const pct = Math.round((estado.noNivel / estado.paraProximo) * 100);
  return (
    <section className="cartao nivel-cartao" aria-labelledby="t-nivel">
      <div className="nivel-topo">
        <div>
          <h2 id="t-nivel">{prefs.modoJogo ? `Arena nível ${estado.nivel}` : `Nível ${estado.nivel}`}</h2>
          <p className="suave">{estado.pontos} pontos do time. Faltam {estado.paraProximo - estado.noNivel} para o nível {estado.nivel + 1}.</p>
        </div>
        {estado.sequencia > 0 && <span className="chip">{estado.sequencia} {estado.sequencia === 1 ? "dia" : "dias"} de fila zerada</span>}
      </div>
      <div className="saude-barra grande" role="meter" aria-label="Progresso até o próximo nível" aria-valuemin={0} aria-valuemax={estado.paraProximo} aria-valuenow={estado.noNivel}
        aria-valuetext={`${estado.noNivel} de ${estado.paraProximo} pontos`}><i style={{ width: `${pct}%` }} /></div>
      <h3>O que cada nível libera no mapa</h3>
      <p className="suave">Só enfeites. Nenhum nível bloqueia função do app.</p>
      <ul className="desbloqueios">
        {DESBLOQUEIOS.map((d) => (
          <li key={d.nivel} className={estado.nivel >= d.nivel ? "liberado" : ""}>
            <span className="selo-sala">Nível {d.nivel}</span> {d.texto} <span className="suave">{estado.nivel >= d.nivel ? "· liberado" : "· ainda não"}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ListaConquistas({ modoJogo }: { modoJogo: boolean }) {
  const { dados } = useDados<Conquistas>("/jogo/conquistas", ["jogo"], { validar: ehConquistas });
  if (!dados) return <Esqueleto linhas={3} />;
  if (!modoJogo) {
    type Linha = { chave: string; titulo: string; situacao: string; como: string; quando: string };
    const linhas: Linha[] = [
      ...dados.ganhas.map((g) => ({ chave: g.chave, titulo: g.titulo, situacao: "Ganha", como: g.como, quando: `${dataBr(g.conquistadaEm)} ${hora(g.conquistadaEm)}` })),
      ...dados.aGanhar.map((a) => ({ chave: a.chave, titulo: a.titulo, situacao: "A ganhar", como: a.criterio, quando: "–" })),
    ];
    return <Tabela linhas={linhas} chave={(l) => l.chave} colunas={[
      { titulo: "Conquista", valor: (l) => l.titulo, render: (l) => l.titulo },
      { titulo: "Situação", valor: (l) => l.situacao, render: (l) => l.situacao },
      { titulo: "Como", render: (l) => l.como },
      { titulo: "Quando", render: (l) => l.quando },
    ]} />;
  }
  return (
    <ul className="conquistas">
      {dados.ganhas.map((g) => (
        <li key={g.id} className="ganha">
          <Medalha icone={g.icone} ganha />
          <div><b>{g.titulo}</b><span>{g.como}</span><span className="suave">Ganha em {dataBr(g.conquistadaEm)} às {hora(g.conquistadaEm)}</span></div>
        </li>
      ))}
      {dados.aGanhar.map((a) => (
        <li key={a.chave}>
          <Medalha icone={a.icone} ganha={false} />
          <div><b>{a.titulo}</b><span>{a.criterio}</span><span className="suave">Ainda não</span></div>
        </li>
      ))}
    </ul>
  );
}

function Temporadas({ modoJogo }: { modoJogo: boolean }) {
  const [mes, setMes] = useState<string | null>(null);
  const { dados } = useDados<Temporada>(`/jogo/temporada${mes ? `?mes=${mes}` : ""}`, ["jogo"], { validar: ehTemporada });
  if (!dados) return <Esqueleto linhas={3} />;
  return (
    <>
      <div className="linha temporada-topo">
        {modoJogo && <Retrato agente="gerente" tamanho={48} />}
        <p className="fala">{dados.parcial ? `Parcial de ${nomeMes(dados.mes)}. O fechamento sai no primeiro dia do mês que vem e fica no Diário.` : `Fechamento de ${nomeMes(dados.mes)}, apresentado pelo Gerente.`}</p>
        {dados.meses.length > 1 && (
          <label className="campo-mes">Mês
            <select value={dados.mes} onChange={(e) => setMes(e.target.value)}>
              {dados.meses.map((m) => <option key={m} value={m}>{nomeMes(m)}</option>)}
            </select>
          </label>
        )}
      </div>
      {modoJogo ? (
        <ul className="cartas">
          {dados.cartas.map((c, i) => (
            <li key={c.id} style={{ "--i": i } as React.CSSProperties}><span>{c.titulo}</span><b>{c.valor}</b><p>{c.texto}</p></li>
          ))}
        </ul>
      ) : (
        <Tabela linhas={dados.cartas} chave={(c) => c.id} colunas={[
          { titulo: "Indicador", render: (c) => c.titulo },
          { titulo: "Valor", render: (c) => c.valor, alinhar: "direita" },
          { titulo: "Detalhe", render: (c) => c.texto },
        ]} />
      )}
    </>
  );
}

export function Progresso() {
  const { prefs } = useJogo();
  return (
    <>
      <Cabecalho titulo={prefs.modoJogo ? "Progresso da Arena" : "Indicadores"} sub={prefs.modoJogo ? "Pontos, conquistas e a temporada do mês. Tudo do time, sem ranking." : "Saúde das áreas, marcos e resumo do mês."} />
      <section className="cartao"><h2>Saúde da Arena</h2><BarrasSaude /></section>
      <Nivel />
      <section className="cartao"><h2>{prefs.modoJogo ? "Conquistas" : "Marcos"}</h2><ListaConquistas modoJogo={prefs.modoJogo} /></section>
      <section className="cartao"><h2>Temporada do mês</h2><Temporadas modoJogo={prefs.modoJogo} /></section>
    </>
  );
}

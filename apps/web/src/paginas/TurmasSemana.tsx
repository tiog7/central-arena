import { dataBr, hora, useDados } from "../tempoReal";
import { Esqueleto, Etiqueta, Tabela, Vazio } from "../visual/componentes";

/** Lotação das turmas fixas da semana, lida da grade de horários do Next Fit (alunos ativos por horário). */
type Horario = { id: string; turma: string; diaSemana: number; inicio: string; fim: string; limite: number | null; matriculados: number; vagas: number | null };
type Turmas = { lidoEm: string | null; horarios: Horario[] };
const valida = (x: unknown): x is Turmas => !!x && typeof x === "object" && Array.isArray((x as Turmas).horarios);
const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
// a semana da Arena começa na segunda
const ordemDia = (d: number) => (d + 6) % 7;

export function TurmasSemana() {
  const { dados, erro } = useDados<Turmas>("/dados/turmas", ["turmas"], { validar: valida, recarregarMs: 10 * 60_000 });
  const h = dados?.horarios ?? [];
  const comLimite = h.filter((x) => x.limite);
  const lotados = comLimite.filter((x) => x.vagas === 0).length;
  const media = comLimite.length ? Math.round((comLimite.reduce((s, x) => s + Math.min(1, x.matriculados / x.limite!), 0) / comLimite.length) * 100) : null;
  const vagas = comLimite.reduce((s, x) => s + (x.vagas ?? 0), 0);
  return (
    <section className="cartao turmas-semana">
      <h2>Turmas da semana</h2>
      {erro && <div className="erro">{erro}</div>}
      {!dados && !erro && <Esqueleto linhas={4} />}
      {dados && !h.length && <Vazio desenho="ondas" titulo="Turmas ainda não lidas" texto="A grade de horários do Next Fit é lida de hora em hora. A lotação aparece aqui depois da primeira leitura." />}
      {dados && h.length > 0 && (
        <>
          <p className="suave" style={{ marginTop: 0 }}>
            {h.length} horários fixos{media !== null ? ` · lotação média de ${media}%` : ""} · {lotados} {lotados === 1 ? "lotado" : "lotados"} · {vagas} {vagas === 1 ? "vaga livre" : "vagas livres"}
            {dados.lidoEm ? ` · lido em ${dataBr(dados.lidoEm)} às ${hora(dados.lidoEm)}` : ""}.
          </p>
          <Tabela
            linhas={h} chave={(x) => x.id} busca={(x) => `${x.turma} ${DIAS[x.diaSemana]}`}
            ordemInicial={{ coluna: 0 }}
            colunas={[
              { titulo: "Dia", valor: (x) => ordemDia(x.diaSemana) * 10000 + Number(x.inicio.replace(":", "")), render: (x) => DIAS[x.diaSemana] },
              { titulo: "Horário", valor: (x) => x.inicio, render: (x) => `${x.inicio} às ${x.fim}` },
              { titulo: "Turma", valor: (x) => x.turma, render: (x) => x.turma },
              { titulo: "Alunos", valor: (x) => x.matriculados, alinhar: "direita", render: (x) => (x.limite ? `${x.matriculados} de ${x.limite}` : String(x.matriculados)) },
              { titulo: "Vagas", valor: (x) => x.vagas ?? 999, render: (x) => (x.vagas === null ? <Etiqueta tom="info">Sem limite</Etiqueta> : x.vagas === 0 ? <Etiqueta tom="alerta">Lotada</Etiqueta> : <Etiqueta tom={x.vagas <= 2 ? "aviso" : "ok"}>{x.vagas} {x.vagas === 1 ? "vaga" : "vagas"}</Etiqueta>) },
            ]}
          />
        </>
      )}
    </section>
  );
}

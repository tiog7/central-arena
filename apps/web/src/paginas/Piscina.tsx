import { useMemo, useState } from "react";
import { hora, horaNumero, useDados } from "../tempoReal";
import { PiscinaPixel } from "../piscina/PiscinaPixel";
import type { DadosCena } from "../piscina/cena";
import { Cabecalho } from "../visual/componentes";
import { TurmasSemana } from "./TurmasSemana";

type Pessoa = { nome: string; chegada: string };
type Aula = { id: string; nome: string; inicio: string; fim: string; ocupadas: number; vagas: number; professor: string | null; alunos: Pessoa[] };
export type PiscinaVivo = { agora: string; emAndamento: Aula[]; proxima: Aula | null; esperando: (Pessoa & { aula: string; inicioAula: string })[]; negadosRecentes: Pessoa[] };
type Status = { fonte: string; ultimaLeituraOk: string | null; minutosDesdeOk: number | null; itens: number; alerta: string | null };

const NOMES: Record<string, string> = { aulas: "Agenda e aulas", acessos: "Acessos de hoje", mensalidades: "Mensalidades", estoque: "Estoque", clientes: "Alunos", turmas: "Turmas da semana", indicadores: "Indicadores do mês", caixa: "Caixa aberto", caixas: "Histórico de caixas", operacional: "Painel operacional", vendas: "Vendas" };

const ehPiscina = (x: unknown): x is PiscinaVivo =>
  !!x && typeof x === "object" && Array.isArray((x as PiscinaVivo).emAndamento) && Array.isArray((x as PiscinaVivo).esperando);

/** Um exemplo para ver a piscina funcionando antes da primeira leitura (sempre marcado como exemplo). */
export function exemploPiscina(agora = new Date(), modalidade: "natacao" | "hidro" = "natacao"): PiscinaVivo {
  const m = (min: number) => new Date(agora.getTime() + min * 60_000).toISOString();
  const hidro = modalidade === "hidro";
  const nomes = hidro
    ? ["Regina Prado", "Célia Nunes", "Antônio Reis", "Sônia Matos", "Lúcia Freitas", "Carlos Dias", "Teresa Lopes", "Neide Campos", "Roberto Faria", "Fátima Silva", "Ivone Duarte", "Márcia Pires"]
    : ["Carla Mendes", "Bruno Lima", "Ana Paula", "Rafael Souza", "Juliana Rocha", "Pedro Alves", "Marina Costa", "Lucas Martins"];
  const alunos = nomes.map((nome, i) => ({ nome, chegada: m(-40 + i * 2) }));
  return {
    agora: agora.toISOString(),
    emAndamento: [hidro
      ? { id: "ex1", nome: "Hidroginástica", inicio: m(-20), fim: m(30), ocupadas: alunos.length, vagas: 20, professor: "Camila", alunos }
      : { id: "ex1", nome: "Natação adulto", inicio: m(-25), fim: m(25), ocupadas: 8, vagas: 10, professor: "Thiago", alunos }],
    proxima: { id: "ex2", nome: "Hidroginástica", inicio: m(35), fim: m(85), ocupadas: 14, vagas: 20, professor: "Camila", alunos: [] },
    esperando: [["Dona Marta", -14], ["Seu João", -9], ["Vera Lúcia", -4]].map(([nome, min]) => ({ nome: String(nome), chegada: m(Number(min)), aula: "Hidroginástica", inicioAula: m(35) })),
    negadosRecentes: [],
  };
}

export function paraCena(p: PiscinaVivo, agora: Date): DadosCena {
  return {
    naAgua: p.emAndamento.flatMap((a) => a.alunos.map((al) => ({ ...al, turma: a.nome, modo: /hidro/i.test(a.nome) ? "hidro" as const : "nado" as const }))),
    esperando: p.esperando.map((e) => ({ nome: e.nome, chegada: e.chegada, turma: e.aula })),
    professor: p.emAndamento.find((a) => a.professor)?.professor ?? null,
    hora: horaNumero(agora),
  };
}

export function Piscina() {
  const vivo = useDados<PiscinaVivo>("/ao-vivo/piscina", ["aulas", "acessos"], { recarregarMs: 60_000, validar: ehPiscina });
  const status = useDados<Status[]>("/nextfit/status", ["aulas", "acessos", "mensalidades", "estoque"], { recarregarMs: 60_000, validar: (x): x is Status[] => Array.isArray(x) });
  // ?debug=1&exemplo=natacao|hidro abre direto num exemplo (para prints e testes visuais)
  const [exemplo, setExemplo] = useState<PiscinaVivo | null>(() => {
    const q = new URLSearchParams(typeof location !== "undefined" ? location.search : "");
    const ex = q.get("exemplo");
    return q.has("debug") && (ex === "natacao" || ex === "hidro") ? exemploPiscina(new Date(), ex) : null;
  });

  const p = exemplo ?? vivo.dados;
  const cena = useMemo(() => (p ? paraCena(p, new Date(p.agora)) : { naAgua: [], esperando: [], professor: null, hora: horaNumero(new Date()) }), [p]);
  const vazio = !p || (!p.emAndamento.length && !p.esperando.length);
  const aula = p?.emAndamento[0];
  const naAgua = p?.emAndamento.flatMap((a) => a.alunos) ?? [];

  const descricao = aula
    ? `Piscina: ${naAgua.length} na água na aula ${aula.nome}; ${p!.esperando.length} esperando na borda.`
    : `Piscina sem aula agora; ${p?.esperando.length ?? 0} esperando na borda.`;

  return (
    <>
      <Cabecalho titulo="Piscina ao vivo" quando={vivo.carregadoEm}>
        {exemplo && <span className="chip aviso">Exemplo: não são dados reais</span>}
      </Cabecalho>
      {vivo.erro && <div className="erro">{vivo.erro} Mostrando a última leitura.</div>}

      <div className="piscina-layout">
        <section className="piscina-palco">
          <PiscinaPixel dados={cena} rotulo={descricao} />
          {vazio && !exemplo && (
            <div className="piscina-vazia">
              <p>{p ? "Nenhuma aula de natação ou hidroginástica acontecendo agora." : "Aguardando leitura do Next Fit."}</p>
              <button className="sec" onClick={() => setExemplo(exemploPiscina())}>Ver um exemplo</button>
            </div>
          )}
          {exemplo && <button className="sec voltar" onClick={() => setExemplo(null)}>Voltar aos dados reais</button>}
        </section>

        <aside className="piscina-info">
          <div className="cartao destaque">
            {aula ? (
              <>
                <span className="rotulo">Aula agora · {hora(aula.inicio)} às {hora(aula.fim)}</span>
                <strong className="turma">{p!.emAndamento.map((a) => a.nome).join(" + ")}</strong>
                <div className="contador"><b>{aula.ocupadas}</b> de {aula.vagas} alunos</div>
                <span className="suave">{aula.professor ? `Professor(a) ${aula.professor}` : "Professor(a) não informado"} · {naAgua.length} passaram pela catraca</span>
              </>
            ) : (
              <>
                <span className="rotulo">Sem aula agora</span>
                {p?.proxima ? (
                  <>
                    <strong className="turma">Próxima: {p.proxima.nome}</strong>
                    <div className="contador"><b>{hora(p.proxima.inicio)}</b></div>
                    <span className="suave">{p.proxima.ocupadas} de {p.proxima.vagas} agendados{p.proxima.professor ? ` · ${p.proxima.professor}` : ""}</span>
                  </>
                ) : <span className="suave">Nenhuma outra aula hoje.</span>}
              </>
            )}
          </div>

          <div className="cartao">
            <h2>Chegaram mais cedo</h2>
            {p?.esperando.length ? (
              <ol className="lista-pessoas">
                {p.esperando.map((e) => (
                  <li key={e.nome}><span>{e.nome}</span><span className="suave">{hora(e.chegada)} · {e.aula} {hora(e.inicioAula)}</span></li>
                ))}
              </ol>
            ) : <p className="suave">Ninguém esperando.</p>}
          </div>

          {naAgua.length > 0 && (
            <details className="cartao">
              <summary><strong>Na água ({naAgua.length})</strong></summary>
              <ul className="lista-pessoas">
                {naAgua.map((a) => <li key={a.nome}><span>{a.nome}</span><span className="suave">entrou {hora(a.chegada)}</span></li>)}
              </ul>
            </details>
          )}

          {p && p.negadosRecentes.length > 0 && (
            <div className="erro">
              <strong>Catraca negou agora há pouco:</strong> {p.negadosRecentes.map((n) => `${n.nome} (${hora(n.chegada)})`).join(", ")}
            </div>
          )}
        </aside>
      </div>

      <TurmasSemana />

      <h2 style={{ marginTop: 24 }}>Leitura do Next Fit</h2>
      <div className="grade">
        {(status.dados ?? []).map((s) => (
          <div className="cartao" key={s.fonte}>
            <strong>{NOMES[s.fonte] ?? s.fonte}</strong>
            {s.alerta ? <div className="erro" style={{ marginTop: 8 }}>{s.alerta}</div> : (
              <p className="suave" style={{ margin: "6px 0 0" }}>{s.itens} registros · lido às {hora(s.ultimaLeituraOk)}</p>
            )}
          </div>
        ))}
        {status.dados === null && <p className="suave">Aguardando leitura.</p>}
      </div>
    </>
  );
}

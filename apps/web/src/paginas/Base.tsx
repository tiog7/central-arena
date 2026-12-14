import { FormEvent, useEffect, useState } from "react";
import { api, ErroApi, reais } from "../api";
import { Cabecalho, Esqueleto, Vazio } from "../visual/componentes";

type Campo = { nome: string; rotulo: string; tipo?: "texto" | "numero" | "reais" | "area" | "opcoes"; opcoes?: [string, string][]; opcional?: boolean; dica?: string };
type Secao = { id: string; nome: string; rota: string; campos: Campo[]; resumo: (x: any) => string };

const CATEGORIAS: [string, string][] = [["faq", "Pergunta frequente"], ["regra_piscina", "Regra da piscina"], ["tom_de_voz", "Tom de voz"], ["outro", "Outro"]];

const SECOES: Secao[] = [
  {
    id: "turmas", nome: "Turmas e horários", rota: "turmas",
    campos: [
      { nome: "nome", rotulo: "Nome da turma" },
      { nome: "modalidade", rotulo: "Modalidade", dica: "natação infantil, natação adulto, hidroginástica…" },
      { nome: "diasSemana", rotulo: "Dias", dica: "ex.: seg,qua,sex" },
      { nome: "horario", rotulo: "Horário", dica: "HH:MM" },
      { nome: "duracaoMin", rotulo: "Duração (min)", tipo: "numero", opcional: true },
      { nome: "professor", rotulo: "Professor", opcional: true },
      { nome: "vagas", rotulo: "Vagas", tipo: "numero", opcional: true },
    ],
    resumo: (t) => `${t.horario} · ${t.diasSemana} · ${t.modalidade}${t.professor ? ` · ${t.professor}` : ""}${t.vagas != null ? ` · ${t.vagas} vagas` : ""}`,
  },
  {
    id: "precos", nome: "Preços", rota: "precos",
    campos: [
      { nome: "plano", rotulo: "Plano" },
      { nome: "modalidade", rotulo: "Modalidade" },
      { nome: "valorCentavos", rotulo: "Valor (R$)", tipo: "reais" },
      { nome: "periodicidade", rotulo: "Periodicidade", dica: "mensal, trimestral…" },
      { nome: "observacao", rotulo: "Observação", opcional: true },
    ],
    resumo: (p) => `${reais(p.valorCentavos)} · ${p.periodicidade} · ${p.modalidade}`,
  },
  {
    id: "itens", nome: "Regras, perguntas e tom de voz", rota: "itens",
    campos: [
      { nome: "categoria", rotulo: "Tipo", tipo: "opcoes", opcoes: CATEGORIAS },
      { nome: "titulo", rotulo: "Título" },
      { nome: "conteudo", rotulo: "Conteúdo", tipo: "area" },
    ],
    resumo: (i) => `${CATEGORIAS.find((c) => c[0] === i.categoria)?.[1] ?? i.categoria} · ${i.conteudo.slice(0, 90)}`,
  },
];

const titulo = (x: any) => x.nome ?? x.plano ?? x.titulo;

export function Base() {
  const [aba, setAba] = useState(SECOES[0]);
  return (
    <>
      <Cabecalho titulo="Base da Arena" sub="Tudo que os agentes podem afirmar para um cliente. O que não estiver aqui, eles não inventam." />
      <div className="abas">
        {SECOES.map((s) => <button key={s.id} className={s.id === aba.id ? "ativa" : ""} onClick={() => setAba(s)}>{s.nome}</button>)}
      </div>
      <Editor key={aba.id} secao={aba} />
    </>
  );
}

function Editor({ secao }: { secao: Secao }) {
  const vazio = () => Object.fromEntries(secao.campos.map((c) => [c.nome, c.tipo === "opcoes" ? c.opcoes![0][0] : ""]));
  const [itens, setItens] = useState<any[] | null>(null);
  const [form, setForm] = useState<Record<string, string>>(vazio);
  const [editando, setEditando] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tipo: "erro" | "ok"; texto: string } | null>(null);

  const carregar = () => api<any[]>(`/base/${secao.rota}`).then(setItens).catch((e: ErroApi) => setMsg({ tipo: "erro", texto: e.message }));
  useEffect(() => { carregar(); }, []);

  const paraApi = () => {
    const out: Record<string, unknown> = {};
    for (const c of secao.campos) {
      const v = (form[c.nome] ?? "").toString().trim();
      if (v === "") { if (c.opcional) out[c.nome] = null; else out[c.nome] = ""; continue; }
      if (c.tipo === "numero") out[c.nome] = Number(v);
      else if (c.tipo === "reais") out[c.nome] = Math.round(Number(v.replace(/\./g, "").replace(",", ".")) * 100);
      else out[c.nome] = v;
    }
    if (out.duracaoMin === null) delete out.duracaoMin;
    return out;
  };

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    try {
      if (editando) await api(`/base/${secao.rota}/${editando}`, { metodo: "PATCH", corpo: paraApi() });
      else await api(`/base/${secao.rota}`, { metodo: "POST", corpo: paraApi() });
      setMsg({ tipo: "ok", texto: editando ? "Alteração salva." : "Adicionado." });
      setForm(vazio()); setEditando(null); carregar();
    } catch (e) {
      const err = e as ErroApi;
      setMsg({ tipo: "erro", texto: [err.message, ...err.detalhes].join(" · ") });
    }
  };

  const editar = (x: any) => {
    setEditando(x.id);
    setForm(Object.fromEntries(secao.campos.map((c) => [c.nome, x[c.nome] == null ? "" : c.tipo === "reais" ? (x[c.nome] / 100).toFixed(2).replace(".", ",") : String(x[c.nome])])));
  };

  const remover = async (x: any) => {
    // apagar da Base não tem volta: pede confirmação
    if (typeof window !== "undefined" && !window.confirm(`Remover "${titulo(x)}" da Base da Arena? Não dá para desfazer.`)) return;
    try { await api(`/base/${secao.rota}/${x.id}`, { metodo: "DELETE" }); carregar(); }
    catch (e) { setMsg({ tipo: "erro", texto: (e as ErroApi).message }); }
  };

  return (
    <div className="grade">
      <div className="cartao">
        <h2>{secao.nome}</h2>
        {itens === null ? (msg?.tipo === "erro" ? <div className="erro">{msg.texto}</div> : <Esqueleto linhas={4} />) : itens.length === 0 ? <Vazio titulo="Nada cadastrado ainda" texto="Use o formulário para adicionar o primeiro item." /> : itens.map((x) => (
          <div className="regra" key={x.id} style={{ gridTemplateColumns: "minmax(0,1fr) auto" }}>
            <div><strong>{titulo(x)}</strong><div className="suave">{secao.resumo(x)}</div></div>
            <div className="linha">
              <button className="sec" onClick={() => editar(x)}>Editar</button>
              <button className="perigo" onClick={() => remover(x)}>Remover</button>
            </div>
          </div>
        ))}
      </div>
      {/* o formulário só aparece com a lista pronta: assim nada pula de lugar enquanto carrega */}
      {itens !== null && <form className="cartao" onSubmit={salvar} style={{ display: "grid", gap: 12, alignContent: "start" }}>
        <h2>{editando ? "Editar" : "Adicionar"}</h2>
        {msg && <div className={msg.tipo}>{msg.texto}</div>}
        {secao.campos.map((c) => (
          <label key={c.nome}>
            {c.rotulo}{c.opcional ? " (opcional)" : ""}
            {c.tipo === "area" ? <textarea id={`${secao.id}-${c.nome}`} value={form[c.nome]} onChange={(e) => setForm({ ...form, [c.nome]: e.target.value })} />
              : c.tipo === "opcoes" ? <select id={`${secao.id}-${c.nome}`} value={form[c.nome]} onChange={(e) => setForm({ ...form, [c.nome]: e.target.value })}>{c.opcoes!.map(([v, r]) => <option key={v} value={v}>{r}</option>)}</select>
              : <input id={`${secao.id}-${c.nome}`} inputMode={c.tipo === "numero" || c.tipo === "reais" ? "decimal" : undefined} placeholder={c.dica} value={form[c.nome]} onChange={(e) => setForm({ ...form, [c.nome]: e.target.value })} />}
          </label>
        ))}
        <div className="linha">
          <button>{editando ? "Salvar alteração" : "Adicionar"}</button>
          {editando && <button type="button" className="sec" onClick={() => { setEditando(null); setForm(vazio()); }}>Cancelar</button>}
        </div>
      </form>}
    </div>
  );
}

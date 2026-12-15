import { useState } from "react";
import { api, ErroApi, Usuario } from "../api";
import { dataBr, hora, useDados } from "../tempoReal";
import { Cabecalho, Esqueleto, Etiqueta, Tom, Vazio } from "../visual/componentes";

type Formato = "reel" | "post" | "story";
type Cena = { mostrar: string; fala: string; segundos: number };
type Roteiro = { gancho: string; cenas: Cena[]; legenda: string; hashtags: string[]; dicas: string };
type Material = { id: string; tipo: "video" | "foto"; original: string; nomeOriginal: string; editado: string | null; capa: string | null; legendas: string | null; duracaoSeg: number | null; situacao: "enviado" | "editando" | "pronto" | "aprovado" | "recusado" | "erro"; erro: string | null; observacao: string | null; enviadoPor: string; criadoEm: string };
type Post = { id: string; pautaId: string | null; formato: Formato; tema: string; assunto: string; legenda: string; agendadoPara: string; situacao: "agendado" | "avisado" | "publicado" | "cancelado"; publicadoEm: string | null; desempenho: Record<string, number> | null; material?: Material | null };
type Pauta = { id: string; titulo: string; formato: Formato; assunto: string; ideia: string; porque: string; inspiracoes: { titulo: string; url: string }[] | null; situacao: string; roteiro: Roteiro | null; motivo: string | null; criadaPor: string; criadoEm: string; materiais: Material[]; posts: Post[] };
type Config = { porSemana: Record<Formato, number>; dias: number[]; horario: string; assuntos: { nome: string; peso: number }[] };
type Calendario = { posts: Post[]; vagas: { formato: Formato; quando: string }[]; config: Config };

const NOME: Record<Formato, string> = { reel: "Reel", post: "Post", story: "Story" };
const arquivo = (nome: string) => `/api/conteudo/arquivos/${nome}`;
const lista = <T,>(x: unknown): x is T[] => Array.isArray(x);
const SITUACAO: Record<string, [Tom, string]> = {
  sugerida: ["info", "Sugerida"], aprovada: ["ok", "Aprovada, escrevendo roteiro"], gravando: ["aviso", "Esperando gravação"], editando: ["info", "Em edição"],
  pronta: ["ok", "Pronta para agendar"], agendada: ["ok", "Agendada"], publicada: ["ok", "Publicada"], recusada: ["alerta", "Recusada"],
};
const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function useAcao(aoFim: () => void) {
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const agir = async (f: () => Promise<unknown>) => {
    setOcupado(true);
    try { await f(); setErro(""); aoFim(); } catch (e) { setErro((e as ErroApi).message); } finally { setOcupado(false); }
  };
  return { erro, ocupado, agir };
}

// ---------- Pautas ----------

function NovaPauta({ aoCriar }: { aoCriar: () => void }) {
  const [aberto, setAberto] = useState(false);
  const [d, setD] = useState({ titulo: "", formato: "reel" as Formato, assunto: "", ideia: "" });
  const { erro, ocupado, agir } = useAcao(() => { setAberto(false); setD({ titulo: "", formato: "reel", assunto: "", ideia: "" }); aoCriar(); });
  if (!aberto) return <button className="sec" onClick={() => setAberto(true)}>Nova pauta</button>;
  return (
    <form className="cartao form-pauta" onSubmit={(e) => { e.preventDefault(); agir(() => api("/conteudo/pautas", { metodo: "POST", corpo: d })); }}>
      {erro && <div className="erro">{erro}</div>}
      <label>Título<input value={d.titulo} onChange={(e) => setD({ ...d, titulo: e.target.value })} maxLength={120} required /></label>
      <div className="linha">
        <label style={{ flex: 1 }}>Formato
          <select value={d.formato} onChange={(e) => setD({ ...d, formato: e.target.value as Formato })}>
            <option value="reel">Reel</option><option value="post">Post</option><option value="story">Story</option>
          </select>
        </label>
        <label style={{ flex: 2 }}>Assunto<input value={d.assunto} onChange={(e) => setD({ ...d, assunto: e.target.value })} maxLength={80} required /></label>
      </div>
      <label>Ideia<textarea value={d.ideia} onChange={(e) => setD({ ...d, ideia: e.target.value })} maxLength={1000} required /></label>
      <div className="linha"><button disabled={ocupado}>Criar pauta</button><button type="button" className="sec" onClick={() => setAberto(false)}>Cancelar</button></div>
    </form>
  );
}

function CartaoPauta({ p, aoMudar }: { p: Pauta; aoMudar: () => void }) {
  const [recusando, setRecusando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const { erro, ocupado, agir } = useAcao(aoMudar);
  const patch = (acao: string, extra = {}) => agir(() => api(`/conteudo/pautas/${p.id}`, { metodo: "PATCH", corpo: { acao, ...extra } }));
  const [tom, texto] = SITUACAO[p.situacao] ?? ["info", p.situacao];
  return (
    <li className="cartao pauta">
      {erro && <div className="erro">{erro}</div>}
      <div className="linha" style={{ justifyContent: "space-between" }}>
        <div className="linha"><span className="chip">{NOME[p.formato]}</span><span className="suave">{p.assunto}</span></div>
        <Etiqueta tom={tom}>{texto}</Etiqueta>
      </div>
      <h3>{p.titulo}</h3>
      <p>{p.ideia}</p>
      <p className="suave"><strong>Por quê:</strong> {p.porque}</p>
      {!!p.inspiracoes?.length && (
        <p className="suave pequeno-texto">Inspiração (só referência, nada é copiado): {p.inspiracoes.map((i, n) => <span key={i.url}>{n > 0 && " · "}<a href={i.url} target="_blank" rel="noreferrer">{i.titulo}</a></span>)}</p>
      )}
      {p.situacao === "recusada" && p.motivo && <p className="suave">Motivo: {p.motivo}</p>}
      {recusando ? (
        <div className="linha">
          <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Motivo (ajuda a Pesquisa a acertar)" aria-label="Motivo da recusa" style={{ flex: 1 }} />
          <button disabled={ocupado} onClick={() => patch("recusar", motivo.trim() ? { motivo: motivo.trim() } : {})}>Recusar</button>
          <button className="sec" onClick={() => setRecusando(false)}>Voltar</button>
        </div>
      ) : (
        <div className="linha">
          {p.situacao === "sugerida" && <button disabled={ocupado} onClick={() => patch("aprovar")}>Aprovar pauta</button>}
          {["sugerida", "aprovada", "gravando"].includes(p.situacao) && <button className="sec" disabled={ocupado} onClick={() => setRecusando(true)}>Recusar</button>}
          {p.situacao === "recusada" && <button className="sec" disabled={ocupado} onClick={() => patch("reabrir")}>Reabrir</button>}
        </div>
      )}
    </li>
  );
}

function Pautas({ pautas, aoMudar }: { pautas: Pauta[]; aoMudar: () => void }) {
  const sugeridas = pautas.filter((p) => p.situacao === "sugerida");
  return (
    <>
      <div className="linha" style={{ justifyContent: "space-between", marginBottom: 12 }}>
        <p className="suave" style={{ margin: 0 }}>A Pesquisa sugere pautas toda segunda. Aprove as que quiser e a Produção manda o roteiro.</p>
        <NovaPauta aoCriar={aoMudar} />
      </div>
      {sugeridas.length === 0 && <Vazio desenho="ondas" titulo="Nenhuma pauta esperando" texto="As próximas sugestões chegam na segunda de manhã." />}
      <ul className="lista-pautas">{sugeridas.map((p) => <CartaoPauta key={p.id} p={p} aoMudar={aoMudar} />)}</ul>
    </>
  );
}

// ---------- Produção ----------

function enviarArquivo(pautaId: string, f: File, progresso: (n: number) => void) {
  return new Promise<void>((ok, falha) => {
    const x = new XMLHttpRequest();
    x.open("POST", `/api/conteudo/pautas/${pautaId}/material`);
    x.withCredentials = true;
    x.upload.onprogress = (e) => e.lengthComputable && progresso(e.loaded / e.total);
    x.onload = () => {
      if (x.status < 300) return ok();
      try { falha(new ErroApi(x.status, JSON.parse(x.responseText).erro ?? "Não deu para enviar.")); } catch { falha(new ErroApi(x.status, "Não deu para enviar.")); }
    };
    x.onerror = () => falha(new ErroApi(0, "Sem conexão. Tente de novo com o Wi-Fi da Arena."));
    const dados = new FormData();
    dados.append("arquivo", f);
    x.send(dados);
  });
}

function Envio({ p, aoMudar }: { p: Pauta; aoMudar: () => void }) {
  const [prog, setProg] = useState<number | null>(null);
  const [erro, setErro] = useState("");
  const escolher = async (f: File | undefined) => {
    if (!f) return;
    setProg(0); setErro("");
    try { await enviarArquivo(p.id, f, setProg); aoMudar(); } catch (e) { setErro((e as ErroApi).message); } finally { setProg(null); }
  };
  return (
    <div className="envio">
      {erro && <div className="erro">{erro}</div>}
      {prog !== null ? (
        <div className="progresso" role="progressbar" aria-valuenow={Math.round(prog * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Enviando">
          <i style={{ width: `${Math.round(prog * 100)}%` }} /><span>Enviando… {Math.round(prog * 100)}%</span>
        </div>
      ) : (
        <label className="botao-arquivo">
          <input type="file" accept="video/*,image/*" onChange={(e) => escolher(e.target.files?.[0])} />
          {p.materiais.length ? "Enviar outro vídeo" : "Enviar vídeo gravado"}
        </label>
      )}
    </div>
  );
}

function Previa({ m, p, aoMudar }: { m: Material; p: Pauta; aoMudar: () => void }) {
  const [legendas, setLegendas] = useState<string | null>(null);
  const [obs, setObs] = useState("");
  const { erro, ocupado, agir } = useAcao(() => { setLegendas(null); aoMudar(); });
  const patch = (acao: string, extra = {}) => agir(() => api(`/conteudo/materiais/${m.id}`, { metodo: "PATCH", corpo: { acao, ...extra } }));
  if (m.situacao === "enviado" || m.situacao === "editando") {
    return <div className="editando"><span className="pulso" aria-hidden />A Produção está editando ({m.nomeOriginal}). Cortes, formato 9:16, legendas e capa; leva alguns minutos.</div>;
  }
  if (m.situacao === "erro") {
    return (
      <div>
        <div className="erro">Não deu para editar este arquivo: {m.erro}</div>
        <div className="linha"><button disabled={ocupado} onClick={() => patch("refazer")}>Tentar de novo</button></div>
      </div>
    );
  }
  if (m.situacao !== "pronto" || !m.editado) return null;
  return (
    <div className="previa">
      {erro && <div className="erro">{erro}</div>}
      <div className="previa-midia">
        {m.tipo === "video"
          ? <video src={arquivo(m.editado)} poster={m.capa ? arquivo(m.capa) : undefined} controls playsInline preload="metadata" aria-label={`Prévia: ${p.titulo}`} />
          : <img src={arquivo(m.editado)} alt={`Prévia: ${p.titulo}`} />}
      </div>
      <div className="previa-lado">
        <p className="suave">{m.duracaoSeg ? `${Math.round(m.duracaoSeg)} s depois dos cortes · ` : ""}enviado por {m.enviadoPor}</p>
        {legendas !== null ? (
          <>
            <label>Legendas do vídeo (pode mudar o texto e o tempo)<textarea className="srt" value={legendas} onChange={(e) => setLegendas(e.target.value)} rows={10} /></label>
            <div className="linha">
              <button disabled={ocupado} onClick={() => patch("refazer", { legendas })}>Editar de novo com estas legendas</button>
              <button className="sec" onClick={() => setLegendas(null)}>Cancelar</button>
            </div>
          </>
        ) : (
          <>
            <input value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Observação (opcional)" aria-label="Observação" />
            <div className="linha">
              <button disabled={ocupado} onClick={() => patch("aprovar", obs.trim() ? { observacao: obs.trim() } : {})}>Aprovar vídeo</button>
              {m.tipo === "video" && <button className="sec" disabled={ocupado} onClick={() => setLegendas(m.legendas ?? "")}>Ajustar legendas</button>}
              <button className="sec" disabled={ocupado} onClick={() => patch("recusar", obs.trim() ? { observacao: obs.trim() } : {})}>Regravar</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function CartaoProducao({ p, aoMudar }: { p: Pauta; aoMudar: () => void }) {
  const [verRoteiro, setVerRoteiro] = useState(p.situacao === "gravando");
  const m = p.materiais[0];
  const [tom, texto] = SITUACAO[p.situacao] ?? ["info", p.situacao];
  return (
    <li className="cartao pauta">
      <div className="linha" style={{ justifyContent: "space-between" }}>
        <div className="linha"><span className="chip">{NOME[p.formato]}</span><h3 style={{ margin: 0 }}>{p.titulo}</h3></div>
        <Etiqueta tom={tom}>{texto}</Etiqueta>
      </div>
      {p.roteiro && (
        <details open={verRoteiro} onToggle={(e) => setVerRoteiro((e.target as HTMLDetailsElement).open)} className="roteiro">
          <summary>Roteiro</summary>
          <p><strong>Gancho:</strong> {p.roteiro.gancho}</p>
          <ol>{p.roteiro.cenas.map((c, i) => <li key={i}><span className="suave">({c.segundos}s) {c.mostrar}</span><br />“{c.fala}”</li>)}</ol>
          <p className="suave">{p.roteiro.dicas}</p>
        </details>
      )}
      {p.situacao === "aprovada" && <p className="suave">A Produção está escrevendo o roteiro. Ele chega também nos Recados.</p>}
      {m?.situacao === "recusado" && m.observacao && <p className="suave">Pedido de regravação: {m.observacao}</p>}
      {m && <Previa m={m} p={p} aoMudar={aoMudar} />}
      {["gravando", "editando", "pronta"].includes(p.situacao) && !(m && ["enviado", "editando"].includes(m.situacao)) && <Envio p={p} aoMudar={aoMudar} />}
    </li>
  );
}

function Producao({ pautas, aoMudar }: { pautas: Pauta[]; aoMudar: () => void }) {
  const ordem = ["editando", "gravando", "aprovada", "pronta"];
  const lista = pautas.filter((p) => ordem.includes(p.situacao)).sort((a, b) => ordem.indexOf(a.situacao) - ordem.indexOf(b.situacao));
  if (!lista.length) return <Vazio desenho="ondas" titulo="Nada em produção" texto="Aprove uma pauta e o roteiro aparece aqui." />;
  return <ul className="lista-pautas">{lista.map((p) => <CartaoProducao key={p.id} p={p} aoMudar={aoMudar} />)}</ul>;
}

// ---------- Calendário ----------

function CartaoPost({ p, aoMudar }: { p: Post; aoMudar: () => void }) {
  const { erro, ocupado, agir } = useAcao(aoMudar);
  const [copiado, setCopiado] = useState(false);
  const patch = (acao: string) => agir(() => api(`/conteudo/posts/${p.id}`, { metodo: "PATCH", corpo: { acao } }));
  const copiar = async () => { try { await navigator.clipboard.writeText(p.legenda); setCopiado(true); setTimeout(() => setCopiado(false), 2500); } catch { /* sem permissão */ } };
  const m = p.material;
  return (
    <li className={`post ${p.situacao}`}>
      {erro && <div className="erro">{erro}</div>}
      <div className="linha" style={{ justifyContent: "space-between" }}>
        <div className="linha"><b>{hora(p.agendadoPara)}</b><span className="chip">{NOME[p.formato]}</span><span>{p.tema}</span></div>
        {p.situacao === "publicado" ? <Etiqueta tom="ok">Publicado</Etiqueta> : p.situacao === "avisado" ? <Etiqueta tom="aviso">Hora de postar</Etiqueta> : <Etiqueta tom="info">Agendado</Etiqueta>}
      </div>
      {p.situacao !== "publicado" && (
        <div className="linha">
          {m?.editado && <a className="botao sec pequeno" href={`${arquivo(m.editado)}?baixar=1`}>Baixar {m.tipo === "foto" ? "imagem" : "vídeo"}</a>}
          {m?.capa && m.tipo === "video" && <a className="botao sec pequeno" href={`${arquivo(m.capa)}?baixar=1`}>Baixar capa</a>}
          {p.legenda && <button className="sec pequeno" onClick={copiar}>{copiado ? "Legenda copiada!" : "Copiar legenda"}</button>}
          <button className="pequeno" disabled={ocupado} onClick={() => patch("publicado")}>Publicado</button>
          <button className="sec pequeno" disabled={ocupado} onClick={() => patch("cancelar")}>Tirar do calendário</button>
        </div>
      )}
    </li>
  );
}

function CalendarioPosts() {
  const { dados, erro, recarregar } = useDados<Calendario>("/conteudo/calendario?dias=14", ["agentes"]);
  if (erro) return <div className="erro">{erro}</div>;
  if (!dados) return <Esqueleto linhas={5} />;
  const itens = [
    ...dados.posts.map((p) => ({ quando: p.agendadoPara, post: p, vaga: null as null | Formato })),
    ...dados.vagas.map((v) => ({ quando: v.quando, post: null as Post | null, vaga: v.formato })),
  ].sort((a, b) => a.quando.localeCompare(b.quando));
  const dias = new Map<string, typeof itens>();
  for (const i of itens) { const d = dataBr(i.quando); dias.set(d, [...(dias.get(d) ?? []), i]); }
  return (
    <>
      <p className="suave">Até a integração com o Instagram, a equipe posta à mão: na hora marcada chega um recado com o vídeo e a legenda prontos.</p>
      {dias.size === 0 && <Vazio desenho="ondas" titulo="Calendário vazio" texto="Ajuste a frequência em Ajustes." />}
      {[...dias].map(([d, lista]) => (
        <section key={d} className="dia-calendario">
          <h3>{DIAS[new Date(lista[0].quando).getDay()]}, {d.slice(0, 5)}</h3>
          <ul>
            {lista.map((i) => i.post
              ? <CartaoPost key={i.post.id} p={i.post} aoMudar={recarregar} />
              : <li key={`${i.vaga}-${i.quando}`} className="post vaga"><b>{hora(i.quando)}</b><span className="chip off">{NOME[i.vaga!]}</span><span className="suave">Vaga livre: entra o próximo {NOME[i.vaga!].toLowerCase()} aprovado</span></li>)}
          </ul>
        </section>
      ))}
    </>
  );
}

// ---------- Memória ----------

function LinhaMemoria({ p, aoMudar }: { p: Post; aoMudar: () => void }) {
  const campos = [["visualizacoes", "Visualizações"], ["curtidas", "Curtidas"], ["comentarios", "Comentários"], ["salvos", "Salvos"]] as const;
  const [v, setV] = useState<Record<string, string>>(Object.fromEntries(campos.map(([c]) => [c, p.desempenho?.[c] != null ? String(p.desempenho[c]) : ""])));
  const { erro, ocupado, agir } = useAcao(aoMudar);
  const salvar = () => agir(() => api(`/conteudo/posts/${p.id}`, { metodo: "PATCH", corpo: { acao: "desempenho", desempenho: Object.fromEntries(Object.entries(v).filter(([, x]) => x !== "").map(([k, x]) => [k, Number(x)])) } }));
  return (
    <li className="memoria">
      {erro && <div className="erro">{erro}</div>}
      <div><span className="chip">{NOME[p.formato]}</span> <strong>{p.tema}</strong> <span className="suave">· {dataBr(p.publicadoEm)} · {p.assunto}</span></div>
      <form className="desempenho" onSubmit={(e) => { e.preventDefault(); salvar(); }}>
        {campos.map(([c, rotulo]) => (
          <label key={c}>{rotulo}<input type="number" min={0} inputMode="numeric" value={v[c]} onChange={(e) => setV({ ...v, [c]: e.target.value })} /></label>
        ))}
        <button className="sec pequeno" disabled={ocupado}>Salvar</button>
      </form>
    </li>
  );
}

function Memoria() {
  const { dados, erro, recarregar } = useDados("/conteudo/memoria", ["agentes"], { validar: lista<Post> });
  if (erro) return <div className="erro">{erro}</div>;
  if (!dados) return <Esqueleto linhas={4} />;
  if (!dados.length) return <Vazio desenho="ondas" titulo="Nada publicado ainda" texto="Cada post marcado como publicado fica aqui, com tema, data e desempenho, para a Pesquisa não repetir assunto." />;
  return (
    <>
      <p className="suave">Anote os números do Instagram uns dias depois de postar. A Pesquisa usa isso para sugerir o que funciona melhor.</p>
      <ul className="lista-memoria">{dados.map((p) => <LinhaMemoria key={p.id + JSON.stringify(p.desempenho)} p={p} aoMudar={recarregar} />)}</ul>
    </>
  );
}

// ---------- Ajustes ----------

function Ajustes({ dono }: { dono: boolean }) {
  const { dados, erro, recarregar } = useDados<Config>("/conteudo/config", ["agentes"]);
  const [c, setC] = useState<Config | null>(null);
  const [ok, setOk] = useState(false);
  const acao = useAcao(() => { setOk(true); recarregar(); });
  if (erro) return <div className="erro">{erro}</div>;
  if (!dados) return <Esqueleto linhas={4} />;
  const v = c ?? dados;
  const mudar = (n: Partial<Config>) => { setOk(false); setC({ ...v, ...n }); };
  return (
    <form className="ajustes-conteudo" onSubmit={(e) => { e.preventDefault(); acao.agir(() => api("/conteudo/config", { metodo: "PUT", corpo: v })); }}>
      {!dono && <p className="suave">Só o Fabiano muda a frequência e os assuntos.</p>}
      {acao.erro && <div className="erro">{acao.erro}</div>}
      {ok && <div className="ok">Ajustes salvos. A Publicação refaz o calendário em alguns minutos.</div>}
      <fieldset disabled={!dono}>
        <legend>Por semana</legend>
        <div className="linha">
          {(["reel", "post", "story"] as Formato[]).map((f) => (
            <label key={f}>{NOME[f]}s<input type="number" min={0} max={14} value={v.porSemana[f]} onChange={(e) => mudar({ porSemana: { ...v.porSemana, [f]: Number(e.target.value) } })} /></label>
          ))}
          <label>Horário<input type="time" value={v.horario} onChange={(e) => mudar({ horario: e.target.value })} /></label>
        </div>
        <legend>Dias</legend>
        <div className="linha dias">
          {DIAS.map((d, i) => (
            <label key={d} className="dia"><input type="checkbox" checked={v.dias.includes(i)} onChange={(e) => mudar({ dias: e.target.checked ? [...v.dias, i] : v.dias.filter((x) => x !== i) })} />{d}</label>
          ))}
        </div>
        <legend>Assuntos (peso de 1 a 5: quanto maior, mais aparece)</legend>
        <ul className="assuntos">
          {v.assuntos.map((a, i) => (
            <li key={i} className="linha">
              <input value={a.nome} aria-label={`Assunto ${i + 1}`} onChange={(e) => mudar({ assuntos: v.assuntos.map((x, j) => (j === i ? { ...x, nome: e.target.value } : x)) })} style={{ flex: 1 }} />
              <input type="number" min={1} max={5} value={a.peso} aria-label={`Peso do assunto ${i + 1}`} onChange={(e) => mudar({ assuntos: v.assuntos.map((x, j) => (j === i ? { ...x, peso: Number(e.target.value) } : x)) })} style={{ width: 80 }} />
              <button type="button" className="botao-icone" aria-label={`Tirar ${a.nome}`} onClick={() => mudar({ assuntos: v.assuntos.filter((_, j) => j !== i) })}>×</button>
            </li>
          ))}
        </ul>
        <div className="linha">
          <button type="button" className="sec" onClick={() => mudar({ assuntos: [...v.assuntos, { nome: "", peso: 2 }] })}>Adicionar assunto</button>
          <button disabled={acao.ocupado || !c}>Salvar ajustes</button>
        </div>
      </fieldset>
    </form>
  );
}

// ---------- Página ----------

const ABAS = [["pautas", "Pautas"], ["producao", "Produção"], ["calendario", "Calendário"], ["memoria", "Memória"], ["ajustes", "Ajustes"]] as const;

export function Conteudo({ usuario }: { usuario: Usuario }) {
  const [aba, setAba] = useState<(typeof ABAS)[number][0]>("pautas");
  const { dados, erro, recarregar, carregadoEm } = useDados("/conteudo/pautas", ["agentes"], { validar: lista<Pauta>, recarregarMs: 20_000 });
  const conta = (s: string[]) => (dados ?? []).filter((p) => s.includes(p.situacao)).length;
  const badges: Record<string, number> = { pautas: conta(["sugerida"]), producao: (dados ?? []).filter((p) => p.materiais[0]?.situacao === "pronto" || p.situacao === "gravando").length };
  return (
    <>
      <Cabecalho titulo="Conteúdo" sub="Pesquisa, roteiro, edição e calendário. Nada vai para o Instagram sem a equipe." quando={carregadoEm} />
      <div className="abas" role="tablist">
        {ABAS.map(([id, nome]) => (
          <button key={id} role="tab" aria-selected={aba === id} className={aba === id ? "ativa" : ""} onClick={() => setAba(id)}>
            {nome}{!!badges[id] && <span className="contagem">{badges[id]}</span>}
          </button>
        ))}
      </div>
      <h2 className="sr-only">{ABAS.find(([id]) => id === aba)?.[1]}</h2>
      {erro && <div className="erro">{erro}</div>}
      {(aba === "pautas" || aba === "producao") && !dados && !erro && <Esqueleto linhas={5} />}
      {aba === "pautas" && dados && <Pautas pautas={dados} aoMudar={recarregar} />}
      {aba === "producao" && dados && <Producao pautas={dados} aoMudar={recarregar} />}
      {aba === "calendario" && <section className="cartao"><CalendarioPosts /></section>}
      {aba === "memoria" && <section className="cartao"><Memoria /></section>}
      {aba === "ajustes" && <section className="cartao"><Ajustes dono={usuario.papel === "dono"} /></section>}
    </>
  );
}

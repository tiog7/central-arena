/**
 * Retratos em pixel art dos agentes (arte original da Central Arena).
 * Cada agente tem cor, cabelo e objeto próprios. A etapa 3 do jogo usa a mesma paleta nos sprites do mapa.
 */

export type AgenteId = "gerente" | "financeiro" | "operacoes" | "pesquisa" | "producao" | "publicacao" | "atendimento" | "nextfit";

export const VISUAL: Record<AgenteId, { nome: string; cor: string; escura: string; cabelo: string; pele: string; objeto: string; sala: string }> = {
  gerente: { nome: "Gerente", cor: "#4A8FD0", escura: "#2c5f94", cabelo: "#3b2a20", pele: "#e8b48a", objeto: "prancheta", sala: "Sala da equipe" },
  financeiro: { nome: "Financeiro", cor: "#2f9e7f", escura: "#1d6b55", cabelo: "#1f1a17", pele: "#c98b5e", objeto: "calculadora", sala: "Financeiro" },
  operacoes: { nome: "Operações", cor: "#e08a2e", escura: "#9c5a14", cabelo: "#6b4226", pele: "#f0c49e", objeto: "chave", sala: "Almoxarifado" },
  pesquisa: { nome: "Pesquisa", cor: "#8a6fd1", escura: "#5a439a", cabelo: "#c9a14a", pele: "#f3cfae", objeto: "luneta", sala: "Estúdio" },
  producao: { nome: "Produção", cor: "#d1546f", escura: "#93324a", cabelo: "#2a1d1a", pele: "#a86b48", objeto: "claquete", sala: "Estúdio" },
  publicacao: { nome: "Publicação", cor: "#3ab0c9", escura: "#1f7487", cabelo: "#7a3b22", pele: "#e3a87c", objeto: "calendario", sala: "Estúdio" },
  atendimento: { nome: "Atendimento", cor: "#8CCFF5", escura: "#4a8fbd", cabelo: "#4a3626", pele: "#f0c8a4", objeto: "fone", sala: "Recepção" },
  nextfit: { nome: "Agente Next Fit", cor: "#7b3fb8", escura: "#4f2479", cabelo: "#2a1d1a", pele: "#d9a47a", objeto: "lupa", sala: "Recepção" },
};

export const ehAgente = (id: string): id is AgenteId => id in VISUAL;

// k contorno · h cabelo · s pele · e olho · c camisa · d camisa escura · o objeto · w branco
const CABECAS: Record<AgenteId, string[]> = {
  gerente: ["...kkkkkk...", "..khhhhhhk..", ".khhhhhhhhk.", ".khssssssk..", ".kssesseskk.", ".kssssssk...", "..kssssk...."],
  financeiro: ["...kkkkkk...", "..khhhhhhk..", ".khhssshhhk.", ".kssssssssk.", ".ksweswesk..", ".kssssssk...", "..kssssk...."],
  operacoes: ["..kkkkkkkk..", ".kddddddddk.", "kddddddddddk", ".kssssssssk.", ".kssesseskk.", ".kssssssk...", "..kssssk...."],
  pesquisa: ["...kkkkkk...", "..khhhhhhk..", ".khhhhhhhhhk", ".khssssssshk", ".kssesseskhk", ".kssssssk.hk", "..kssssk..k."],
  producao: ["..kkkkkkkk..", ".khhhhhhhhk.", ".khhhhhhhhk.", ".kssssssssk.", ".kssesseskk.", ".kssssssk...", "..kssssk...."],
  publicacao: ["...kkkkkk...", "..khhhhhhk..", ".khhhhhhhhk.", "khhssssssk..", "khsseessesk.", ".kssssssk...", "..kssssk...."],
  atendimento: ["..okkkkkko..", ".okhhhhhhko.", ".khhhhhhhhk.", "okssssssssko", "oksseesssko.", ".kssssssk...", "..kssssk...."],
  // boné na cor do Next Fit e óculos de leitura: ele só lê
  nextfit: ["...kkkkkk...", "..kddddddk..", ".kddddddddkk", ".kssssssssk.", ".kkwkskwkkk.", ".kssssssk...", "..kssssk...."],
};
const CORPO = ["..kccccccck.", ".kccccccccck", "kccdcccccdck", "kccdcccccdck", "kccdcccccdck"];
const OBJETOS: Record<string, string[]> = {
  prancheta: ["kkkk", "kwwk", "kwwk", "kkkk"],
  calculadora: ["kkkk", "kwwk", "kook", "kkkk"],
  chave: ["k.k.", "kkk.", ".k..", ".k.."],
  luneta: ["kkkk", "kook", "..k.", "..k."],
  claquete: ["kwkw", "kkkk", "kwwk", "kkkk"],
  calendario: ["kokk", "kwwk", "kwwk", "kkkk"],
  fone: [".kk.", "k..k", "o..o", "o..o"],
  lupa: [".kk.", "kwwk", ".kk.", "...k"],
};

/** Retrato em pixel art (usado quando o mapa está no estilo clássico). */
export function RetratoPixel({ agente, tamanho = 44, dormindo = false, titulo }: { agente: string; tamanho?: number; dormindo?: boolean; titulo?: string }) {
  const id: AgenteId = ehAgente(agente) ? agente : "gerente";
  const v = VISUAL[id];
  const paleta: Record<string, string> = { k: "#1d2633", h: v.cabelo, s: v.pele, e: "#1d2633", c: v.cor, d: v.escura, o: v.escura, w: "#ffffff" };
  const grade = [...CABECAS[id], ...CORPO];
  const obj = OBJETOS[v.objeto];
  const w = 12, h = grade.length;
  return (
    <svg className={`retrato ${dormindo ? "dormindo" : ""}`} width={tamanho} height={tamanho} viewBox={`-1 -1 ${w + 2} ${h + 2}`} shapeRendering="crispEdges"
      role={titulo ? "img" : undefined} aria-label={titulo} aria-hidden={titulo ? undefined : true}>
      <rect x={-1} y={-1} width={w + 2} height={h + 2} rx={2} fill={v.cor} opacity={0.16} />
      {grade.flatMap((linha, y) => [...linha].map((ch, x) => {
        const cor = dormindo && ch === "e" ? v.pele : paleta[ch];
        return cor ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={cor} /> : null;
      }))}
      {dormindo && <rect x={3} y={4} width={6} height={1} fill="#1d2633" opacity={0.7} />}
      {obj.flatMap((linha, y) => [...linha].map((ch, x) => (paleta[ch] ? <rect key={`o${x}-${y}`} x={8 + x} y={h - 5 + y} width={1} height={1} fill={paleta[ch]} /> : null)))}
    </svg>
  );
}

/** Retrato do agente: o busto em 3D feito no Blender (arte/agentes.py), com o mesmo nome acessível. */
export function Retrato({ agente, tamanho = 44, dormindo = false, titulo }: { agente: string; tamanho?: number; dormindo?: boolean; titulo?: string }) {
  const id: AgenteId = ehAgente(agente) ? agente : "gerente";
  const v = VISUAL[id];
  return (
    <span className={`retrato retrato-3d ${dormindo ? "dormindo" : ""}`} style={{ width: tamanho, height: tamanho, ["--cor-agente" as string]: v.cor }}
      role={titulo ? "img" : undefined} aria-label={titulo} aria-hidden={titulo ? undefined : true}>
      <img src={`/arte/retratos/${id}-${dormindo ? "dormindo" : "ativo"}.webp`} alt="" width={tamanho} height={tamanho} loading="lazy" decoding="async" />
    </span>
  );
}

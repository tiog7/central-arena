/** Ícones próprios da Central Arena: traço de 2 px, pontas arredondadas, grade 24x24. */
const CAMINHOS: Record<string, string> = {
  piscina: "M3 17c1.5 0 1.5-1 3-1s1.5 1 3 1 1.5-1 3-1 1.5 1 3 1 1.5-1 3-1 1.5 1 3 1M3 21c1.5 0 1.5-1 3-1s1.5 1 3 1 1.5-1 3-1 1.5 1 3 1 1.5-1 3-1 1.5 1 3 1M8 13V5a2 2 0 0 1 4 0M16 13V5a2 2 0 0 0-4 0M8 9h8",
  mensalidades: "M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5zM4 9h16M8 14h3M8 17h6",
  acessos: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  caixa: "M3 11h18v9H3zM6 11V6h12v5M8.5 8.5h7M7 15.5h3M14 15.5h3",
  painel: "M3 4h18v16H3zM3 10h18M9 10v10M13 15l2-2 2 2 2-3",
  estoque: "M3.5 8 12 4l8.5 4v8L12 20l-8.5-4zM3.5 8 12 12l8.5-4M12 12v8",
  lei: "M12 3v18M5 7h14M5 7l-2.5 6a3 3 0 0 0 5 0zM19 7l-2.5 6a3 3 0 0 0 5 0zM8 21h8",
  base: "M5 4h10l4 4v12H5zM15 4v4h4M8.5 12h7M8.5 16h7",
  agentes: "M12 3a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM5 20a7 7 0 0 1 14 0M4 10.5a2 2 0 1 1 0-.1M20 10.5a2 2 0 1 0 0-.1",
  recados: "M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v9a1.5 1.5 0 0 1-1.5 1.5H10l-4 4v-4h-.5A1.5 1.5 0 0 1 4 14.5zM8 8.5h8M8 12h5",
  conteudo: "M4 7.5A2.5 2.5 0 0 1 6.5 5h8A2.5 2.5 0 0 1 17 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-8A2.5 2.5 0 0 1 4 16.5zM17 10.5l4-2.5v8l-4-2.5M9 9.5v5l4-2.5z",
  baixar: "M12 4v11M7 10l5 5 5-5M5 20h14",
  sino: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0",
  trofeu: "M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M9.5 17h5v3h-5z",
  arena: "M3 10.5 12 4l9 6.5M5 9v11h14V9M9.5 20v-5.5h5V20",
  missoes: "M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z",
  diario: "M6 3h11a2 2 0 0 1 2 2v16l-3-2-3 2-3-2-3 2V5M9 8h6M9 12h6",
  conta: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
  mais: "M5 12h.01M12 12h.01M19 12h.01",
  sair: "M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10",
  recolher: "M15 6l-6 6 6 6",
  expandir: "M9 6l6 6-6 6",
  sol: "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 1.5v2M12 20.5v2M3.5 12h-2M22.5 12h-2M5 5 6.5 6.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5",
  lua: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z",
  auto: "M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18",
  ok: "M5 12.5l4.5 4.5L19 7.5",
  alerta: "M12 3.5 2.5 20h19zM12 10v4M12 17h.01",
  aviso: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7.5V12l3 2",
  info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5h.01",
  busca: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4",
  seta: "M8 10l4 4 4-4",
  fechar: "M6 6l12 12M18 6 6 18",
  zoomMais: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4M8 11h6M11 8v6",
  zoomMenos: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4M8 11h6",
};

export type NomeIcone = keyof typeof CAMINHOS;

export function Icone({ nome, tamanho = 22, titulo }: { nome: NomeIcone | string; tamanho?: number; titulo?: string }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden={titulo ? undefined : true} role={titulo ? "img" : undefined} className="icone">
      {titulo && <title>{titulo}</title>}
      <path d={CAMINHOS[nome] ?? CAMINHOS.info} />
    </svg>
  );
}

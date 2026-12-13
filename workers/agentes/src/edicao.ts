import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { writeFile, rm } from "node:fs/promises";
import path from "node:path";

/**
 * Edição com FFmpeg (agente Produção): cortes de silêncio, formato 9:16, legendas gravadas no vídeo e capa.
 * Tudo roda no servidor da Arena; o vídeo nunca sai da central.
 */

const rodar = promisify(execFile);
const FONTE = process.env.FONTE_CAPA ?? (process.platform === "win32" ? "C:/Windows/Fonts/arialbd.ttf" : "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf");

/**
 * Caminho de arquivo dentro de um filtro do FFmpeg, entre aspas simples.
 * No Windows ("C:\..."), troca as barras e protege os dois-pontos da letra do disco (modo PC sem Docker).
 */
export function caminhoNoFiltro(p: string) {
  return `'${p.replace(/\\/g, "/").replace(/'/g, "").replace(/:/g, "\\:")}'`;
}
const LIMITE_MS = 15 * 60_000;

export interface Sonda { duracao: number; largura: number; altura: number; temAudio: boolean }

export async function sondar(arquivo: string): Promise<Sonda> {
  const { stdout } = await rodar("ffprobe", ["-v", "error", "-print_format", "json", "-show_streams", "-show_format", arquivo], { timeout: 60_000 });
  const j = JSON.parse(stdout) as { streams: { codec_type: string; width?: number; height?: number; tags?: { rotate?: string }; side_data_list?: { rotation?: number }[] }[]; format: { duration?: string } };
  const v = j.streams.find((s) => s.codec_type === "video");
  if (!v?.width || !v.height) throw new Error("O arquivo não tem vídeo legível.");
  // Vídeo de celular gravado em pé costuma vir deitado com uma marca de rotação.
  const rot = Math.abs(Number(v.tags?.rotate ?? v.side_data_list?.find((s) => s.rotation !== undefined)?.rotation ?? 0)) % 180;
  return {
    duracao: Number(j.format.duration ?? 0),
    largura: rot === 90 ? v.height : v.width,
    altura: rot === 90 ? v.width : v.height,
    temAudio: j.streams.some((s) => s.codec_type === "audio"),
  };
}

export interface Trecho { ini: number; fim: number }

/** Lê os trechos de silêncio do áudio (abaixo de -35 dB por mais de `minimo` segundos). */
export async function silencios(arquivo: string, minimo = 0.8): Promise<Trecho[]> {
  const r = await rodar("ffmpeg", ["-hide_banner", "-nostats", "-i", arquivo, "-af", `silencedetect=noise=-35dB:d=${minimo}`, "-f", "null", "-"], { timeout: LIMITE_MS, maxBuffer: 20 * 1024 * 1024 });
  return lerSilencios(r.stderr);
}

export function lerSilencios(saida: string): Trecho[] {
  const out: Trecho[] = [];
  let ini: number | null = null;
  for (const linha of saida.split("\n")) {
    const a = linha.match(/silence_start: (-?[\d.]+)/);
    if (a) ini = Math.max(0, Number(a[1]));
    const b = linha.match(/silence_end: ([\d.]+)/);
    if (b && ini !== null) { out.push({ ini, fim: Number(b[1]) }); ini = null; }
  }
  if (ini !== null) out.push({ ini, fim: Infinity }); // silêncio até o fim
  return out;
}

/**
 * Corta os silêncios: mantém o resto com uma folga, junta trechos muito próximos
 * e para no limite do formato (reel 90 s, story 60 s).
 */
export function trechosParaManter(duracao: number, sil: Trecho[], opts: { folga?: number; maximo?: number } = {}): Trecho[] {
  const folga = opts.folga ?? 0.25, maximo = opts.maximo ?? 90;
  const manter: Trecho[] = [];
  let cursor = 0;
  for (const s of [...sil].sort((a, b) => a.ini - b.ini)) {
    const fimFala = Math.min(duracao, s.ini + folga);
    if (fimFala - cursor > 0.3) manter.push({ ini: cursor, fim: fimFala });
    cursor = Math.max(cursor, Math.min(duracao, s.fim - folga));
  }
  if (duracao - cursor > 0.3) manter.push({ ini: cursor, fim: duracao });
  // junta trechos separados por menos de 0,2 s
  const juntos: Trecho[] = [];
  for (const t of manter) {
    const u = juntos[juntos.length - 1];
    if (u && t.ini - u.fim < 0.2) u.fim = t.fim; else juntos.push({ ...t });
  }
  // nada sobrou (vídeo todo em silêncio, por exemplo música baixa): usa o vídeo inteiro
  const lista = juntos.length ? juntos : [{ ini: 0, fim: duracao }];
  const out: Trecho[] = [];
  let total = 0;
  for (const t of lista.slice(0, 40)) {
    const cabe = Math.min(t.fim - t.ini, maximo - total);
    if (cabe <= 0.3) break;
    out.push({ ini: round(t.ini), fim: round(t.ini + cabe) });
    total += cabe;
  }
  return out;
}

const round = (n: number) => Math.round(n * 1000) / 1000;
const duracaoDe = (t: Trecho[]) => t.reduce((s, x) => s + (x.fim - x.ini), 0);

export const tempoSrt = (s: number) => {
  const ms = Math.max(0, Math.round(s * 1000));
  const p = (n: number, l = 2) => String(n).padStart(l, "0");
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};

/**
 * Legendas a partir das falas do roteiro: divide em blocos curtos (até 6 palavras) e distribui pelo tempo
 * do vídeo proporcional ao tamanho do texto. Dá para ajustar o texto e o tempo no app antes de aprovar.
 */
export function legendasDoRoteiro(falas: string[], duracao: number): string {
  const blocos: string[] = [];
  for (const f of falas) {
    const palavras = f.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
    for (let i = 0; i < palavras.length; i += 6) blocos.push(palavras.slice(i, i + 6).join(" "));
  }
  if (!blocos.length || duracao <= 0) return "";
  const pesos = blocos.map((b) => b.length + 8);
  const soma = pesos.reduce((a, b) => a + b, 0);
  let t = 0;
  return blocos.map((b, i) => {
    const d = (pesos[i] / soma) * duracao;
    const linha = `${i + 1}\n${tempoSrt(t)} --> ${tempoSrt(t + d - 0.05)}\n${b}\n`;
    t += d;
    return linha;
  }).join("\n");
}

/** Confere um SRT editado no app: blocos numerados com tempo válido e texto curto. */
export function srtValido(srt: string): boolean {
  const blocos = srt.replace(/\r/g, "").trim().split(/\n\s*\n/);
  return blocos.length > 0 && blocos.every((b) => /^\d+\n\d{2}:\d{2}:\d{2},\d{3} --> \d{2}:\d{2}:\d{2},\d{3}\n.{1,200}/s.test(b.trim()));
}

/** Quebra o título da capa em linhas de até ~16 letras. */
export function linhasDaCapa(titulo: string, porLinha = 16): string[] {
  const out: string[] = [];
  for (const p of titulo.trim().split(/\s+/)) {
    const u = out[out.length - 1];
    if (u && (u + " " + p).length <= porLinha) out[out.length - 1] = `${u} ${p}`; else out.push(p);
  }
  return out.slice(0, 5);
}

/** Monta o filtro do FFmpeg (exportado para teste). */
export function filtroVideo(s: Sonda, trechos: Trecho[], srt: string | null): { filtro: string; temAudio: boolean } {
  const partes: string[] = [];
  const n = trechos.length;
  trechos.forEach((t, i) => {
    partes.push(`[0:v]trim=start=${t.ini}:end=${t.fim},setpts=PTS-STARTPTS[v${i}]`);
    if (s.temAudio) partes.push(`[0:a]atrim=start=${t.ini}:end=${t.fim},asetpts=PTS-STARTPTS[a${i}]`);
  });
  const entradas = trechos.map((_, i) => (s.temAudio ? `[v${i}][a${i}]` : `[v${i}]`)).join("");
  partes.push(`${entradas}concat=n=${n}:v=1:a=${s.temAudio ? 1 : 0}[vc]${s.temAudio ? "[ac]" : ""}`);
  const deitado = s.largura / s.altura > 9 / 16 + 0.02;
  if (deitado) {
    // vídeo deitado: fundo desfocado ocupando a tela e o vídeo inteiro no meio
    partes.push("[vc]split[f1][f2]");
    partes.push("[f1]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=24:2[fundo]");
    partes.push("[f2]scale=1080:-2[frente]");
    partes.push("[fundo][frente]overlay=(W-w)/2:(H-h)/2,setsar=1,fps=30[v916]");
  } else {
    partes.push("[vc]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1,fps=30[v916]");
  }
  if (srt) {
    const estilo = "FontName=DejaVu Sans,FontSize=11,Bold=1,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BorderStyle=1,Outline=2,Shadow=0,Alignment=2,MarginV=62";
    partes.push(`[v916]subtitles=filename=${caminhoNoFiltro(srt)}:force_style='${estilo}'[vout]`);
  } else {
    partes.push("[v916]null[vout]");
  }
  return { filtro: partes.join(";"), temAudio: s.temAudio };
}

export interface ResultadoEdicao { duracao: number; trechos: Trecho[] }

/** Descobre os cortes e a duração final, sem gravar nada. */
export async function planejarCortes(entrada: string, maximo: number) {
  const s = await sondar(entrada);
  const sil = s.temAudio ? await silencios(entrada) : [];
  const trechos = trechosParaManter(s.duracao, sil, { maximo });
  return { sonda: s, trechos, duracao: round(duracaoDe(trechos)) };
}

/** Edita um vídeo: cortes, 9:16, legendas e capa. Arquivos de saída: `saida` (mp4) e `capa` (jpg). */
export async function editarVideo(a: { entrada: string; saida: string; capa: string; srt: string | null; titulo: string; maximo: number }): Promise<ResultadoEdicao> {
  const { sonda: s, trechos } = await planejarCortes(a.entrada, a.maximo);
  let arquivoSrt: string | null = null;
  if (a.srt?.trim()) {
    arquivoSrt = a.saida.replace(/\.mp4$/, ".srt");
    await writeFile(arquivoSrt, a.srt, "utf8");
  }
  const { filtro, temAudio } = filtroVideo(s, trechos, arquivoSrt);
  try {
    await rodar("ffmpeg", [
      "-hide_banner", "-y", "-i", a.entrada, "-filter_complex", filtro, "-map", "[vout]", ...(temAudio ? ["-map", "[ac]", "-c:a", "aac", "-b:a", "128k"] : []),
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p", "-movflags", "+faststart", a.saida,
    ], { timeout: LIMITE_MS, maxBuffer: 20 * 1024 * 1024 });
  } finally {
    if (arquivoSrt) await rm(arquivoSrt, { force: true });
  }
  // capa a partir do vídeo original (sem legenda por cima), no primeiro trecho mantido
  await gerarCapa(a.entrada, a.capa, a.titulo, trechos[0].ini + Math.min(1, (trechos[0].fim - trechos[0].ini) / 2));
  return { duracao: round(duracaoDe(trechos)), trechos };
}

/** Capa 1080x1920 com o título em destaque, a partir de um quadro do vídeo. */
export async function gerarCapa(video: string, capa: string, titulo: string, segundo = 1) {
  const arqTexto = capa.replace(/\.jpg$/, ".txt");
  await writeFile(arqTexto, linhasDaCapa(titulo).join("\n"), "utf8");
  try {
    await rodar("ffmpeg", [
      "-hide_banner", "-y", "-ss", String(segundo), "-i", video, "-frames:v", "1",
      "-vf", `scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1,drawbox=x=0:y=ih*0.58:w=iw:h=ih*0.3:color=black@0.45:t=fill,drawtext=fontfile=${caminhoNoFiltro(FONTE)}:textfile=${caminhoNoFiltro(arqTexto)}:fontsize=92:fontcolor=white:line_spacing=18:x=(w-text_w)/2:y=h*0.6:borderw=4:bordercolor=black@0.6`,
      "-q:v", "3", capa,
    ], { timeout: 120_000 });
  } finally {
    await rm(arqTexto, { force: true });
  }
}

/** Foto para post: 1080x1350 (4:5), recortada no centro. */
export async function editarFoto(entrada: string, saida: string) {
  await rodar("ffmpeg", ["-hide_banner", "-y", "-i", entrada, "-frames:v", "1", "-vf", "scale=1080:1350:force_original_aspect_ratio=increase,crop=1080:1350,setsar=1", "-q:v", "2", saida], { timeout: 120_000 });
}

export const nomeArquivo = (pasta: string, nome: string) => path.join(pasta, path.basename(nome));

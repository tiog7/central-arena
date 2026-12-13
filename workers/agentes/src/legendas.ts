import { execFile } from "node:child_process";
import { access, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { srtValido, tempoSrt, type Trecho } from "./edicao";

/**
 * Legendas faladas com whisper.cpp (gratuito, roda no próprio servidor: o áudio não sai da Arena).
 * O vídeo final tem os silêncios cortados, então os tempos do whisper são ajustados aos trechos mantidos.
 * Sem o programa ou o modelo, devolve null e a Produção usa as falas do roteiro (plano B).
 */
const rodar = promisify(execFile);
const LIMITE_MS = 10 * 60_000;

export const configWhisper = () => ({
  binario: process.env.WHISPER_BIN || "whisper-cli",
  modelo: process.env.WHISPER_MODELO || "/opt/whisper/ggml-small.bin",
});

const existe = (f: string) => access(f).then(() => true, () => false);

type Bloco = { ini: number; fim: number; texto: string };

const segundos = (t: string) => {
  const [h, m, r] = t.split(":");
  const [s, ms] = r.split(",");
  return Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms) / 1000;
};

export function lerSrt(srt: string): Bloco[] {
  return srt.replace(/\r/g, "").trim().split(/\n\s*\n/).flatMap((b) => {
    const l = b.trim().split("\n");
    const m = l[1]?.match(/(\d{2}:\d{2}:\d{2},\d{3}) --> (\d{2}:\d{2}:\d{2},\d{3})/);
    const texto = l.slice(2).join(" ").replace(/\s+/g, " ").trim();
    return m && texto ? [{ ini: segundos(m[1]), fim: segundos(m[2]), texto }] : [];
  });
}

/** Leva um instante do vídeo original para o vídeo cortado (null se caiu num trecho removido). */
export function noVideoCortado(t: number, trechos: Trecho[]): number | null {
  let antes = 0;
  for (const tr of trechos) {
    if (t < tr.ini) return null;
    if (t <= tr.fim) return antes + (t - tr.ini);
    antes += tr.fim - tr.ini;
  }
  return null;
}

/** Ajusta as legendas do whisper aos cortes e remonta o SRT; descarta o que caiu fora do vídeo final. */
export function ajustarAosCortes(srt: string, trechos: Trecho[]): string {
  const blocos: Bloco[] = [];
  for (const b of lerSrt(srt)) {
    // usa o primeiro e o último instante que sobraram dentro do trecho do bloco
    let ini = noVideoCortado(b.ini, trechos), fim = noVideoCortado(b.fim, trechos);
    if (ini === null) { const tr = trechos.find((x) => x.ini > b.ini && x.ini < b.fim); ini = tr ? noVideoCortado(tr.ini, trechos) : null; }
    if (fim === null) { const tr = [...trechos].reverse().find((x) => x.fim < b.fim && x.fim > b.ini); fim = tr ? noVideoCortado(tr.fim, trechos) : null; }
    if (ini === null || fim === null || fim - ini < 0.2) continue;
    blocos.push({ ini, fim, texto: b.texto.slice(0, 120) });
  }
  return blocos.map((b, i) => `${i + 1}\n${tempoSrt(b.ini)} --> ${tempoSrt(b.fim)}\n${b.texto}\n`).join("\n");
}

/** Transcreve a fala do vídeo em português. Devolve o SRT nos tempos do vídeo ORIGINAL, ou null. */
export async function transcrever(video: string, cfg = configWhisper()): Promise<string | null> {
  if (!(await existe(cfg.modelo))) return null;
  const pasta = await mkdtemp(path.join(tmpdir(), "arena-whisper-"));
  try {
    const wav = path.join(pasta, "audio.wav");
    await rodar("ffmpeg", ["-hide_banner", "-y", "-i", video, "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", wav], { timeout: LIMITE_MS });
    const saida = path.join(pasta, "legendas");
    await rodar(cfg.binario, ["-m", cfg.modelo, "-f", wav, "-l", "pt", "-osrt", "-of", saida, "-np", "-t", "2"], { timeout: LIMITE_MS, maxBuffer: 20 * 1024 * 1024 });
    const srt = await readFile(`${saida}.srt`, "utf8").catch(() => "");
    return srt.trim() ? srt : null;
  } catch {
    return null; // sem o programa, áudio estragado ou tempo esgotado: plano B
  } finally {
    await rm(pasta, { recursive: true, force: true });
  }
}

/** Legendas do vídeo editado: whisper ajustado aos cortes; se não der, o roteiro decide (null aqui). */
export async function legendasFaladas(video: string, trechos: Trecho[], cfg = configWhisper()): Promise<string | null> {
  const bruto = await transcrever(video, cfg);
  if (!bruto) return null;
  const srt = ajustarAosCortes(bruto, trechos);
  return srt && srtValido(srt) ? srt : null;
}

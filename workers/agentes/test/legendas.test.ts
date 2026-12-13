import { describe, expect, it } from "vitest";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { chmod, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { planejarCortes, srtValido } from "../src/edicao";
import { ajustarAosCortes, legendasFaladas, noVideoCortado, transcrever } from "../src/legendas";

const rodar = promisify(execFile);

/** Áudio curto gerado na hora: 1,5 s de som, 2 s de silêncio, 1,5 s de som (com vídeo preto). */
async function videoDeTeste(pasta: string) {
  const f = path.join(pasta, "fala.mp4");
  await rodar("ffmpeg", ["-hide_banner", "-y",
    "-f", "lavfi", "-i", "color=c=black:s=320x568:d=5",
    "-f", "lavfi", "-i", "sine=frequency=440:duration=1.5,apad=pad_dur=2[a];sine=frequency=550:duration=1.5[b];[a][b]concat=n=2:v=0:a=1",
    "-shortest", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", f]).catch(async () => {
    // ffmpeg sem filtergraph em -i: monta em duas etapas
    await rodar("ffmpeg", ["-hide_banner", "-y", "-f", "lavfi", "-i", "color=c=black:s=320x568:d=5", "-f", "lavfi", "-i", "sine=frequency=440:duration=5",
      "-af", "volume='if(between(t,1.5,3.5),0,1)':eval=frame", "-shortest", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", f]);
  });
  return f;
}

/** Um "whisper" falso: confere os parâmetros e escreve um SRT nos tempos do vídeo original. */
async function whisperFalso(pasta: string) {
  const bin = path.join(pasta, "whisper-falso.sh");
  await writeFile(bin, `#!/bin/sh
echo "$@" > "${pasta}/args.txt"
OF=""; while [ $# -gt 0 ]; do [ "$1" = "-of" ] && OF="$2"; shift; done
cat > "$OF.srt" <<'SRT'
1
00:00:00,200 --> 00:00:01,300
Bem-vindos à Arena

2
00:00:01,800 --> 00:00:03,000
isto caiu no silêncio

3
00:00:03,700 --> 00:00:04,800
nadar faz bem
SRT
`);
  await chmod(bin, 0o755);
  const modelo = path.join(pasta, "modelo.bin");
  await writeFile(modelo, "x");
  return { binario: bin, modelo };
}

describe("legendas faladas (whisper.cpp)", () => {
  it("leva os tempos do vídeo original para o vídeo cortado", () => {
    const trechos = [{ ini: 0, fim: 1.6 }, { ini: 3.4, fim: 5 }];
    expect(noVideoCortado(1, trechos)).toBe(1);
    expect(noVideoCortado(2.5, trechos)).toBeNull();
    expect(noVideoCortado(4, trechos)).toBeCloseTo(2.2);
    const srt = ajustarAosCortes("1\n00:00:00,200 --> 00:00:01,300\nBem-vindos\n\n2\n00:00:01,800 --> 00:00:03,000\nsumiu\n\n3\n00:00:03,700 --> 00:00:04,800\nnadar faz bem\n", trechos);
    expect(srt).toBe("1\n00:00:00,200 --> 00:00:01,300\nBem-vindos\n\n2\n00:00:01,900 --> 00:00:03,000\nnadar faz bem\n");
    expect(srtValido(srt)).toBe(true);
  });

  // O whisper falso é um script de shell: no Windows (modo PC sem Docker) este teste fica só para o CI no Linux.
  it.skipIf(process.platform === "win32")("com áudio gerado na hora: extrai o som, chama o whisper em português e ajusta aos cortes", async () => {
    const pasta = await mkdtemp(path.join(tmpdir(), "arena-leg-"));
    const video = await videoDeTeste(pasta);
    const cfg = await whisperFalso(pasta);
    const plano = await planejarCortes(video, 90);
    expect(plano.trechos.length).toBe(2); // o silêncio do meio sai
    const srt = await legendasFaladas(video, plano.trechos, cfg);
    expect(srt).not.toBeNull();
    expect(srt).toMatch(/Bem-vindos à Arena/);
    expect(srt).toMatch(/nadar faz bem/);
    expect(srt).not.toMatch(/silêncio/);
    const { readFile } = await import("node:fs/promises");
    const args = await readFile(path.join(pasta, "args.txt"), "utf8");
    expect(args).toMatch(/-l pt/);
    expect(args).toMatch(/-osrt/);
    expect(args).toMatch(/audio\.wav/);
  }, 60_000);

  it("sem modelo instalado devolve null (a Produção usa o roteiro)", async () => {
    expect(await transcrever("/nao/existe.mp4", { binario: "whisper-cli", modelo: "/nao/existe.bin" })).toBeNull();
  });

  const binReal = process.env.WHISPER_BIN_TESTE || "/tmp/whisper.cpp/build/bin/whisper-cli";
  const modeloTeste = process.env.WHISPER_MODELO_TESTE || "/tmp/whisper.cpp/models/for-tests-ggml-base.bin";
  it.skipIf(!existsSync(binReal) || !existsSync(modeloTeste))("o whisper-cli de verdade aceita os parâmetros (modelo de teste, sem pesos)", async () => {
    const pasta = await mkdtemp(path.join(tmpdir(), "arena-leg-real-"));
    const video = await videoDeTeste(pasta);
    // o modelo de teste não tem pesos: não sai texto, mas o programa roda e o fluxo cai no plano B sem erro
    expect(await transcrever(video, { binario: binReal, modelo: modeloTeste })).toBeNull();
  }, 120_000);

  // Só roda onde há modelo e um áudio de exemplo (WHISPER_AMOSTRA); no PC da Arena o .env já traz o modelo.
  const amostra = process.env.WHISPER_AMOSTRA || "/tmp/whisper.cpp/samples/jfk.wav";
  it.skipIf(!process.env.WHISPER_MODELO || !existsSync(amostra))("com o modelo de verdade transcreve o áudio de exemplo", async () => {
    const srt = await transcrever(amostra, { binario: process.env.WHISPER_BIN || "whisper-cli", modelo: process.env.WHISPER_MODELO! });
    expect(srt && srtValido(srt)).toBe(true);
  }, 300_000);
});

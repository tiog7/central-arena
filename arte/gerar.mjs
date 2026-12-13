// Gera a arte da Arena: renderiza a maquete e os agentes no Blender e converte para WebP.
// Uso: node arte/gerar.mjs   (precisa do Blender e do sharp; veja arte/LEIAME.md)
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const BLENDER = process.env.BLENDER ?? "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe";
const SHARP = process.env.SHARP_DIR ?? "C:/CentralArena/ferramentas/arte/package.json";
const TMP = process.env.ARTE_TMP ?? "C:/CentralArena/arte/render";
const DEST = new URL("../apps/web/public/arte/", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1");
const sharp = createRequire(SHARP)("sharp");
mkdirSync(TMP, { recursive: true });
mkdirSync(join(DEST, "agentes"), { recursive: true });

const so = (process.env.SO ?? "maquete,agentes,retratos,objetos").split(",");
if (so.includes("maquete")) {
  for (const p of ["dia", "noite"]) {
    execFileSync(BLENDER, ["-b", "-P", "arte/maquete.py", "--", TMP, p, "1500"], { stdio: "inherit" });
    for (const larg of [1500, 760]) {
      await sharp(join(TMP, `arena-${p}.png`)).resize(larg).webp({ quality: 78, alphaQuality: 90, effort: 6 })
        .toFile(join(DEST, `arena-${p}-${larg}.webp`));
    }
  }
}
if (so.includes("agentes")) {
  execFileSync(BLENDER, ["-b", "-P", "arte/agentes.py", "--", join(TMP, "agentes"), "320"], { stdio: "inherit" });
  for (const f of readdirSync(join(TMP, "agentes")).filter((f) => f.endsWith(".png"))) {
    await sharp(join(TMP, "agentes", f)).trim({ threshold: 1 }).resize({ height: 160 }).webp({ quality: 82, alphaQuality: 90, effort: 6 })
      .toFile(join(DEST, "agentes", f.replace(".png", ".webp")));
  }
}
if (so.includes("retratos")) {
  mkdirSync(join(DEST, "retratos"), { recursive: true });
  execFileSync(BLENDER, ["-b", "-P", "arte/agentes.py", "--", join(TMP, "retratos"), "256"], { stdio: "inherit", env: { ...process.env, RETRATO: "1" } });
  for (const f of readdirSync(join(TMP, "retratos")).filter((f) => f.endsWith(".png"))) {
    await sharp(join(TMP, "retratos", f)).resize(160).webp({ quality: 82, alphaQuality: 90, effort: 6 })
      .toFile(join(DEST, "retratos", f.replace(".png", ".webp")));
  }
}
if (so.includes("objetos")) {
  mkdirSync(join(DEST, "objetos"), { recursive: true });
  execFileSync(BLENDER, ["-b", "-P", "arte/objetos.py", "--", join(TMP, "objetos"), "320"], { stdio: "inherit" });
  for (const f of readdirSync(join(TMP, "objetos")).filter((f) => f.endsWith(".png"))) {
    await sharp(join(TMP, "objetos", f)).trim({ threshold: 1 }).resize({ width: 192, height: 192, fit: "inside" }).webp({ quality: 82, alphaQuality: 90, effort: 6 })
      .toFile(join(DEST, "objetos", f.replace(".png", ".webp")));
  }
}
console.log("arte pronta em", DEST);

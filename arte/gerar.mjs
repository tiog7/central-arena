// Gera a arte da Arena: renderiza a maquete e os agentes no Blender e converte para WebP.
// Uso: node arte/gerar.mjs   (precisa do Blender e do sharp; veja arte/LEIAME.md)
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const BLENDER = process.env.BLENDER ?? "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe";
const SHARP = process.env.SHARP_DIR ?? "C:/CentralArena/ferramentas/arte/package.json";
const TMP = process.env.ARTE_TMP ?? "C:/CentralArena/arte/render";
const DEST = new URL("../apps/web/public/arte/", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1");
const sharp = createRequire(SHARP)("sharp");
mkdirSync(TMP, { recursive: true });
mkdirSync(join(DEST, "agentes"), { recursive: true });

const so = (process.env.SO ?? "maquete,agentes,retratos,objetos,piscina").split(",");
if (so.includes("maquete")) {
  for (const p of ["dia", "noite"]) {
    execFileSync(BLENDER, ["-b", "-P", "arte/maquete.py", "--", TMP, p, "1500"], { stdio: "inherit" });
    for (const larg of [1500, 760]) {
      await sharp(join(TMP, `arena-${p}.png`)).resize(larg).webp({ quality: 78, alphaQuality: 90, effort: 6 })
        .toFile(join(DEST, `arena-${p}-${larg}.webp`));
    }
  }
}
// Agentes: com o professor do Meshy (se o GLB estiver no PC), senão os bonecos feitos no Blender.
const PROFESSOR = process.env.PROFESSOR ?? "C:/CentralArena/meshy/professor/staff-male.glb";
const comProfessor = existsSync(PROFESSOR);
const QUADROS = comProfessor ? 4 : 1;
const renderAgentes = (saida, alt, retrato) => execFileSync(BLENDER, comProfessor
  ? ["-b", "-P", "arte/professor.py", "--", PROFESSOR, saida, String(alt)]
  : ["-b", "-P", "arte/agentes.py", "--", saida, String(alt)], { stdio: "inherit", env: { ...process.env, QUADROS: String(QUADROS), ...(retrato ? { RETRATO: "1" } : {}) } });
if (so.includes("agentes")) {
  const P = join(TMP, "agentes");
  renderAgentes(P, 320, false);
  const arqs = readdirSync(P).filter((f) => f.endsWith(".png"));
  // o mesmo recorte para todas as poses: a escala não muda e os pés ficam sempre embaixo
  let x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0;
  for (const f of arqs) {
    const { info } = await sharp(join(P, f)).trim({ threshold: 1 }).toBuffer({ resolveWithObject: true });
    const l = -info.trimOffsetLeft, t = -info.trimOffsetTop;
    x0 = Math.min(x0, l); y0 = Math.min(y0, t); x1 = Math.max(x1, l + info.width); y1 = Math.max(y1, t + info.height);
  }
  const recorte = (f) => sharp(join(P, f)).extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 }).resize({ height: 160 });
  if (QUADROS === 1) {
    for (const f of arqs) await recorte(f).webp({ quality: 82, alphaQuality: 90, effort: 6 }).toFile(join(DEST, "agentes", f.replace(".png", ".webp")));
  } else {
    // pose parada (quadro 0) e a tira com os quadros do loop, lado a lado
    for (const base of [...new Set(arqs.map((f) => f.replace(/-q\d+\.png$/, "")))]) {
      const quadros = await Promise.all(Array.from({ length: QUADROS }, (_, q) => recorte(`${base}-q${q}.png`).png().toBuffer()));
      const { width: w } = await sharp(quadros[0]).metadata();
      await sharp(quadros[0]).webp({ quality: 82, alphaQuality: 90, effort: 6 }).toFile(join(DEST, "agentes", `${base}.webp`));
      await sharp({ create: { width: w * QUADROS, height: 160, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
        .composite(quadros.map((input, q) => ({ input, left: q * w, top: 0 })))
        .webp({ quality: 76, alphaQuality: 85, effort: 6 }).toFile(join(DEST, "agentes", `${base}-anim.webp`));
    }
  }
}
if (so.includes("retratos")) {
  mkdirSync(join(DEST, "retratos"), { recursive: true });
  renderAgentes(join(TMP, "retratos"), 256, true);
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
if (so.includes("piscina")) {
  // Piscina ao vivo: a mesma Arena do mapa, recortada na piscina, de dia e de noite (como a maquete).
  // Fundo, quadros da água (recorte do tanque), colunas (recortes com profundidade) e a camada da frente.
  mkdirSync(join(DEST, "piscina"), { recursive: true });
  const fs = await import("node:fs");
  let json;
  for (const periodo of ["dia", "noite"]) {
    const suf = periodo === "dia" ? "" : "-noite";
    const P = join(TMP, `piscina${suf}`);
    execFileSync(BLENDER, ["-b", "-P", "arte/piscina.py", "--", P, "4"], { stdio: "inherit", env: { ...process.env, PERIODO: periodo } });
    const info = JSON.parse(fs.readFileSync(join(P, "piscina.json"), "utf8"));
    const K = info.escala;
    await sharp(join(P, "piscina-quadro0.png")).webp({ quality: 80, alphaQuality: 90, effort: 6 }).toFile(join(DEST, "piscina", `fundo${suf}.webp`));
    const [ax0, ay0, ax1, ay1] = info.agua;
    for (let q = 0; q < info.quadros; q++) {
      await sharp(join(P, `piscina-quadro${q}.png`)).extract({ left: ax0 * K, top: ay0 * K, width: (ax1 - ax0) * K, height: (ay1 - ay0) * K })
        .webp({ quality: 76, alphaQuality: 90, effort: 6 }).toFile(join(DEST, "piscina", `agua${q}${suf}.webp`));
    }
    await sharp(join(P, "piscina-frente.png")).webp({ quality: 82, alphaQuality: 90, effort: 6 }).toFile(join(DEST, "piscina", `frente${suf}.webp`));
    const colunas = [];
    for (const [i, c] of info.colunas.entries()) {
      const [x0, y0, x1, y1] = c.caixa;
      await sharp(join(P, "piscina-colunas.png")).extract({ left: x0 * K, top: Math.max(0, y0) * K, width: (x1 - x0) * K, height: (y1 - Math.max(0, y0)) * K })
        .webp({ quality: 82, alphaQuality: 90, effort: 6 }).toFile(join(DEST, "piscina", `coluna${i}${suf}.webp`));
      colunas.push({ src: `/arte/piscina/coluna${i}.webp`, dx: x0, dy: Math.max(0, y0), w: x1 - x0, h: y1 - Math.max(0, y0), chave: c.x + c.y });
    }
    // cópias em 2x para o celular: o navegador só decodifica, sem redimensionar
    for (const n of ["fundo", "frente", ...Array.from({ length: info.quadros }, (_, q) => `agua${q}`)]) {
      const arq = join(DEST, "piscina", `${n}${suf}.webp`);
      const m = await sharp(arq).metadata();
      await sharp(arq).resize(Math.round(m.width / 2), Math.round(m.height / 2), { kernel: "lanczos3" }).webp({ quality: 80, alphaQuality: 90, effort: 6 }).toFile(join(DEST, "piscina", `${n}-2x${suf}.webp`));
    }
    json ??= { escala: K, agua: { x: ax0, y: ay0, w: ax1 - ax0, h: ay1 - ay0 }, quadros: info.quadros, frente: "/arte/piscina/frente.webp", colunas, periodos: ["dia", "noite"] };
  }
  fs.writeFileSync(join(DEST, "piscina", "piscina.json"), JSON.stringify(json, null, 1));
}
console.log("arte pronta em", DEST);

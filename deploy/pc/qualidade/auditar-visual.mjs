// Uso: rode deploy\pc\vitrine.ps1 e depois: node deploy/pc/qualidade/auditar-visual.mjs [pasta-dos-prints]
// Auditoria visual da vitrine (dados inventados): 14 telas × PC/celular × claro/escuro.
import { createRequire } from "node:module";
import { writeFileSync, mkdirSync } from "node:fs";
const require = createRequire("C:/central-arena/workers/nextfit/package.json");
const { chromium } = require("playwright");
const AXE = process.env.AXE_PATH; // caminho do axe.min.js (npm install axe-core numa pasta à parte)
if (!AXE) throw new Error("Defina AXE_PATH com o caminho do axe.min.js.");
const BASE = process.env.BASE || "http://127.0.0.1:8090";
const PASTA = process.argv[2] || "C:/CentralArena/prints/visual/antes";
const SO = process.env.SO?.split(",");
mkdirSync(PASTA, { recursive: true });
const TELAS = (SO ?? ["arena","missoes","piscina","mensalidades","acessos","estoque","recados","conteudo","progresso","agentes","diario","lei","base","conta"]);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const relatorio = [];
for (const [disp, vp] of [["pc", { width: 1366, height: 800 }], ["celular", { width: 390, height: 844 }]]) {
  for (const tema of ["claro", "escuro"]) {
    const ctx = await browser.newContext({ viewport: vp, colorScheme: tema === "claro" ? "light" : "dark", deviceScaleFactor: 1, isMobile: disp === "celular", hasTouch: disp === "celular" });
    const page = await ctx.newPage();
    let consoleErros = [];
    page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") consoleErros.push(`${m.type()}: ${m.text().slice(0, 200)}`); });
    page.on("pageerror", (e) => consoleErros.push(`pageerror: ${e.message.slice(0, 200)}`));
    page.on("response", (r) => { if (r.status() >= 400 && !r.url().includes("/auth/eu")) consoleErros.push(`http ${r.status()} ${r.url().replace(BASE, "")}`); });
    await page.goto(BASE + "/");
    await page.waitForTimeout(800);
    if (await page.locator('input[type="email"]').count()) {
      await page.fill('input[type="email"]', "dono@vitrine.local");
      await page.fill('input[type="password"]', "vitrine-arena");
      await page.keyboard.press("Enter");
      await page.waitForTimeout(1500);
      if (await page.locator('input[type="email"]').count()) throw new Error("Não entrou na vitrine: rode deploy\\pc\\vitrine.ps1 de novo (os testes apagam os dados dela).");
    }
    if (disp === "pc" && tema === "claro") {
      // tela de entrar também (num contexto limpo)
    }
    for (const t of TELAS) {
      consoleErros = [];
      await page.goto(`${BASE}/#${t}`);
      await page.waitForTimeout(2200);
      await page.addScriptTag({ path: AXE });
      const axe = await page.evaluate(async () => {
        const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }, resultTypes: ["violations"] });
        return r.violations.map((v) => ({ id: v.id, impacto: v.impact, n: v.nodes.length, ex: v.nodes.slice(0, 3).map((x) => x.target.join(" ") + " | " + (x.failureSummary || "").split("\n")[1]?.slice(0, 140)) }));
      });
      const layout = await page.evaluate(() => {
        const larg = document.documentElement.scrollWidth > window.innerWidth + 1;
        const cortados = [...document.querySelectorAll("h1,h2,h3,button,a,.chip,.etiqueta,td,th,label")].filter((e) => !e.closest(".sr-only") && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflow !== "visible" && getComputedStyle(e).textOverflow !== "ellipsis").slice(0, 5).map((e) => e.tagName + ":" + (e.textContent || "").trim().slice(0, 40));
        const sobrepostos = [];
        return { rolagemHorizontal: larg, larguraPagina: document.documentElement.scrollWidth, cortados, sobrepostos };
      });
      await page.screenshot({ path: `${PASTA}/${t}-${disp}-${tema}.png`, fullPage: true });
      relatorio.push({ tela: t, disp, tema, console: [...new Set(consoleErros)], axe, layout });
    }
    await ctx.close();
  }
}
// tela de entrar
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
const p = await ctx.newPage();
await p.goto(BASE + "/"); await p.waitForTimeout(1500);
await p.screenshot({ path: `${PASTA}/entrar-celular.png` });
await p.addScriptTag({ path: AXE });
relatorio.push({ tela: "entrar", disp: "celular", tema: "auto", axe: await p.evaluate(async () => (await window.axe.run()).violations.map((v) => ({ id: v.id, n: v.nodes.length }))) });
await browser.close();
writeFileSync(`${PASTA}/auditoria.json`, JSON.stringify(relatorio, null, 1));
const prob = relatorio.filter((r) => r.console?.length || r.axe?.length || r.layout?.rolagemHorizontal || r.layout?.cortados?.length);
for (const r of prob) console.log(`${r.tela}/${r.disp}/${r.tema}: console=${r.console?.length ?? 0} axe=${(r.axe ?? []).map((a) => a.id + "×" + a.n).join(",")} rolagem=${r.layout?.rolagemHorizontal ?? "-"} cortados=${(r.layout?.cortados ?? []).join("; ")}`);
console.log(`telas com problema: ${prob.length} de ${relatorio.length}`);

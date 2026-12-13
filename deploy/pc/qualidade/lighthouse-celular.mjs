// Uso: rode deploy\pc\vitrine.ps1 e depois: node deploy/pc/qualidade/lighthouse-celular.mjs (SO=tela1,tela2 para poucas telas)
// Lighthouse (celular) nas telas da vitrine, com a sessão de teste.
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { readFileSync, mkdirSync } from "node:fs";
const require = createRequire("C:/central-arena/workers/nextfit/package.json");
const { chromium } = require("playwright");
const BASE = "http://127.0.0.1:8090";
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const ctx = await b.newContext(); const p = await ctx.newPage();
await p.goto(BASE + "/"); await p.fill('input[type="email"]', "dono@vitrine.local"); await p.fill('input[type="password"]', "vitrine-arena"); await p.keyboard.press("Enter"); await p.waitForSelector("nav.lateral, nav.barra-celular", { state: "attached", timeout: 10000 }).catch(() => { throw new Error("Não entrou na vitrine: rode deploy\\pc\\vitrine.ps1 de novo (os testes apagam os dados dela)."); });
const cookie = (await ctx.cookies()).map((c) => `${c.name}=${c.value}`).join("; ");
await b.close();
const out = "C:/CentralArena/prints/visual/lighthouse"; mkdirSync(out, { recursive: true });
const LH = process.env.LIGHTHOUSE_CLI; // caminho do lighthouse/cli/index.js (npm install lighthouse numa pasta à parte)
if (!LH) throw new Error("Defina LIGHTHOUSE_CLI.");
const telas = (process.env.SO ?? "arena,painel,missoes,piscina,mensalidades,acessos,estoque,recados,conteudo,progresso,agentes,diario,lei,base,conta").split(",");
for (const t of telas) {
  const arq = `${out}/${t}.json`;
  try {
    execFileSync(process.execPath, [LH, `${BASE}/#${t}`, "--quiet", "--output=json", `--output-path=${arq}`, "--only-categories=performance,accessibility",
      `--extra-headers=${JSON.stringify({ Cookie: cookie })}`, "--chrome-flags=--headless=new", "--form-factor=mobile"], { env: { ...process.env, CHROME_PATH: "C:/Program Files/Google/Chrome/Application/chrome.exe" }, stdio: "ignore", timeout: 180000 });
  } catch {}
  try {
    const r = JSON.parse(readFileSync(arq, "utf8"));
    const falhas = Object.values(r.audits).filter((a) => a.score !== null && a.score < 1 && r.categories.accessibility.auditRefs.some((x) => x.id === a.id && x.weight > 0)).map((a) => a.id);
    console.log(`${t}: desempenho ${Math.round(r.categories.performance.score * 100)} · acessibilidade ${Math.round(r.categories.accessibility.score * 100)} ${falhas.join(",")} · LCP ${r.audits["largest-contentful-paint"].displayValue} · TBT ${r.audits["total-blocking-time"].displayValue}`);
  } catch (e) { console.log(`${t}: falhou ${e.message}`); }
}

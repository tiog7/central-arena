// Modo PC sem Docker: faz o papel do nginx. Serve o app (apps/web/dist) e repassa /api/ para a API.
// Só escuta neste PC (127.0.0.1:8080). Sem dependências: só o Node.
import http from "node:http";
import { createReadStream, readFileSync, statSync } from "node:fs";
import { brotliCompressSync, gzipSync, constants as zc } from "node:zlib";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = resolve(fileURLToPath(new URL("../../apps/web/dist", import.meta.url)));
const PORTA = Number(process.env.PORTA_WEB ?? 8080);
const HOST_WEB = process.env.HOST_WEB ?? "127.0.0.1";
const API = { host: "127.0.0.1", port: Number(process.env.PORT ?? 3001) };

const TIPOS = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json", ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
  ".ico": "image/x-icon", ".woff2": "font/woff2", ".woff": "font/woff", ".txt": "text/plain; charset=utf-8",
  ".mp3": "audio/mpeg", ".mp4": "video/mp4", ".vtt": "text/vtt",
};

// Texto (JS, CSS, HTML, SVG, JSON) sai comprimido: brotli ou gzip, guardado em memória até o arquivo mudar.
const COMPRIMIVEL = new Set([".html", ".js", ".mjs", ".css", ".json", ".webmanifest", ".svg", ".txt", ".vtt"]);
const cacheComprimido = new Map();
function comprimido(caminho, st, tipo) {
  const chave = `${caminho}|${st.mtimeMs}|${tipo}`;
  let b = cacheComprimido.get(chave);
  if (!b) {
    const bruto = readFileSync(caminho);
    b = tipo === "br" ? brotliCompressSync(bruto, { params: { [zc.BROTLI_PARAM_QUALITY]: 9 } }) : gzipSync(bruto, { level: 9 });
    if (cacheComprimido.size > 200) cacheComprimido.clear();
    cacheComprimido.set(chave, b);
  }
  return b;
}

function arquivo(caminho) {
  try { const s = statSync(caminho); return s.isFile() ? s : null; } catch { return null; }
}

function servirEstatico(req, res) {
  const url = new URL(req.url, "http://x");
  let rel;
  try { rel = decodeURIComponent(url.pathname); } catch { res.writeHead(400).end(); return; }
  let caminho = normalize(join(RAIZ, rel));
  if (caminho !== RAIZ && !caminho.startsWith(RAIZ + sep)) { res.writeHead(403).end(); return; }
  let st = arquivo(caminho);
  if (!st) { caminho = join(RAIZ, "index.html"); st = arquivo(caminho); }
  if (!st) { res.writeHead(503, { "content-type": "text/plain; charset=utf-8" }).end("App ainda não foi montado (pnpm --filter @arena/web build)."); return; }
  const cab = { "content-type": TIPOS[extname(caminho).toLowerCase()] ?? "application/octet-stream", "content-length": st.size,
    "x-content-type-options": "nosniff", "referrer-policy": "same-origin" };
  if (rel === "/sw.js" || caminho.endsWith("index.html")) cab["cache-control"] = "no-cache";
  else if (rel.startsWith("/assets/")) cab["cache-control"] = "public, max-age=31536000, immutable";
  else if (rel.startsWith("/arte/")) cab["cache-control"] = "public, max-age=86400";
  const aceita = String(req.headers["accept-encoding"] ?? "");
  const tipo = COMPRIMIVEL.has(extname(caminho).toLowerCase()) && st.size > 1024 ? (/\bbr\b/.test(aceita) ? "br" : /\bgzip\b/.test(aceita) ? "gzip" : null) : null;
  if (tipo) {
    const corpo = comprimido(caminho, st, tipo);
    res.writeHead(200, { ...cab, "content-encoding": tipo, "content-length": corpo.length, vary: "Accept-Encoding" });
    res.end(req.method === "HEAD" ? undefined : corpo);
    return;
  }
  res.writeHead(200, cab);
  if (req.method === "HEAD") { res.end(); return; }
  createReadStream(caminho).pipe(res);
}

function repassarApi(req, res) {
  const cab = { ...req.headers, "x-forwarded-for": req.socket.remoteAddress ?? "", "x-forwarded-proto": req.headers["x-forwarded-proto"] ?? "http" };
  const ida = http.request({ ...API, method: req.method, path: req.url.slice(4) || "/", headers: cab }, (volta) => {
    res.writeHead(volta.statusCode ?? 502, volta.headers);
    res.flushHeaders(); // tempo real: cada aviso passa na hora
    volta.pipe(res);
  });
  ida.on("error", () => { if (!res.headersSent) res.writeHead(502, { "content-type": "application/json" }); res.end('{"erro":"API fora do ar"}'); });
  req.pipe(ida);
  res.on("close", () => ida.destroy());
}

const servidor = http.createServer((req, res) => {
  if (req.url === "/api" || req.url.startsWith("/api/")) repassarApi(req, res);
  else if (req.method === "GET" || req.method === "HEAD") servirEstatico(req, res);
  else res.writeHead(405).end();
});
servidor.requestTimeout = 0; // vídeos grandes e o canal de tempo real
servidor.headersTimeout = 60_000;
servidor.listen(PORTA, HOST_WEB, () => console.log(`app em http://${HOST_WEB}:${PORTA} (arquivos: ${RAIZ})`));
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => servidor.close(() => process.exit(0)));

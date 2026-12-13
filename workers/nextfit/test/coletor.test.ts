import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { BrowserContext } from "playwright";
import { Coletor, LimiteNextFit, LoginManual } from "../src/coletor";
import type { Rota } from "../src/config";

/**
 * Simula o Next Fit dentro do navegador do teste: nenhuma conexão real é feita.
 * A tela de lista pede a página 1 da API, tem um botão "Próxima página" e tenta um POST (que deve ser bloqueado).
 */
const ROTA: Rota = { fonte: "estoque", pagina: "/produtos", resposta: /api\.nextfit\.com\.br\/api\/Produto\/Listar/, maxPaginas: 5, intervaloMin: 30 };

type Estado = { logado: boolean; posts: number; paginasServidas: number[]; filtrosServidos: string[] };
const novoEstado = (logado: boolean): Estado => ({ logado, posts: 0, paginasServidas: [], filtrosServidos: [] });

function simularNextFit(estado: Estado) {
  return async (ctx: BrowserContext) => {
    // Qualquer endereço não simulado é bloqueado: o teste nunca sai para a internet.
    await ctx.route("**/*", (route) => route.abort());
    await ctx.route(/app\.nextfit\.com\.br/, async (route) => {
      const url = new URL(route.request().url());
      if (route.request().method() === "POST" && url.pathname === "/login") { estado.logado = true; return route.fulfill({ contentType: "text/html; charset=utf-8", body: "<p>Início</p>" }); }
      if (!estado.logado) {
        return route.fulfill({ contentType: "text/html; charset=utf-8", body: `<form method="post" action="/login"><input type="email" name="email"><input type="password" name="senha"><button>Entrar</button></form>` });
      }
      if (url.pathname === "/produtos") {
        return route.fulfill({ contentType: "text/html; charset=utf-8", body: `<!doctype html><body>
          <button id="prox" aria-label="Próxima página">></button>
          <script>
            let p = 1;
            const carregar = () => fetch('https://api.nextfit.com.br/api/Produto/Listar?page=' + p).then(r => r.json()).then(j => { if (!j.temMais) document.getElementById('prox').disabled = true; });
            carregar();
            fetch('https://api.nextfit.com.br/api/Produto/Excluir', { method: 'POST' }).catch(() => {});
            document.getElementById('prox').onclick = () => { p++; carregar(); };
          </script></body>` });
      }
      if (url.pathname === "/relatorio/acessos") {
        return route.fulfill({ contentType: "text/html; charset=utf-8", body: `<!doctype html><body>
          <label for="ini">Data inicial</label><input id="ini" value="01/12/2026 00:00">
          <button id="apl">Aplicar</button>
          <script>
            const carregar = () => fetch('https://api.nextfit.com.br/api/v2/RelCliente/RecuperarAcessosContrato?ini=' + encodeURIComponent(document.getElementById('ini').value));
            carregar();
            document.getElementById('apl').onclick = carregar;
          </script></body>` });
      }
      return route.fulfill({ contentType: "text/html; charset=utf-8", body: "<p>Início</p>" });
    });
    await ctx.route(/api\.nextfit\.com\.br/, async (route) => {
      const req = route.request();
      if (req.method() !== "GET") { estado.posts++; return route.fulfill({ status: 200, body: "{}" }); }
      const u = new URL(req.url());
      if (u.pathname.includes("RecuperarAcessosContrato")) {
        estado.filtrosServidos.push(u.searchParams.get("ini") ?? "");
        return route.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ Content: [{ Id: u.searchParams.get("ini") }] }) });
      }
      const p = Number(u.searchParams.get("page"));
      estado.paginasServidas.push(p);
      return route.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ Content: [{ Id: `p${p}`, Descricao: `Produto ${p}`, QuantidadeEstoque: p }], temMais: p < 3 }) });
    });
  };
}

let pasta = "";
afterEach(async () => { if (pasta) await rm(pasta, { recursive: true, force: true }); });

describe("coletor (Next Fit simulado)", () => {
  it("entra quando a sessão expirou, segue a paginação e bloqueia tudo que não é consulta", async () => {
    pasta = await mkdtemp(join(tmpdir(), "sessao-"));
    const estado = novoEstado(false);
    const c = new Coletor({ pastaSessao: pasta, usuario: "robo@exemplo.com", senha: "senha-exemplo", preparar: simularNextFit(estado), log: () => {} });
    try {
      const respostas = await c.ler(ROTA);
      expect(estado.logado).toBe(true);
      expect(estado.paginasServidas).toEqual([1, 2, 3]);
      expect(respostas).toHaveLength(3);
      expect(estado.posts).toBe(0);
    } finally {
      await c.fechar();
    }
  }, 60_000);

  it("avisa quando a tela não traz os dados esperados", async () => {
    pasta = await mkdtemp(join(tmpdir(), "sessao-"));
    const estado = novoEstado(true);
    const c = new Coletor({ pastaSessao: pasta, preparar: simularNextFit(estado), log: () => {} });
    try {
      await expect(c.ler({ ...ROTA, pagina: "/outra-tela" })).rejects.toThrow("não carregou os dados esperados");
    } finally {
      await c.fechar();
    }
  }, 60_000);

  it("explica quando a sessão expirou e não há senha configurada", async () => {
    pasta = await mkdtemp(join(tmpdir(), "sessao-"));
    const estado = novoEstado(false);
    const c = new Coletor({ pastaSessao: pasta, preparar: simularNextFit(estado), log: () => {} });
    try {
      await expect(c.ler(ROTA)).rejects.toThrow("NEXTFIT_USUARIO");
    } finally {
      await c.fechar();
    }
  }, 60_000);

  it("tela de login com verificação de robô: não preenche nada e pede o login à mão", async () => {
    pasta = await mkdtemp(join(tmpdir(), "sessao-"));
    let preencheu = false;
    const c = new Coletor({
      pastaSessao: pasta, usuario: "robo@exemplo.com", senha: "senha-exemplo", log: () => {},
      preparar: async (ctx) => {
        await ctx.route("**/*", (route) => route.abort());
        await ctx.route(/app\.nextfit\.com\.br/, (route) => {
          const url = new URL(route.request().url());
          if (route.request().method() !== "GET") { preencheu = true; return route.fulfill({ body: "" }); }
          if (url.pathname === "/inicio") return route.fulfill({ status: 302, headers: { location: "https://app.nextfit.com.br/login" } });
          // Igual ao Next Fit real: primeiro só o e-mail, com a verificação da Cloudflare.
          return route.fulfill({ contentType: "text/html; charset=utf-8", body: `<form method="post"><input type="email" name="email"><div class="cf-turnstile">Verificando...</div><button disabled>Continuar</button></form>` });
        });
      },
    });
    try {
      await expect(c.ler(ROTA)).rejects.toThrow(LoginManual);
      expect(preencheu).toBe(false);
    } finally {
      await c.fechar();
    }
  }, 60_000);

  it("tempo real: repete a consulta GET da tela sem abrir a tela, com o mesmo cabeçalho, e nada além de GET sai", async () => {
    pasta = await mkdtemp(join(tmpdir(), "sessao-"));
    const estado = novoEstado(true);
    const autorizacoes: string[] = [];
    let telasAbertas = 0;
    let responder429 = false;
    const c = new Coletor({
      pastaSessao: pasta, log: () => {},
      preparar: async (ctx) => {
        await simularNextFit(estado)(ctx);
        // A tela de produtos manda um cabeçalho de sessão, como o Next Fit real.
        await ctx.route(/app\.nextfit\.com\.br\/produtos/, (route) => {
          telasAbertas++;
          return route.fulfill({ contentType: "text/html; charset=utf-8", body: `<!doctype html><body><script>
            fetch('https://api.nextfit.com.br/api/Produto/Listar?page=1', { headers: { Authorization: 'Bearer exemplo' } });
          </script></body>` });
        });
        await ctx.route(/api\.nextfit\.com\.br\/api\/Produto\/Listar/, (route) => {
          const req = route.request();
          if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization" } });
          autorizacoes.push(req.headers()["authorization"] ?? "");
          if (responder429) return route.fulfill({ status: 429, headers: { "access-control-allow-origin": "*" }, body: "" });
          return route.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ Content: [{ Id: "p1", Descricao: "Produto", QuantidadeEstoque: autorizacoes.length }] }) });
        });
      },
    });
    try {
      expect(await c.consultar(ROTA)).toBeNull(); // sem modelo ainda: precisa ler a tela
      await c.ler(ROTA);
      expect(telasAbertas).toBe(1);
      const r1 = await c.consultar(ROTA);
      const r2 = await c.consultar(ROTA);
      expect(telasAbertas).toBe(1); // as consultas não abriram a tela de novo
      expect(r1).toEqual([{ Content: [{ Id: "p1", Descricao: "Produto", QuantidadeEstoque: 2 }] }]);
      expect(r2).toEqual([{ Content: [{ Id: "p1", Descricao: "Produto", QuantidadeEstoque: 3 }] }]);
      expect(autorizacoes).toEqual(["Bearer exemplo", "Bearer exemplo", "Bearer exemplo"]);
      // A aba de consulta também bloqueia escrita.
      const aba = (c as unknown as { aba: import("playwright").Page }).aba;
      const metodos = ["POST", "PUT", "PATCH", "DELETE"];
      const resultados = await aba.evaluate((ms) => Promise.all(ms.map((m) => fetch("https://api.nextfit.com.br/api/Produto/Excluir", { method: m }).then(() => "passou", () => "bloqueado"))), metodos);
      expect(resultados).toEqual(["bloqueado", "bloqueado", "bloqueado", "bloqueado"]);
      expect(estado.posts).toBe(0);
      responder429 = true;
      await expect(c.consultar(ROTA)).rejects.toThrow(LimiteNextFit);
    } finally {
      await c.fechar();
    }
  }, 60_000);

  it("aplica o filtro de data e descarta a leitura do período padrão", async () => {
    pasta = await mkdtemp(join(tmpdir(), "sessao-"));
    const estado = novoEstado(true);
    const c = new Coletor({ pastaSessao: pasta, preparar: simularNextFit(estado), log: () => {} });
    try {
      const respostas = await c.ler({ fonte: "acessos", pagina: "/relatorio/acessos", resposta: /RecuperarAcessosContrato/, maxPaginas: 1, intervaloMin: 4, filtros: () => [{ rotulo: "Data inicial", valor: "12/12/2026 00:00" }] });
      expect(estado.filtrosServidos).toEqual(["01/12/2026 00:00", "12/12/2026 00:00"]);
      expect(respostas).toEqual([{ Content: [{ Id: "12/12/2026 00:00" }] }]);
    } finally {
      await c.fechar();
    }
  }, 60_000);

  it("avisa quando o campo de filtro sumiu", async () => {
    pasta = await mkdtemp(join(tmpdir(), "sessao-"));
    const c = new Coletor({ pastaSessao: pasta, preparar: simularNextFit(novoEstado(true)), log: () => {} });
    try {
      await expect(c.ler({ fonte: "acessos", pagina: "/relatorio/acessos", resposta: /RecuperarAcessosContrato/, maxPaginas: 1, intervaloMin: 4, filtros: () => [{ rotulo: "Data de início", valor: "x" }] })).rejects.toThrow('campo de filtro "Data de início"');
    } finally {
      await c.fechar();
    }
  }, 60_000);
});

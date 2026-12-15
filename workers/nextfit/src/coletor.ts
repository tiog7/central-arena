import { mkdir, writeFile } from "node:fs/promises";
import { chromium, type BrowserContext, type Page } from "playwright";
import { INTERVALOS, NEXTFIT_APP, SELETORES, dataBr, type Fonte, type Rota } from "./config";
import { forma } from "./normalizar";

/** A sessão acabou e o Next Fit pede login com verificação: precisa de uma pessoa (entrar-nextfit.cmd). */
export class LoginManual extends Error {
  constructor() {
    super("Next Fit pediu login com verificação: o Fabiano precisa entrar uma vez à mão (deploy\\pc\\entrar-nextfit.cmd).");
    this.name = "LoginManual";
  }
}

/** O Next Fit pediu calma (HTTP 429): o agente passa a ler mais devagar. */
export class LimiteNextFit extends Error {
  constructor() { super("O Next Fit pediu para ir mais devagar (HTTP 429)."); this.name = "LimiteNextFit"; }
}

/** Uma consulta GET que a própria tela do Next Fit fez, guardada para ser repetida sem abrir a tela de novo. */
interface Pedido { url: string; headers: Record<string, string> }
interface Modelo { pedidos: Pedido[]; em: number; dia: string }

/** Cabeçalhos que o navegador põe sozinho (ou que não podem ser repetidos num fetch). */
const CABECALHO_DO_NAVEGADOR = /^(cookie|host|content-length|connection|origin|referer|user-agent|accept-encoding|sec-.*|:.*)$/i;

/**
 * Abre o Next Fit num navegador sem janela, com a sessão salva em disco,
 * e captura o JSON que as próprias telas carregam. Só leitura:
 * depois do login, qualquer pedido ao Next Fit que não seja de consulta (GET) é bloqueado.
 */
export class Coletor {
  private ctx?: BrowserContext;
  /** Aba logada que fica aberta para repetir as consultas (uma só, para ser leve com o Next Fit). */
  private aba?: Page;
  private modelos = new Map<Fonte, Modelo>();

  constructor(private opts: { pastaSessao: string; usuario?: string; senha?: string; calibrar?: boolean; pastaAmostras?: string; log?: (m: string) => void; preparar?: (ctx: BrowserContext) => Promise<void> }) {}

  private log(m: string) { (this.opts.log ?? console.log)(`[nextfit] ${m}`); }

  async abrir() {
    if (this.ctx) return;
    this.ctx = await chromium.launchPersistentContext(this.opts.pastaSessao, {
      // NEXTFIT_VER=1 mostra a janela do Chrome (só para diagnóstico; o padrão é sem janela).
      headless: process.env.NEXTFIT_VER !== "1",
      executablePath: process.env.CHROME_PATH || undefined,
      locale: "pt-BR",
      timezoneId: "America/Sao_Paulo",
      viewport: { width: 1400, height: 900 },
    });
    await this.opts.preparar?.(this.ctx);
  }

  /**
   * Diagnóstico (NEXTFIT_DIAGNOSTICO=pasta): guarda só NESTE PC a URL, o título, um print e os caminhos da API
   * que a tela pediu. O print pode ter dados de alunos: a pasta nunca vai para o GitHub nem para relatórios.
   */
  private async diagnosticar(page: Page, nome: string, apis: string[]) {
    const pasta = process.env.NEXTFIT_DIAGNOSTICO;
    if (!pasta) return;
    await mkdir(pasta, { recursive: true }).catch(() => {});
    const carimbo = new Date().toISOString().replace(/[:.]/g, "-");
    await page.screenshot({ path: `${pasta}/${carimbo}-${nome}.png`, fullPage: true }).catch(() => {});
    const info = { url: page.url().split("?")[0], titulo: await page.title().catch(() => ""), apis: [...new Set(apis)] };
    await writeFile(`${pasta}/${carimbo}-${nome}.json`, JSON.stringify(info, null, 2)).catch(() => {});
    this.log(`diagnóstico de ${nome}: ${info.url} (${info.apis.length} chamadas de API)`);
  }

  async fechar() {
    await this.ctx?.close().catch(() => {});
    this.ctx = undefined;
    this.aba = undefined;
  }

  /** Tem uma consulta guardada e ainda válida para esta fonte? */
  temModelo(fonte: Fonte, agora = new Date()) {
    const m = this.modelos.get(fonte);
    return !!m && agora.getTime() - m.em < INTERVALOS.telaCadaMin * 60_000 && m.dia === dataBr(agora);
  }

  /** Bloqueia, na página, tudo que não for consulta (GET, e o OPTIONS que o navegador manda antes dela) ao Next Fit. */
  private async soLeitura(page: Page) {
    await page.route(/nextfit\.com\.br\/api\//i, (route) =>
      /^(GET|HEAD|OPTIONS)$/.test(route.request().method()) ? route.fallback() : route.abort("blockedbyclient"), // OPTIONS = consulta prévia do navegador (CORS), não muda nada
    );
  }

  private async abaDeConsulta(): Promise<Page> {
    if (this.aba && !this.aba.isClosed()) return this.aba;
    await this.abrir();
    const aba = await this.ctx!.newPage();
    await this.soLeitura(aba); // aqui nem o login é feito: esta aba só consulta
    await aba.goto(`${NEXTFIT_APP}/inicio`, { waitUntil: "domcontentloaded" });
    await aba.waitForURL(/\/login/i, { timeout: 3_000 }).catch(() => {});
    if (/\/login/i.test(new URL(aba.url()).pathname)) { await aba.close().catch(() => {}); throw new LoginManual(); }
    this.aba = aba;
    return aba;
  }

  /**
   * Repete, de dentro da aba logada, as mesmas consultas GET que a tela fez na última leitura.
   * É muito mais leve que abrir a tela. Devolve null quando precisa ler a tela de novo (sem modelo, modelo velho,
   * outro dia, sessão recusada ou resposta estranha). Nunca faz outro método além de GET.
   */
  async consultar(rota: Rota): Promise<unknown[] | null> {
    if (rota.semConsulta || !this.temModelo(rota.fonte)) return null;
    const m = this.modelos.get(rota.fonte)!;
    const aba = await this.abaDeConsulta();
    const res = await aba.evaluate(async (pedidos) => {
      const out: { status: number; corpo: unknown }[] = [];
      for (const p of pedidos) {
        // Igual ao pedido da tela: o cabeçalho de sessão vai junto; se a rede falhar, status 0 (volta a ler a tela).
        const r = await fetch(p.url, { method: "GET", headers: p.headers }).catch(() => null);
        out.push({ status: r ? r.status : 0, corpo: r && r.ok ? await r.json().catch(() => null) : null });
        if (!r || !r.ok) break;
      }
      return out;
    }, m.pedidos);
    if (res.some((r) => r.status === 429)) throw new LimiteNextFit();
    if (res.length !== m.pedidos.length || res.some((r) => r.status === 0 || r.status >= 400 || r.corpo === null)) {
      this.modelos.delete(rota.fonte); // a tela é lida de novo (e confere o login)
      return null;
    }
    return res.map((r, i) => (rota.marcarUrl ? { url: m.pedidos[i]!.url, corpo: r.corpo } : r.corpo));
  }

  private async garantirLogin(page: Page) {
    await page.goto(`${NEXTFIT_APP}/inicio`, { waitUntil: "domcontentloaded" });
    await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
    // O Next Fit redireciona para /login quando a sessão acaba (às vezes depois do networkidle).
    await page.waitForURL(/\/login/i, { timeout: 3_000 }).catch(() => {});
    const senha = page.locator(SELETORES.campoSenha).first();
    const naTelaDeLogin = /\/login/i.test(new URL(page.url()).pathname);
    const senhaVisivel = await senha.isVisible().catch(() => false);
    if (!naTelaDeLogin && !senhaVisivel) return;
    // Tela de login com verificação de robô (Cloudflare/captcha) ou em duas etapas: nunca tentamos passar por ela.
    // O Fabiano entra uma vez à mão (deploy\pc\entrar-nextfit.cmd) e o robô reaproveita a sessão salva.
    const verificacao = await page.locator(SELETORES.verificacao).first().isVisible().catch(() => false);
    if (verificacao || !senhaVisivel) throw new LoginManual();
    if (!this.opts.usuario || !this.opts.senha) throw new Error("Sessão do Next Fit expirou e NEXTFIT_USUARIO/NEXTFIT_SENHA não estão definidos.");
    this.log("sessão expirada, entrando de novo");
    await page.locator(SELETORES.campoEmail).first().fill(this.opts.usuario);
    await senha.fill(this.opts.senha);
    await senha.press("Enter");
    await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => {});
    if (await page.locator(SELETORES.campoSenha).first().isVisible().catch(() => false)) {
      throw new Error("Login no Next Fit recusado. Confira usuário e senha (ou se pediu verificação extra).");
    }
  }

  /** Lê uma tela e devolve todas as respostas JSON que casam com a rota, seguindo a paginação. */
  async ler(rota: Rota): Promise<unknown[]> {
    await this.abrir();
    const page = await this.ctx!.newPage();
    const apis: string[] = [];
    // Calibração: o "filter" da consulta diz o período pedido (sem dados de alunos); fica só no PC.
    if (this.opts.calibrar) page.on("request", (req) => { const u = new URL(req.url()); if (rota.resposta.test(req.url()) && u.searchParams.get("filter")) void writeFile(`${this.opts.pastaAmostras ?? "./amostras"}/${rota.fonte}-filtro.txt`, u.searchParams.get("filter")! + "\n", { flag: "a" }).catch(() => {}); });
    page.on("request", (req) => { const u = req.url(); if (/api\.nextfit\.com\.br/i.test(u)) { const q = new URL(u).searchParams; apis.push(`${req.method()} ${u.split("?")[0]}${[...q.keys()].length ? " ?" + [...new Set(q.keys())].join("&") : ""}`); } });
    try {
      await this.garantirLogin(page);

      // Daqui em diante, só consultas: nada que possa alterar dados no Next Fit sai do navegador.
      await this.soLeitura(page);
      if (rota.ajustarUrl) {
        await page.route(rota.resposta, (route) => {
          if (route.request().method() !== "GET") return route.fallback();
          const u = new URL(route.request().url());
          rota.ajustarUrl!(u, new Date());
          return route.fallback({ url: u.toString() });
        });
      }

      const respostas: unknown[] = [];
      const pedidos: Pedido[] = [];
      const pendentes: Promise<void>[] = [];
      const casa = (resp: import("playwright").Response) => rota.resposta.test(resp.url()) && resp.request().method() === "GET";
      page.on("response", (resp) => {
        if (!casa(resp) || !resp.ok()) return;
        pendentes.push(resp.json().then(async (j) => {
          respostas.push(rota.marcarUrl ? { url: resp.url(), corpo: j } : j);
          const todos = await resp.request().allHeaders().catch(() => ({} as Record<string, string>));
          const u = new URL(resp.url());
          rota.ajustarUrl?.(u, new Date());
          pedidos.push({ url: u.toString(), headers: Object.fromEntries(Object.entries(todos).filter(([k]) => !CABECALHO_DO_NAVEGADOR.test(k))) });
        }, () => { /* não era JSON */ }));
      });

      await page.goto(`${NEXTFIT_APP}${rota.pagina}`, { waitUntil: "domcontentloaded" });
      await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => {});

      const filtros = rota.filtros?.(new Date()) ?? [];
      if (filtros.length) {
        // A tela abre com o período padrão; descarta essa leitura e aplica o período certo.
        await Promise.all(pendentes);
        respostas.length = 0;
        pedidos.length = 0;
        for (const f of filtros) {
          const campo = page.getByLabel(f.rotulo, { exact: true }).first();
          if (!(await campo.isVisible().catch(() => false))) throw new Error(`${rota.fonte}: campo de filtro "${f.rotulo}" não encontrado. O Next Fit pode ter mudado.`);
          await campo.fill(f.valor);
        }
        const chegou = page.waitForResponse(casa, { timeout: 30_000 }).catch(() => null);
        // No Next Fit, uma camada de "arrastar" fica por cima do botão: o clique só muda a tela do robô.
        await page.getByRole("button", { name: SELETORES.aplicar }).first().click({ force: true });
        if (!(await chegou)) throw new Error(`${rota.fonte}: o filtro foi aplicado, mas a lista não recarregou.`);
        await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => {});
      }

      for (let p = 1; p < rota.maxPaginas; p++) {
        const proxima = page.getByRole("button", { name: SELETORES.proximaPagina }).first();
        if (!(await proxima.isVisible().catch(() => false)) || !(await proxima.isEnabled().catch(() => false))) break;
        const chegou = page.waitForResponse(casa, { timeout: 20_000 }).catch(() => null);
        // Uma camada da tela pode ficar por cima do paginador: clique forçado, e sem esperar para sempre.
        if (!(await proxima.click({ force: true, timeout: 10_000 }).then(() => true, () => false))) break;
        if (!(await chegou)) break;
        await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
      }
      await Promise.all(pendentes);

      if (respostas.length === 0) throw new Error(`${rota.fonte}: a tela ${rota.pagina} não carregou os dados esperados. O Next Fit pode ter mudado.`);
      if (pedidos.length) this.modelos.set(rota.fonte, { pedidos, em: Date.now(), dia: dataBr(new Date()) });

      if (this.opts.calibrar) {
        const pasta = this.opts.pastaAmostras ?? "./amostras";
        await mkdir(pasta, { recursive: true });
        // Amostra completa fica só no servidor (contém dados de alunos). No log vai apenas a forma.
        await writeFile(`${pasta}/${rota.fonte}.json`, JSON.stringify(respostas, null, 2));
        this.log(`forma de ${rota.fonte}: ${JSON.stringify(forma(respostas[0]))}`);
      }
      return respostas;
    } catch (e) {
      await this.diagnosticar(page, rota.fonte, apis);
      throw e;
    } finally {
      await page.close().catch(() => {});
    }
  }
}

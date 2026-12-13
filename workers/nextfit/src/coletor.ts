import { mkdir, writeFile } from "node:fs/promises";
import { chromium, type BrowserContext, type Page } from "playwright";
import { NEXTFIT_APP, SELETORES, type Rota } from "./config";
import { forma } from "./normalizar";

/**
 * Abre o Next Fit num navegador sem janela, com a sessão salva em disco,
 * e captura o JSON que as próprias telas carregam. Só leitura:
 * depois do login, qualquer pedido ao Next Fit que não seja de consulta (GET) é bloqueado.
 */
export class Coletor {
  private ctx?: BrowserContext;

  constructor(private opts: { pastaSessao: string; usuario?: string; senha?: string; calibrar?: boolean; pastaAmostras?: string; log?: (m: string) => void; preparar?: (ctx: BrowserContext) => Promise<void> }) {}

  private log(m: string) { (this.opts.log ?? console.log)(`[nextfit] ${m}`); }

  async abrir() {
    if (this.ctx) return;
    this.ctx = await chromium.launchPersistentContext(this.opts.pastaSessao, {
      headless: true,
      executablePath: process.env.CHROME_PATH || undefined,
      locale: "pt-BR",
      timezoneId: "America/Sao_Paulo",
      viewport: { width: 1400, height: 900 },
    });
    await this.opts.preparar?.(this.ctx);
  }

  async fechar() {
    await this.ctx?.close().catch(() => {});
    this.ctx = undefined;
  }

  private async garantirLogin(page: Page) {
    await page.goto(`${NEXTFIT_APP}/inicio`, { waitUntil: "domcontentloaded" });
    await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
    const senha = page.locator(SELETORES.campoSenha).first();
    if (!(await senha.isVisible().catch(() => false))) return;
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
    try {
      await this.garantirLogin(page);

      // Daqui em diante, só consultas: nada que possa alterar dados no Next Fit sai do navegador.
      await page.route(/nextfit\.com\.br\/api\//i, (route) =>
        route.request().method() === "GET" ? route.fallback() : route.abort("blockedbyclient"),
      );

      const respostas: unknown[] = [];
      const pendentes: Promise<void>[] = [];
      const casa = (resp: import("playwright").Response) => rota.resposta.test(resp.url()) && resp.request().method() === "GET";
      page.on("response", (resp) => {
        if (!casa(resp) || !resp.ok()) return;
        pendentes.push(resp.json().then((j) => { respostas.push(j); }, () => { /* não era JSON */ }));
      });

      await page.goto(`${NEXTFIT_APP}${rota.pagina}`, { waitUntil: "domcontentloaded" });
      await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => {});

      const filtros = rota.filtros?.(new Date()) ?? [];
      if (filtros.length) {
        // A tela abre com o período padrão; descarta essa leitura e aplica o período certo.
        await Promise.all(pendentes);
        respostas.length = 0;
        for (const f of filtros) {
          const campo = page.getByLabel(f.rotulo, { exact: true }).first();
          if (!(await campo.isVisible().catch(() => false))) throw new Error(`${rota.fonte}: campo de filtro "${f.rotulo}" não encontrado. O Next Fit pode ter mudado.`);
          await campo.fill(f.valor);
        }
        const chegou = page.waitForResponse(casa, { timeout: 30_000 }).catch(() => null);
        await page.getByRole("button", { name: SELETORES.aplicar }).first().click();
        if (!(await chegou)) throw new Error(`${rota.fonte}: o filtro foi aplicado, mas a lista não recarregou.`);
        await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => {});
      }

      for (let p = 1; p < rota.maxPaginas; p++) {
        const proxima = page.getByRole("button", { name: SELETORES.proximaPagina }).first();
        if (!(await proxima.isVisible().catch(() => false)) || !(await proxima.isEnabled().catch(() => false))) break;
        const chegou = page.waitForResponse(casa, { timeout: 20_000 }).catch(() => null);
        await proxima.click();
        if (!(await chegou)) break;
        await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
      }
      await Promise.all(pendentes);

      if (respostas.length === 0) throw new Error(`${rota.fonte}: a tela ${rota.pagina} não carregou os dados esperados. O Next Fit pode ter mudado.`);

      if (this.opts.calibrar) {
        const pasta = this.opts.pastaAmostras ?? "./amostras";
        await mkdir(pasta, { recursive: true });
        // Amostra completa fica só no servidor (contém dados de alunos). No log vai apenas a forma.
        await writeFile(`${pasta}/${rota.fonte}.json`, JSON.stringify(respostas, null, 2));
        this.log(`forma de ${rota.fonte}: ${JSON.stringify(forma(respostas[0]))}`);
      }
      return respostas;
    } finally {
      await page.close().catch(() => {});
    }
  }
}

import { prisma } from "@arena/db";
import { ROTAS, type Fonte } from "./config";
import { Coletor, LoginManual } from "./coletor";
import { comTentativas, fontesVencidas, proximaLeituraMin } from "./agendador";
import { normalizarAcessos, normalizarAulas, normalizarEstoque, normalizarMensalidades } from "./normalizar";
import { registrarLeitura, salvar } from "./salvar";

const NORMALIZAR: Record<Fonte, (json: unknown) => { itens: any[]; descartados: number; ignorados?: number }> = {
  aulas: normalizarAulas,
  acessos: normalizarAcessos,
  mensalidades: (j) => normalizarMensalidades(j),
  estoque: normalizarEstoque,
};

const coletor = new Coletor({
  pastaSessao: process.env.NEXTFIT_PASTA_SESSAO ?? "./sessao-nextfit",
  usuario: process.env.NEXTFIT_USUARIO,
  senha: process.env.NEXTFIT_SENHA,
  calibrar: process.env.NEXTFIT_CALIBRAR === "1",
});

const ultimaOk: Partial<Record<Fonte, Date>> = {};
/** O Next Fit pediu login com verificação: espera o Fabiano entrar à mão, conferindo de vez em quando. */
let esperandoLogin = false;
const ESPERA_LOGIN_MIN = 10;

/** Faz uma rodada com as fontes que estão no horário (ou todas). Uma fonte com erro não impede as outras. */
export async function rodada(todas = false): Promise<boolean> {
  let tudoOk = true;
  const vencidas = todas ? ROTAS.map((r) => r.fonte) : fontesVencidas(ROTAS, ultimaOk, new Date());
  for (const rota of ROTAS.filter((r) => vencidas.includes(r.fonte))) {
    const fechar = await registrarLeitura(rota.fonte);
    try {
      const respostas = await comTentativas(() => coletor.ler(rota));
      const juntas = respostas.map((r) => NORMALIZAR[rota.fonte](r));
      const total = { itens: juntas.flatMap((j) => j.itens), descartados: juntas.reduce((s, j) => s + j.descartados, 0) };
      const ignorados = juntas.reduce((s, j) => s + (j.ignorados ?? 0), 0);
      const itens = await salvar(rota.fonte, total);
      await fechar({ ok: true, itens });
      ultimaOk[rota.fonte] = new Date();
      console.log(`[nextfit] ${rota.fonte}: ${itens} lidos, ${total.descartados} descartados, ${ignorados} fora do período`);
    } catch (e) {
      tudoOk = false;
      const erro = e instanceof Error ? e.message : String(e);
      await fechar({ ok: false, erro });
      console.error(`[nextfit] ${rota.fonte}: ERRO ${erro}`);
      await coletor.fechar(); // recomeça com um navegador limpo na próxima vez
      if (e instanceof LoginManual) { esperandoLogin = true; break; } // as outras telas cairiam no mesmo login
    }
  }
  if (tudoOk) esperandoLogin = false;
  return tudoOk;
}

const batimento = () =>
  prisma.execucao.upsert({ where: { chave: "batimento:robo" }, update: { ultimaEm: new Date(), ok: true }, create: { chave: "batimento:robo", ultimaEm: new Date() } }).catch(() => undefined);

async function principal() {
  if (process.argv.includes("--uma-vez")) {
    const ok = await rodada(true);
    await coletor.fechar();
    await prisma.$disconnect();
    process.exit(ok ? 0 : 1);
  }
  let falhas = 0;
  let parar = false;
  const sair = async () => { parar = true; await coletor.fechar(); await prisma.$disconnect(); process.exit(0); };
  process.on("SIGTERM", sair);
  process.on("SIGINT", sair);
  while (!parar) {
    const ok = await rodada().catch((e) => { console.error("[nextfit] rodada falhou", e); return false; });
    falhas = ok ? 0 : falhas + 1;
    const min = esperandoLogin ? ESPERA_LOGIN_MIN : proximaLeituraMin(new Date(), falhas);
    if (esperandoLogin) console.log("[nextfit] esperando login à mão (deploy\\pc\\entrar-nextfit.cmd)");
    console.log(`[nextfit] próxima leitura em ${min} min`);
    // Espera dando sinal de vida a cada minuto: o servidor avisa o Fabiano se o robô parar por mais de 10 min.
    for (let i = 0; i < min && !parar; i++) {
      await batimento();
      await new Promise((r) => setTimeout(r, 60_000));
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) principal();

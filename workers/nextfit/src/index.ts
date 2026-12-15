import { createHash } from "node:crypto";
import { prisma } from "@arena/db";
import { INTERVALOS, ROTAS, type Fonte, type Rota } from "./config";
import { Coletor, LimiteNextFit, LoginManual } from "./coletor";
import { arenaAberta, comTentativas, esperaAposFalhasMin, fontesVencidas, msAteProxima } from "./agendador";
import { normalizarAcessos, normalizarAulas, normalizarClientes, normalizarEstoque, normalizarMensalidades, normalizarCaixa, normalizarVendas, normalizarIndicadores, normalizarTurmas } from "./normalizar";
import { registrarLeitura, salvar } from "./salvar";

/**
 * Agente Next Fit: a única função dele é ler o Next Fit e trazer para a Central, perto do tempo real.
 * Só lê. Com a Arena aberta: acessos a cada 30 s, agenda a cada 1 min, mensalidades e estoque a cada 15 min
 * (intervalos em config.ts). Depois da primeira leitura da tela, repete a mesma consulta GET da tela numa aba
 * que fica aberta, sem abrir a tela de novo. Só grava (e avisa os apps) quando algo mudou.
 */

const NORMALIZAR: Record<Fonte, (json: unknown) => { itens: any[]; descartados: number; ignorados?: number }> = {
  aulas: normalizarAulas,
  acessos: normalizarAcessos,
  mensalidades: (j) => normalizarMensalidades(j),
  estoque: normalizarEstoque,
  clientes: normalizarClientes,
  turmas: normalizarTurmas,
  indicadores: normalizarIndicadores,
  operacional: normalizarIndicadores,
  caixa: normalizarCaixa,
  vendas: normalizarVendas,
  caixas: normalizarCaixa,
};

const coletor = new Coletor({
  pastaSessao: process.env.NEXTFIT_PASTA_SESSAO ?? "./sessao-nextfit",
  usuario: process.env.NEXTFIT_USUARIO,
  senha: process.env.NEXTFIT_SENHA,
  calibrar: process.env.NEXTFIT_CALIBRAR === "1",
});

const ultimaOk: Partial<Record<Fonte, Date>> = {};
const ultimoHash: Partial<Record<Fonte, string>> = {};
const ultimoRegistro: Partial<Record<Fonte, number>> = {};
/** Erros seguidos por fonte: a fonte com erro espera 1, 2, 4 e 8 min, sem atrasar as outras. */
const falhasFonte: Partial<Record<Fonte, number>> = {};
const bloqueadaAte: Partial<Record<Fonte, number>> = {};
/** O Next Fit pediu login com verificação: espera o Fabiano entrar à mão, conferindo de vez em quando. */
let esperandoLogin = false;
const ESPERA_LOGIN_MIN = 10;
/** Lentidão depois de HTTP 429: nível 0 (normal), 1 (nada abaixo de 1 min) ou 2 (nada abaixo de 4 min). */
let lentidao = { nivel: 0, ate: 0 };
const pisoMin = () => (lentidao.nivel > 0 && Date.now() < lentidao.ate ? INTERVALOS.lentidaoMin[lentidao.nivel - 1] : 0);

/** Assinatura do que foi lido: igual à anterior = nada mudou no Next Fit. */
export const assinatura = (itens: unknown[]) => createHash("sha256").update(JSON.stringify(itens)).digest("hex");

async function lerFonte(rota: Rota) {
  // Primeiro a consulta repetida (leve); se não der, a tela inteira (com nova tentativa).
  const rapida = await coletor.consultar(rota);
  return rapida ?? (await comTentativas(() => coletor.ler(rota)));
}

/** Leituras certas desde o último resumo no log (só contagens, para conferir a frequência). */
const contagem: Record<string, number> = {};
let ultimoResumo = Date.now();
function resumoNoLog() {
  if (Date.now() - ultimoResumo < 5 * 60_000) return;
  const partes = ROTAS.map((r) => `${r.fonte} ${contagem[r.fonte] ?? 0}`);
  console.log(`[nextfit] leituras certas nos últimos ${Math.round((Date.now() - ultimoResumo) / 60_000)} min: ${partes.join(", ")}`);
  for (const k of Object.keys(contagem)) delete contagem[k];
  ultimoResumo = Date.now();
}

/** Faz uma rodada com as fontes que estão no horário (ou todas). Uma fonte com erro não impede as outras. */
export async function rodada(todas = false): Promise<boolean> {
  let tudoOk = true;
  const so = process.env.NEXTFIT_SO?.split(",").map((s) => s.trim());
  const vencidas = todas ? ROTAS.map((r) => r.fonte).filter((f) => !so || so.includes(f)) : fontesVencidas(ROTAS, ultimaOk, new Date(), pisoMin()).filter((f) => Date.now() >= (bloqueadaAte[f] ?? 0));
  for (const rota of ROTAS.filter((r) => vencidas.includes(r.fonte))) {
    try {
      const respostas = await lerFonte(rota);
      const juntas = respostas.map((r) => NORMALIZAR[rota.fonte](r));
      const total = { itens: juntas.flatMap((j) => j.itens), descartados: juntas.reduce((s, j) => s + j.descartados, 0) };
      const ignorados = juntas.reduce((s, j) => s + (j.ignorados ?? 0), 0);
      const hash = assinatura(total.itens);
      const agora = Date.now();
      ultimaOk[rota.fonte] = new Date(agora);
      falhasFonte[rota.fonte] = 0;
      contagem[rota.fonte] = (contagem[rota.fonte] ?? 0) + 1;
      const mudou = hash !== ultimoHash[rota.fonte];
      // Sem mudança: só registra de 5 em 5 min (a Central mostra a hora da última leitura). Com mudança: grava na hora.
      if (!mudou && agora - (ultimoRegistro[rota.fonte] ?? 0) < INTERVALOS.registrarSemMudancaMin * 60_000) continue;
      const fechar = await registrarLeitura(rota.fonte);
      const itens = await salvar(rota.fonte, total);
      await fechar({ ok: true, itens });
      ultimoHash[rota.fonte] = hash;
      ultimoRegistro[rota.fonte] = agora;
      console.log(`[nextfit] ${rota.fonte}: ${itens} lidos${mudou ? "" : " (sem mudança)"}, ${total.descartados} descartados, ${ignorados} fora do período`);
    } catch (e) {
      tudoOk = false;
      falhasFonte[rota.fonte] = (falhasFonte[rota.fonte] ?? 0) + 1;
      bloqueadaAte[rota.fonte] = Date.now() + esperaAposFalhasMin(falhasFonte[rota.fonte]!) * 60_000;
      const erro = e instanceof Error ? e.message : String(e);
      const fechar = await registrarLeitura(rota.fonte);
      await fechar({ ok: false, erro });
      console.error(`[nextfit] ${rota.fonte}: ERRO ${erro}`);
      if (e instanceof LimiteNextFit) {
        lentidao = { nivel: Math.min(lentidao.nivel + 1, INTERVALOS.lentidaoMin.length), ate: Date.now() + INTERVALOS.lentidaoDuraMin * 60_000 };
        console.error(`[nextfit] lendo mais devagar: nada abaixo de ${pisoMin()} min pela próxima hora`);
        break;
      }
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
  let parar = false;
  const sair = async () => { parar = true; await coletor.fechar(); await prisma.$disconnect(); process.exit(0); };
  process.on("SIGTERM", sair);
  process.on("SIGINT", sair);
  console.log(`[nextfit] agente ligado (${arenaAberta(new Date()) ? "Arena aberta" : "Arena fechada"})`);
  while (!parar) {
    await rodada().catch((e) => { console.error("[nextfit] rodada falhou", e); return false; });
    resumoNoLog();
    let esperaMs: number;
    if (esperandoLogin) {
      console.log("[nextfit] esperando login à mão (deploy\\pc\\entrar-nextfit.cmd)");
      esperaMs = ESPERA_LOGIN_MIN * 60_000;
    } else {
      // Acorda quando a próxima fonte vencer ou sair da espera de erro (no mínimo 5 s, no máximo 1 min).
      const agora = Date.now();
      const desbloqueio = Math.min(...ROTAS.map((r) => Math.max(0, (bloqueadaAte[r.fonte] ?? 0) - agora)).filter((ms) => ms > 0), Infinity);
      const livres = ROTAS.filter((r) => agora >= (bloqueadaAte[r.fonte] ?? 0));
      const proxima = livres.length ? msAteProxima(livres, ultimaOk, new Date(agora), pisoMin()) : Infinity;
      esperaMs = Math.min(60_000, Math.max(5_000, Math.min(proxima, desbloqueio)));
    }
    // Espera dando sinal de vida a cada minuto: o servidor avisa o Fabiano se o robô parar por mais de 10 min.
    await batimento();
    for (let esperado = 0; esperado < esperaMs && !parar; esperado += 60_000) {
      await new Promise((r) => setTimeout(r, Math.min(60_000, esperaMs - esperado)));
      if (esperaMs - esperado > 60_000) await batimento();
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) principal();

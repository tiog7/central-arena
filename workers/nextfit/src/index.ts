import { prisma } from "@arena/db";
import { ROTAS, type Fonte } from "./config";
import { Coletor } from "./coletor";
import { comTentativas, proximaLeituraMin } from "./agendador";
import { normalizarAulas, normalizarEstoque, normalizarMensalidades } from "./normalizar";
import { registrarLeitura, salvar } from "./salvar";

const NORMALIZAR: Record<Fonte, (json: unknown) => { itens: any[]; descartados: number }> = {
  aulas: normalizarAulas,
  mensalidades: (j) => normalizarMensalidades(j),
  estoque: normalizarEstoque,
};

const coletor = new Coletor({
  pastaSessao: process.env.NEXTFIT_PASTA_SESSAO ?? "./sessao-nextfit",
  usuario: process.env.NEXTFIT_USUARIO,
  senha: process.env.NEXTFIT_SENHA,
  calibrar: process.env.NEXTFIT_CALIBRAR === "1",
});

/** Faz uma rodada completa. Uma fonte com erro não impede as outras. */
export async function rodada(): Promise<boolean> {
  let tudoOk = true;
  for (const rota of ROTAS) {
    const fechar = await registrarLeitura(rota.fonte);
    try {
      const respostas = await comTentativas(() => coletor.ler(rota));
      const juntas = respostas.flatMap((r) => {
        const n = NORMALIZAR[rota.fonte](r);
        return [n];
      });
      const total = { itens: juntas.flatMap((j) => j.itens), descartados: juntas.reduce((s, j) => s + j.descartados, 0) };
      const itens = await salvar(rota.fonte, total);
      await fechar({ ok: true, itens });
      console.log(`[nextfit] ${rota.fonte}: ${itens} lidos, ${total.descartados} descartados`);
    } catch (e) {
      tudoOk = false;
      const erro = e instanceof Error ? e.message : String(e);
      await fechar({ ok: false, erro });
      console.error(`[nextfit] ${rota.fonte}: ERRO ${erro}`);
      await coletor.fechar(); // recomeça com um navegador limpo na próxima vez
    }
  }
  return tudoOk;
}

async function principal() {
  if (process.argv.includes("--uma-vez")) {
    const ok = await rodada();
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
    const min = proximaLeituraMin(new Date(), falhas);
    console.log(`[nextfit] próxima leitura em ${min} min`);
    await new Promise((r) => setTimeout(r, min * 60_000));
  }
}

if (import.meta.url === `file://${process.argv[1]}`) principal();

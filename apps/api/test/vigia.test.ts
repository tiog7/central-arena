import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@arena/db";
import { avaliarServicos, conferirServicos } from "../src/vigiaServicos";

const t = (min: number) => new Date(Date.UTC(2026, 11, 14, 12, min));

beforeEach(async () => {
  if (!process.env.DATABASE_URL?.includes("test")) throw new Error("Use um banco de testes.");
  await prisma.aviso.deleteMany(); await prisma.diario.deleteMany(); await prisma.execucao.deleteMany(); await prisma.leitura.deleteMany();
});
afterAll(async () => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); await prisma.$disconnect(); });

describe("vigia dos serviços", () => {
  it("só acusa depois de 10 minutos sem sinal", () => {
    const s = avaliarServicos({ robo: t(0), agentes: t(15) }, t(16), t(0));
    expect(s.map((x) => [x.servico, x.ok, x.paradoHaMin])).toEqual([["robo", false, 16], ["agentes", true, null], ["leituras", false, 16]]);
    // API acabou de subir e ninguém deu sinal ainda: espera
    expect(avaliarServicos({}, t(5), t(0)).every((x) => x.ok)).toBe(true);
  });

  it("leituras do Next Fit: só cobra com a Arena aberta e conta a partir das 6h", () => {
    const sp = (h: number, m = 0) => new Date(Date.UTC(2026, 11, 14, h + 3, m)); // horário de SP
    const leituras = (sinal: Date, agora: Date) => avaliarServicos({ robo: agora, agentes: agora, leituras: sinal }, agora, sp(0)).find((x) => x.servico === "leituras")!;
    expect(leituras(sp(9, 0), sp(9, 9)).ok).toBe(true);
    expect(leituras(sp(9, 0), sp(9, 11))).toMatchObject({ ok: false, paradoHaMin: 11 });
    expect(leituras(sp(22, 0), sp(23, 0)).ok).toBe(true); // fechada: lê a cada 30 min
    expect(leituras(sp(5, 40), sp(6, 5)).ok).toBe(true); // acabou de abrir
    expect(leituras(sp(5, 40), sp(6, 11)).ok).toBe(false);
  });

  it("abre um alerta, avisa no celular uma vez só e fecha quando volta", async () => {
    vi.stubEnv("NTFY_TOPICO", "arena-teste");
    const envios: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => { envios.push(`${url} ${decodeURIComponent(String((init.headers as Record<string, string>).Title))}`); return new Response("ok"); }));
    await prisma.execucao.create({ data: { chave: "batimento:robo", ultimaEm: t(0) } });
    await prisma.execucao.create({ data: { chave: "batimento:agentes", ultimaEm: t(20) } });
    await prisma.leitura.create({ data: { fonte: "acessos", inicio: t(20), fim: t(20), ok: true, itens: 1 } });
    const avisos: number[] = [];
    await conferirServicos(t(21), t(0), () => avisos.push(1));
    await conferirServicos(t(22), t(0), () => avisos.push(1));
    const a = await prisma.aviso.findFirstOrThrow();
    expect(a).toMatchObject({ agenteId: "sistema", nivel: "alerta", titulo: "Robô do Next Fit parado", resolvido: false });
    expect(envios).toEqual(["https://ntfy.sh/arena-teste Central Arena: Robô do Next Fit parado"]);

    await prisma.execucao.update({ where: { chave: "batimento:robo" }, data: { ultimaEm: t(23) } });
    await conferirServicos(t(24), t(0), () => avisos.push(1));
    expect((await prisma.aviso.findFirstOrThrow()).resolvido).toBe(true);
    expect(envios[1]).toContain("Robô do Next Fit voltou");
    expect(avisos).toHaveLength(2);
    expect((await prisma.diario.findMany({ orderBy: { criadoEm: "asc" } })).map((d) => d.acao)).toEqual(["Robô do Next Fit parado há mais de 10 minutos", "Robô do Next Fit voltou a funcionar"]);
  });
});

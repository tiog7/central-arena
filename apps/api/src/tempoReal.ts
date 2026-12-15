import type { FastifyReply } from "fastify";

/**
 * Tempo real por Server-Sent Events.
 * O robô do Next Fit roda em outro processo e grava no banco; aqui um vigia confere, a cada poucos segundos,
 * se alguma leitura nova terminou e avisa todos os apps abertos quais painéis mudaram.
 * Mudanças feitas no próprio app (ex.: estoque mínimo) são avisadas na hora.
 * O app reconecta sozinho se a conexão cair e, ao reconectar, busca tudo de novo.
 */

export type Fonte = "aulas" | "acessos" | "mensalidades" | "estoque" | "turmas" | "caixa" | "agentes" | "jogo";
export const FONTES: Fonte[] = ["aulas", "acessos", "mensalidades", "estoque", "turmas", "caixa", "agentes", "jogo"];

export interface TempoReal {
  conectar(reply: FastifyReply): void;
  avisar(fontes: Fonte[]): void;
  /** Confere o banco uma vez (o vigia chama isto sozinho). */
  conferir(): Promise<void>;
  clientes(): number;
  parar(): void;
}

export function criarTempoReal(opts: {
  /** Devolve, por fonte, a hora da última leitura bem-sucedida. */
  ultimasLeituras: () => Promise<Partial<Record<Fonte, Date | null>>>;
  intervaloMs?: number;
  batimentoMs?: number;
  onErro?: (e: unknown) => void;
}): TempoReal {
  const abertos = new Set<FastifyReply>();
  let seq = 0;
  let vistas: Partial<Record<Fonte, number>> | null = null;

  const enviar = (r: FastifyReply, texto: string) => {
    try { r.raw.write(texto); } catch { abertos.delete(r); }
  };

  const avisar = (fontes: Fonte[]) => {
    if (!fontes.length) return;
    seq++;
    const msg = `id: ${seq}\nevent: mudou\ndata: ${JSON.stringify({ fontes, em: new Date().toISOString() })}\n\n`;
    for (const r of abertos) enviar(r, msg);
  };

  const conferir = async () => {
    const atuais = await opts.ultimasLeituras();
    const novas: Partial<Record<Fonte, number>> = {};
    for (const f of FONTES) novas[f] = atuais[f]?.getTime() ?? 0;
    if (vistas) avisar(FONTES.filter((f) => novas[f] !== vistas![f]));
    vistas = novas;
  };

  let ocupado = false;
  const vigia = setInterval(async () => {
    if (ocupado) return;
    ocupado = true;
    try { await conferir(); } catch (e) { opts.onErro?.(e); } finally { ocupado = false; }
  }, opts.intervaloMs ?? 5000);
  // Batida a cada 20 s: mantém a conexão viva em proxies e celulares, e o app percebe se ela morreu calada.
  const batimento = setInterval(() => { for (const r of abertos) enviar(r, `event: batida\ndata: {}\n\n`); }, opts.batimentoMs ?? 20_000);
  vigia.unref?.();
  batimento.unref?.();

  return {
    conectar(reply) {
      reply.hijack();
      reply.raw.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      });
      // retry: o navegador tenta reconectar em 3 s se cair.
      reply.raw.write(`retry: 3000\nid: ${seq}\nevent: pronto\ndata: ${JSON.stringify({ em: new Date().toISOString() })}\n\n`);
      abertos.add(reply);
      reply.raw.on("close", () => abertos.delete(reply));
    },
    avisar,
    conferir,
    clientes: () => abertos.size,
    parar() {
      clearInterval(vigia);
      clearInterval(batimento);
      for (const r of abertos) { try { r.raw.end(); } catch { /* já fechada */ } }
      abertos.clear();
    },
  };
}

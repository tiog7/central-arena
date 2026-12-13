import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import * as z from "zod/v4";
import { promptDeSistema, type AgenteId, type Regra } from "@arena/lei";

/**
 * Redação com o Claude. Cada pedido usa o prompt de sistema do agente, que sempre começa pela Lei da Arena.
 * A resposta vem em JSON validado; se algo falhar (sem chave, recusa, formato errado), devolve null
 * e o agente usa o texto padrão dele. Nada quebra por falta de IA.
 */

export interface Redator {
  pedir<S extends z.ZodType>(agente: AgenteId, pedido: string, esquema: S, extra?: string, opcoes?: { pesquisarNaWeb?: boolean }): Promise<z.infer<S> | null>;
}

export const MODELO = "claude-opus-5-5";

/** Há credencial da API do Claude neste servidor? */
export const temCredencial = () => !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

export function criarRedator(lei: () => Promise<Regra[]>, log: (msg: string, e?: unknown) => void, cliente?: Anthropic): Redator | null {
  if (!cliente && !temCredencial()) return null;
  const client = cliente ?? new Anthropic();
  return {
    async pedir(agente, pedido, esquema, extra = "", opcoes = {}) {
      try {
        const system = promptDeSistema(agente, await lei(), extra);
        const messages: Anthropic.Beta.Messages.BetaMessageParam[] = [{ role: "user", content: pedido }];
        const pedirUmaVez = () => client.beta.messages.parse({
          model: MODELO,
          max_tokens: opcoes.pesquisarNaWeb ? 16000 : 8000,
          // Se o modelo recusar por engano, a API tenta outro modelo no mesmo pedido.
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          output_config: { effort: opcoes.pesquisarNaWeb ? "medium" : "low", format: betaZodOutputFormat(esquema) },
          ...(opcoes.pesquisarNaWeb ? { tools: [{ type: "web_search_20260318" as const, name: "web_search" as const, max_uses: 8 }] } : {}),
          system,
          messages,
        });
        let resposta = await pedirUmaVez();
        // Pesquisa longa: a API pode pausar no meio; continua de onde parou (até 3 vezes).
        for (let i = 0; i < 3 && resposta.stop_reason === "pause_turn"; i++) {
          messages.push({ role: "assistant", content: resposta.content as Anthropic.Beta.Messages.BetaContentBlockParam[] });
          resposta = await pedirUmaVez();
        }
        if (resposta.stop_reason === "refusal" || resposta.stop_reason === "max_tokens") {
          log(`redação do ${agente} parou (${resposta.stop_reason}); usando o texto padrão`);
          return null;
        }
        return (resposta.parsed_output ?? null) as z.infer<typeof esquema> | null;
      } catch (e) {
        log(`redação do ${agente} falhou; usando o texto padrão`, e);
        return null;
      }
    },
  };
}

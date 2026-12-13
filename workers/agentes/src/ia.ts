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
  pedir<S extends z.ZodType>(agente: AgenteId, pedido: string, esquema: S, extra?: string): Promise<z.infer<S> | null>;
}

export const MODELO = "claude-opus-5-5";

/** Há credencial da API do Claude neste servidor? */
export const temCredencial = () => !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

export function criarRedator(lei: () => Promise<Regra[]>, log: (msg: string, e?: unknown) => void, cliente?: Anthropic): Redator | null {
  if (!cliente && !temCredencial()) return null;
  const client = cliente ?? new Anthropic();
  return {
    async pedir(agente, pedido, esquema, extra = "") {
      try {
        const resposta = await client.beta.messages.parse({
          model: MODELO,
          max_tokens: 8000,
          // Se o modelo recusar por engano, a API tenta outro modelo no mesmo pedido.
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          output_config: { effort: "low", format: betaZodOutputFormat(esquema) },
          system: promptDeSistema(agente, await lei(), extra),
          messages: [{ role: "user", content: pedido }],
        });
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

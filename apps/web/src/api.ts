// Cliente da API. Todo erro vira uma mensagem em português; nada quebra a tela.
export type Usuario = { id: string; nome: string; papel: "dono" | "recepcao" };
export type Regra = { numero: number; titulo: string; texto: string };

export class ErroApi extends Error {
  constructor(public status: number, mensagem: string, public detalhes: string[] = []) {
    super(mensagem);
  }
}

export async function api<T>(caminho: string, opcoes: { metodo?: string; corpo?: unknown } = {}): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api${caminho}`, {
      method: opcoes.metodo ?? "GET",
      credentials: "include",
      headers: opcoes.corpo !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: opcoes.corpo !== undefined ? JSON.stringify(opcoes.corpo) : undefined,
    });
  } catch {
    throw new ErroApi(0, "Sem conexão com a Central. Tentando de novo em instantes.");
  }
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) throw new ErroApi(r.status, dados.erro ?? "Algo deu errado. Tente de novo.", dados.detalhes ?? []);
  return dados as T;
}

export const reais = (centavos: number) =>
  (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

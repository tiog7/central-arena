/** Texto curto para a falha do robô (o detalhe técnico continua no log do robô, para o suporte). */
export function falhaCurta(erro?: string | null): string {
  const e = erro ?? "";
  if (/verifica|entrar uma vez|LoginManual/i.test(e)) return "Precisa entrar no Next Fit de novo (entrar-nextfit no PC da Arena).";
  if (/429|mais devagar/i.test(e)) return "O Next Fit pediu uma pausa. O robô volta a ler sozinho.";
  if (/recusad|senha|NEXTFIT_USUARIO/i.test(e)) return "O Next Fit recusou a entrada do robô. Confira o usuário e a senha dele.";
  if (/timeout|net::|ECONN|ENOTFOUND|fetch failed/i.test(e)) return "O Next Fit não respondeu agora. O robô tenta de novo sozinho.";
  if (/mudado|mudou|não carregou|não recarregou|não pôde ser lido|não encontrado/i.test(e)) return "A tela do Next Fit não abriu como esperado. O robô tenta de novo sozinho.";
  return "A última leitura falhou. O robô tenta de novo sozinho.";
}

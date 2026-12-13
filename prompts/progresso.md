# Progresso (ler primeiro ao voltar)

Pedido do Fabiano em 13/12/2026: ferramentas (etapa A), visual (etapa B) e entrega (etapa C). **Concluído**, exceto o que depende dele.

## Feito
- **A.** Inventário, Slack (canal de aviso com aprovação), GitHub (CI, modelos e script de issues), legendas com whisper.cpp local, Gmail explicado, GUIA "Ferramentas".
- **B.** Vitrine com dados inventados (`deploy/pc/vitrine.ps1`). Auditoria AA de 57 telas: de 32 com problema para 0. Painel "Como a Arena está". Compressão no servidor. Lighthouse no celular: acessibilidade 100 em todas e desempenho 91–93 (Piscina 82). Direção de arte escrita.
- **C.** Prints finais em `C:\CentralArena\prints\visual\depois` (vitrine: PC e celular, claro e escuro); Lighthouse em `...\lighthouse`.

## Depende do Fabiano
1. Slack: criar o webhook (GUIA, Ferramentas > Slack) e aprovar a 1ª mensagem em Minha conta.
2. GitHub: `gh auth login` e depois `deploy/pc/github-organizar.ps1`.
3. Meshy: o login funciona, mas o plano grátis não gera pela API. Só com plano pago (decisão dele).
4. Atendimento: tom, respostas e roteiros (WhatsApp e Instagram).

## Próximo passo técnico (opcional)
Piscina ao vivo: levar o desenho do cenário (~450 ms) para um Worker com OffscreenCanvas, para passar de 90 no Lighthouse.

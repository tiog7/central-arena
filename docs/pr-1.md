<!-- claude-projects-attribution: {"github_login":"tiog7"} -->
_Requested by **Fabiano** · [project thread](https://claude.ai/code/project/chan_01HNkHpjdDpGoGWTKt5f7smq?thread=cmsg_01HNkHpjdDpGoGWTKt5f7smqXFyhV9ii5vHGnW963LZm7c)_

## Central Arena: tudo o que já existe nesta branch

A central de agentes da Arena Petrovale (natação e hidroginástica) para o Fabiano e a Jaqueline: organizar a empresa e mostrar como ela está funcionando. Roda só no PC da Arena, sem nuvem e sem nada pago.

### O que foi feito
- **Base:** API (Fastify e Prisma), app web (React, PWA instalável) e banco PostgreSQL. A Lei da Arena (10 regras) abre o prompt de todo agente.
- **Next Fit, só leitura:** o Agente Next Fit lê agenda, acessos, mensalidades e estoque. Acessos a cada 30 s e agenda a cada 1 min com a Arena aberta. Bloqueia qualquer pedido que não seja de leitura. O login com verificação da Cloudflare é feito à mão.
- **Agentes:** Gerente, Financeiro, Operações, Pesquisa, Produção (edição com FFmpeg e legendas com whisper.cpp local) e Publicação. Tudo que sai da Arena passa pela fila de aprovação.
- **Painéis:** piscina ao vivo em pixel art, mapa de calor de entradas, tendência de mensalidades, estoque, recados e tarefas.
- **Jogo da equipe:** missões do dia, pontos da Arena (sem ranking entre pessoas), mapa com as salas, estado e falas dos agentes, conquistas, temporada do mês e modo painel em texto.
- **Rodar só neste PC:** modo nativo sem Docker (o BIOS não tem virtualização), serviços que voltam sozinhos, tarefa automática, backup diário (14 dias), vigia com ntfy, atalho e PC sem dormir.
- **Avisos:** notificações no celular (Web Push), ntfy e, a partir desta etapa, o canal `#central-arena` no Slack (só depois de o Fabiano aprovar a primeira mensagem).
- **CI:** typecheck, testes e build a cada push (GitHub Actions, com dados inventados).

### Como testar
1. `pnpm install`, `pnpm --filter @arena/db migrate`
2. `pnpm typecheck`, `pnpm test`, `pnpm --filter @arena/web build`
3. No PC da Arena: `deploy\pc\status.cmd`

### Pendentes (issues abertas)
WhatsApp, Instagram, agente de Atendimento (textos com o Fabiano) e celular pelo Wi-Fi.

### Privacidade
Nenhum dado real de aluno, pagamento ou acesso entra no repositório, no CI, em prints ou em exemplos. Os exemplos usam `?exemplo=cheio`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

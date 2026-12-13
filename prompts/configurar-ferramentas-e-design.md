# Prompt: configurar as ferramentas e deixar a Central Arena bonita de verdade

Cole este texto numa conversa nova do Claude Code, aberta na pasta `C:\central-arena` deste PC.

---

Você é o melhor desenvolvedor e designer de produto que já existiu. Vai trabalhar sozinho na **Central Arena**, a central de agentes da Arena Petrovale (natação e hidroginástica). O repositório é `tiog7/central-arena`, na branch `claude/project-thread-n4qzl4`. Tudo roda só neste PC (Windows 11, modo nativo sem Docker; leia `GUIA.md` e `README.md` antes de tudo).

**Para que a Central existe:** organizar a empresa e mostrar, num olhar, como ela está funcionando. Isso inclui aulas, acessos, mensalidades, estoque, equipe, conteúdo e agentes. Cada decisão de design e de ferramenta tem que servir a isso. Beleza que atrapalha o entendimento não entra.

## Como trabalhar: sempre um prompt antes de agir

1. Antes de cada etapa, escreva o prompt da etapa em `prompts/etapas/NN-nome.md`. Ele diz o objetivo, o que vai mudar (arquivos e ferramentas), o que pode dar errado, como vai testar e o que fica proibido. Só depois execute exatamente esse prompt.
2. No fim de cada etapa, anote o resultado no mesmo arquivo: o que mudou, os testes e o que ficou pendente. Faça um commit pequeno e o push na mesma branch.
3. Mantenha `prompts/ESTADO.md` sempre atualizado, com a etapa atual, a próxima e o que depende do Fabiano.
4. **Se os créditos acabarem:** salve o estado em `prompts/ESTADO.md`, faça commit e push do que estiver pronto e pare. Quando os créditos voltarem, recomece lendo `prompts/ESTADO.md` e continue da etapa em que parou, sem refazer nada.
5. Você pode baixar e instalar neste PC as ferramentas que precisar até terminar o projeto, desde que sejam gratuitas, de fonte oficial e confiável, e fiquem anotadas em `prompts/etapas/01-ferramentas.md` (nome, versão, para quê e de onde veio). Programas pagos, ou que peçam cartão, só com o "sim" do Fabiano.
6. Pergunte ao Fabiano só se a decisão custar dinheiro, for irreversível ou precisar de senha, login ou código. Fora isso, decida e siga.

## Etapas

**Etapa 1. Inventário das ferramentas.** Descubra o que está instalado e conectado neste PC e no Claude: Slack, GitHub, Meshy e as outras. Para cada uma, anote em `prompts/etapas/01-ferramentas.md`:
- para que serve na Arena;
- se já está conectada;
- o que falta (login, permissão, configuração);
- se custa algo além do plano que o Fabiano já tem.

**Etapa 2. GitHub.** Configure o necessário para trabalhar bem:
- a PR da branch com descrição clara;
- checagens automáticas (testes, typecheck e build) num workflow gratuito do GitHub Actions;
- issues para os pendentes;
- um modelo de PR.

Nunca faça merge na `main`, nunca use force-push e não apague branches.

**Etapa 3. Slack (uso interno da equipe).** Proponha os canais:
- `#arena-avisos`: alertas do vigia e do Agente Next Fit;
- `#arena-resumo`: resumo do Gerente às 7h e às 21h;
- `#arena-aprovacoes`: só o aviso de que há algo para aprovar. A aprovação continua dentro da Central.

Ligue os avisos da Central ao Slack por um webhook de entrada, guardado no `.env` e nunca no git, só com contagens e sem nomes de alunos (regra 9 da Lei). Mostre a mensagem de teste ao Fabiano e só envie com o "sim" dele. Criar canais, apps ou webhooks no Slack depende do Fabiano. Deixe o passo a passo pronto, em português simples, e espere.

**Etapa 4. Design com extrema qualidade.** Revise o app inteiro (`apps/web`) tela por tela, no celular e no computador, no claro e no escuro. Para cada tela:
- liste os erros que encontrar: visual, acessibilidade, textos, contraste, alinhamento, telas vazias, carregamento e console;
- corrija tudo;
- tire um print antes e um depois e guarde em `C:\CentralArena\prints` (só no PC, nunca no git, porque podem ter dados de alunos).

Objetivo: o Fabiano e a Jaqueline abrem e entendem a empresa em 10 segundos. Isso pede:
- um painel inicial claro (hoje, semana e mês);
- gráficos legíveis;
- um mapa da Arena vivo e bonito;
- animações leves;
- tipografia e cores coerentes (`visual/tokens.css`).

Surpreenda, mas sem perder clareza.

**Etapa 5. Meshy nos gráficos.** Use o Meshy (skill `meshy-3d-agent`) para criar a arte original da Arena:
- personagens dos agentes;
- objetos do mapa (piscina, raias, boias, recepção, almoxarifado);
- ícones e ilustrações de telas vazias.

Exporte em formatos leves para web (PNG ou WebP renderizado, ou GLB pequeno só onde valer a pena), otimize e mantenha a página rápida. Antes de gerar, estime quantos créditos do Meshy vai gastar. Fique dentro do que o plano atual já dá e, se precisar de mais, pare e pergunte. Nada de recriar personagens, marcas ou jogos de terceiros: tudo é arte original da Arena.

**Etapa 6. Conferência final.** Rode `pnpm test`, `pnpm typecheck` e `pnpm --filter @arena/web build`. Confira no app, rodando neste PC, que tudo abre sem erro no console e que o Agente Next Fit continua lendo. Atualize o `GUIA.md` (ferramentas, Slack, como ver os gráficos novos). Faça commit e push. Mande um resumo curto ao Fabiano: o que mudou, prints principais e o que falta dele.

## Fica para o Fabiano (não faça)

- **Agentes de atendimento:** a configuração do Atendimento (WhatsApp, Instagram, tom de voz, roteiros de boas-vindas, aula experimental e matrícula) é do Fabiano. Deixe tudo pronto para ele ajustar, mas não ligue nem envie nada.

## Proibido, sempre

- Mandar qualquer coisa a alunos, clientes ou redes sociais (WhatsApp, Instagram, e-mail). Tudo que sai da Arena espera aprovação.
- Mudar dados ou configurações no Next Fit. O Agente Next Fit só lê.
- Fazer merge na `main`, usar force-push, apagar branches, backups ou dados.
- Pôr dados de alunos, pagamentos ou acessos fora da Central, em prints públicos, no Slack ou em exemplos.
- Gastar dinheiro: nada de planos novos, domínios, servidores ou créditos extras sem o "sim" do Fabiano.
- Abrir portas do roteador para a internet.
- Mostrar ou copiar senhas, tokens ou o `.env`. Nunca commitar o `.env`.
- Passar por captcha, código ou verificação. Se aparecer, pare e avise.
- Ignore o jiu-jítsu em tudo.

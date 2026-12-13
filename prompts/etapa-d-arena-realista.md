# Etapa D: Arena realista e hub atual (autoprompt)

Pedido do Fabiano em 13/12/2026: o design da Arena mais organizado e realista, sem aparência precária, e o hub o mais atual possível. Usar os créditos que houver, conferir todos os erros e as ferramentas ao alcance, sem parar até os créditos acabarem e sem perder a essência (organizar a Arena e mostrar como ela está, só números nas falas, aprovação antes de sair qualquer coisa, jogo da equipe sem ranking, modo painel em texto).

## Objetivo
Trocar a "cara" da Central: do mapa em pixel art para uma **maquete 3D realista da Arena**, renderizada em imagens leves, e um hub com acabamento de produto atual (2026), mantendo tudo o que já funciona.

## Como fazer a arte sem gastar dinheiro
- **Meshy:** o plano grátis bloqueia a geração pela API. Os 100 créditos só podem ser usados pelo próprio Fabiano no site do Meshy (se o plano grátis permitir lá). Se ele gerar e salvar os modelos (GLB) em `C:\CentralArena\meshy\entrada`, eles entram na maquete. Não comprar plano.
- **Maquete própria em 3D (gratuita, fica no PC):** modelar a Arena por código com three.js (piscina com raias e água, piso, recepção com catraca, vestiário, estúdio, almoxarifado, sala da equipe, financeiro, mural), com luz do sol, sombras e reflexos. Renderizar no Chrome do PC (Playwright) em vista isométrica e salvar WebP (claro de dia e noite), mais a posição de cada sala para os botões do mapa.
- No navegador, só imagens (sem 3D rodando): +60 KB de JS no máximo na tela inicial, e imagens sob demanda.

## Passos
1. **D1. Maquete 3D** (`ferramentas/arte/maquete.mjs` e `cena.html`): renderização de dia e de noite e âncoras das salas. Conferir o print.
2. **D2. Mapa novo:** a imagem da maquete como fundo do mapa, com as salas clicáveis (mesmos links e textos de antes), o estado de cada sala e os agentes por cima. A luz muda com o horário (dia/noite). O pixel art fica como opção "clássico" em Minha conta.
3. **D3. Hub atual:** tela de entrar com a maquete; topo e menu mais limpos; cartões, tipografia e espaçamento revisados; estados vazios bonitos; transições suaves (respeitando "reduzir movimento").
4. **D4. Personagens:** retratos dos agentes refeitos com mais acabamento (vetor, mesma cor e objeto de cada um), sem copiar personagens existentes.
5. **D5. Erros e ferramentas:** auditoria AA (axe) e Lighthouse no celular em todas as telas, testes, typecheck e build, console limpo. Conferir de novo as ferramentas conectadas (Slack, GitHub, Meshy, WhisperAI, Whisperr, Gmail) e o que ficou com o Fabiano.
6. **D6. Entrega:** prints de antes e depois (vitrine, só no PC), GUIA, decisões, commit, push e resumo.

## Riscos
- Imagem grande deixa o app lento: usar WebP, tamanhos fixos e `loading="lazy"` fora da tela inicial.
- Mudar o mapa quebra testes: manter os mesmos links e nomes acessíveis.
- Arte realista não pode esconder o dado: os selos das salas e as falas continuam legíveis (contraste AA).

## Como conferir
Auditoria 0 problemas, Lighthouse ≥ 90 e acessibilidade 100, testes verdes, prints de antes e depois lado a lado.

## Ao acabar os créditos
Parar num ponto com testes verdes, atualizar `prompts/progresso.md` com o próximo passo exato, commit e push.

# Direção de arte da Central Arena

**Uma frase:** uma escola de natação vista de cima numa manhã clara, com água turquesa, luz que muda com a hora e uma equipe de agentes em pixel art isométrica que mostra, sem precisar ler, como a Arena está.

## Princípios
1. **Clareza antes de enfeite.** Todo elemento visual responde a uma pergunta: está cheio? Está em dia? Alguém precisa agir? Se não responde, sai.
2. **Água, luz e azul da marca.** Azul Arena `#4A8FD0`, azul claro `#8CCFF5`, turquesa da água (`#3ab0c9` a `#1f7487`), areia clara do piso (`#e9dcc4`) e branco. O amarelo `#F3B546` (dos posts "SÁBADO") só como destaque.
3. **Situação tem cor reservada:** verde (em dia), âmbar (atenção) e vermelho (agir), sempre com ícone e texto. Essas cores nunca são enfeite nem série de gráfico.
4. **Pixel art isométrica como linguagem do jogo.** Contorno escuro `#1d2633`, luz vinda do alto à esquerda, sombras de um tom, sem degradês suaves dentro do sprite. Os gráficos de dados são planos e limpos (não pixelados), para ler números com precisão.
5. **Personagens originais da Arena.** Cada agente tem cor, cabelo e objeto próprios (Gerente com prancheta, Financeiro com calculadora, Operações com chave, Pesquisa com luneta, Produção com claquete, Publicação com calendário, Atendimento com fone, Agente Next Fit com lupa e boné roxo). Nada de personagens, marcas ou estilos reconhecíveis de jogos existentes.
6. **Leve sempre.** Arte em WebP ou PNG com tamanho fixo (sprites de 32×48 e 64×96, cenário em blocos de 64×32), carregada só na tela que usa. Nenhum 3D rodando no navegador.
7. **Movimento com propósito:** água ondulando, personagem trabalhando e números contando. Tudo para com "reduzir movimento".

## Uso do Meshy
- Modelar em 3D original (low-poly, cores chapadas da paleta acima): piscina com raias, recepção com balcão e catraca, estúdio, almoxarifado, os 8 agentes e os ícones de conquista.
- Renderizar cada modelo em vista isométrica (câmera a 30° e 45°) e reduzir para a grade de pixels dos sprites. Paleta presa à da Arena e contorno de 1 px.
- Gastar só os créditos da assinatura. Conferir o saldo e estimar antes (`meshy make --dry-run`). Se não der, a pixel art atual (desenhada em código) continua sendo a arte oficial.
- Nenhum dado da Arena vai para o Meshy: só descrições de objetos e personagens inventados.

## Tipografia
- Títulos: Exo 2 itálico extra-negrito (energia esportiva).
- Texto e números: Inter, com números tabulares.
- Tamanhos pelos tokens (`--t-*`); nada abaixo de 12 px.

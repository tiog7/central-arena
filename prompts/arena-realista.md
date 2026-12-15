# Arena realista e hub atual (prompt de trabalho, 13/12/2026)

Origem: pedido do Fabiano às 19h06 ("use esses créditos do Meshy para gerar o design da Arena em geral, mais organizado e realista... deixe o hub o mais atual possível, conferindo todos os erros... sem perder a essência"), detalhado pela sessão coordenadora do projeto.

## Objetivo
- Arte da Arena realista, organizada e profissional, sem aparência precária.
- Hub o mais atual possível e sem erros.
- Essência mantida: organizar a Arena e entender como a empresa funciona; agentes preparam e pessoas aprovam; jogo da equipe sem ranking; tudo com versão em texto; dados de alunos só na Central.

## Etapa 1: arte
A) Meshy: a API recusa o plano grátis. Conferir se o site meshy.ai, logado na conta do Fabiano, gera com os 100 créditos e baixa GLB. Ordem: piscina, recepção com catraca, vestiário, almoxarifado, estúdio, personagens. Sem assinar plano nem comprar créditos. Login à mão: pedir.
B) Blender (grátis): instalar pelo winget; montar a Arena por script bpy com proporções reais (água com cáusticas, azulejos, borda, recepção, catraca, vestiário, almoxarifado, estúdio); texturas/HDRI CC0 (Poly Haven), peças CC0 (Kenney), GLB do Meshy se houver; câmera isométrica no ângulo do mapa; sprites WebP fixos claro/escuro em camadas (fundo, água, objetos). Agentes simpáticos com uniforme da Arena e cor por função, em poses de estado. `.blend` e scripts em `arte/`.
Regras: original, sem dados reais; sob demanda (+60 KB gzip de JS no máximo na tela inicial); modo painel e "reduzir movimento" mantidos. Aplicar no mapa, na Piscina ao vivo, em Agentes, no Progresso e nas telas vazias.

## Etapa 2: hub atual
Auditoria completa (telas, PC e celular, claro e escuro, teclado, console, testes, typecheck, Lighthouse, links, textos, carregando/vazio/erro). Dependências estáveis mais recentes, uma por vez. Barra de comando Ctrl+K; hierarquia e números legíveis; gráficos honestos; transições suaves; um sistema de tokens. Piscina ao vivo ≥ 90 no Lighthouse (cenário pré-renderizado, só a água animada).

## Etapa 3: entrega
Lighthouse no celular ≥ 90 e acessibilidade 100 em todas as telas; testes, typecheck e build; prints antes/depois (vitrine pode ir ao GitHub; Central real só em C:\CentralArena\prints); GUIA; push; resumo curto (mudanças, instalados, Meshy usado, o que depende dele).

## Fica com o Fabiano
Atendimento: tom, respostas, roteiros, ligar WhatsApp e Instagram.

## Proibido
Next Fit além de ler; enviar a alunos/clientes/redes; merge, force-push ou apagar dados; dados de alunos fora da Central; jiu-jítsu; gastar dinheiro ou abrir portas; mostrar senhas ou tokens.

# Design com Meshy + Blender (pedido do Fabiano, 13/12/2026 20h50)

Plano detalhado e contexto: `prompts/etapa-e-design-meshy.md`. Este arquivo guarda o pedido como chegou.

Só design. Não pode perder o sentido da Central: organizar a Arena e entender como a empresa funciona.

## Lembretes do Fabiano (20h51 e 21h01)
- Não precisa de professora: os 8 agentes seguem só com o professor aprovado.
- Atualizar tudo junto: a Arena (mapa) e a Piscina ao vivo têm que ser **iguais**; a Piscina ao vivo mostra só a piscina (o mesmo salão, mesmas peças, cores e luz).

## Materiais
- Inventariar a pasta `C:\Users\Usuario\OneDrive\Desktop\ARENA` e Downloads; identificar pelo preview: salão, professor aprovado, professora, alunos (adulto, hidro, criança, bebê) e recepção.
- Versões repetidas: escolher a melhor e mais recente e anotar em `prompts/decisoes.md`.
- Copiar os escolhidos para `arte/meshy/` com nomes claros. Na pasta ARENA, só ler e copiar. Foto com alunos e planilhas de chamada nunca entram no commit.

## Blender
1. Cena principal com o salão do Meshy como base, completada para ficar igual ao local real; água com cáusticas, luz de tarde, logo verdadeiro (`apps/web/public/logo*`) no painel de LED.
2. Professor e professora dividem os 8 agentes (cor da função); rig e 5 poses em loop: trabalhando, de olho, esperando, com erro, dormindo.
3. Rig e movimento dos alunos (crawl, hidro, criança com prancha, bebê boiando), mesma lógica da Piscina ao vivo, nomes só dentro da Central.
4. Recepção do Meshy; vestiário, almoxarifado, financeiro, sala da equipe e estúdio no mesmo estilo.
5. Render isométrico no ângulo do mapa: WebP leves claro/escuro, em camadas (fundo, água, objetos), maquete com e sem pessoas. `.blend` e scripts em `arte/`.

## Na Central
- Arte nova no mapa, Piscina ao vivo, Agentes, Progresso, telas vazias e tela de entrar.
- Imagens sob demanda; tela inicial no máximo +60 KB gzip de JS; "reduzir movimento" deixa tudo parado; modo painel em texto continua.
- Lighthouse celular ≥ 90 e acessibilidade 100; teclado, claro e escuro; testes, typecheck e build passando.
- Crédito ao Meshy (CC BY 4.0) no GUIA e em Minha conta.

## Entrega
- Prints antes/depois na vitrine (8090); os da Central real só em `C:\CentralArena\prints`.
- `prompts/progresso.md`, commit e push na `claude/project-thread-n4qzl4`, resumo curto. Se o limite acabar, parar em ponto seguro.

## Proibido
Next Fit além de ler; enviar algo a alunos, clientes ou redes; merge, force-push ou apagar arquivos; fotos ou dados de alunos no GitHub; jiu-jítsu; gastar dinheiro ou créditos do Meshy; mudar o atendimento.

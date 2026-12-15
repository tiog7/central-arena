# Etapa F: deixar a Central toda profissional (pedido do Fabiano, 14/12/2026)

Você é o Claude no PC da Arena (`C:\central-arena`, branch `claude/project-thread-n4qzl4`, PR 1). Leia antes `prompts/progresso.md`, `prompts/decisoes.md` e o `GUIA.md`.

## Objetivo
Revisar a Central inteira e aperfeiçoar o que ainda não está profissional, aproveitando ao máximo o que dá para **ler** do Next Fit. Sem perder o sentido da Central: organizar a Arena e mostrar num olhar como a empresa está.

## Regra nova (a partir de 14/12/2026)
Só contam **alunos ativos**.
- Aluno inativo no Next Fit fica fora de tudo: painéis, contagens, Piscina ao vivo, mensalidades, missões, avisos e agentes.
- Mensalidade vencida há **mais de 30 dias** fica fora: não entra em "a receber", em atraso, em cobrança nem em avisos. Vencida há 30 dias ou menos continua aparecendo normalmente.
- Nada é apagado: os dados ficam guardados, só deixam de ser considerados. Um filtro único (na API, num só lugar) vale para todas as telas e agentes, com teste.
- Mostrar em Mensalidades, em texto pequeno, quantas ficaram de fora pela regra, sem nomes.

## 1. Tirar mais do Next Fit (só leitura)
- Hoje a Central lê agenda/aulas, acessos, contas a receber e estoque. Mapear, sem clicar em nada que altere dados, o que mais dá para ler: situação do aluno (ativo/inativo), contratos e planos, turmas e lotação, frequência por aluno e por turma, presença por professor, vendas do dia, caixa, aniversariantes do mês, avaliações, renovações a vencer, cancelamentos.
- Para cada fonte nova: rota, intervalo, normalização, teste com amostra anonimizada e uma linha em `prompts/decisoes.md`.
- Usar os dados novos onde fazem sentido: "Como a Arena está", Painel, Missões do dia, Mensalidades, Acessos, Piscina ao vivo (turmas e lotação) e os agentes.

## 2. Encontrar o que não está profissional
Passar tela por tela (pc e celular, claro e escuro) e listar em `prompts/revisao-profissional.md` tudo que parecer improvisado e corrigir em seguida:
- textos: português correto, tom igual em todas as telas, sem termos técnicos, datas e valores em formato brasileiro;
- números: conferir cada total com o Next Fit (mesmo período e com a regra nova);
- estados: carregando, vazio, erro e sem conexão com o Next Fit bem resolvidos em todas as telas;
- layout: nada pulando quando os dados chegam (CLS das telas Agentes e Base), alinhamentos, espaços, ícones e tamanhos iguais;
- agentes: o que cada um faz, o que pede aprovação e os avisos, sem repetir nem contradizer;
- segurança e privacidade: sessão, permissões por papel, nenhum dado de aluno em logs, prints ou GitHub;
- código: partes duplicadas, erros silenciosos, testes faltando nas regras de dinheiro e frequência;
- PC: vigia, backup e reinício automático conferidos e explicados no GUIA.

## 3. Pronto quando
- Regra dos ativos aplicada e testada em todas as telas e agentes.
- Fontes novas do Next Fit lidas, testadas e mostradas.
- Lista de revisão sem itens abertos (ou com motivo anotado).
- Auditoria visual 0 problemas, Lighthouse celular ≥ 90 e acessibilidade 100 em todas as telas, testes, typecheck e build passando.
- Prints antes/depois na vitrine (8090); prints da Central real só em `C:\CentralArena\prints`.
- `progresso.md`, `decisoes.md` e `GUIA.md` atualizados, commits pequenos no PR 1 e um resumo curto ao Fabiano: o que mudou, o que entrou do Next Fit, quantos alunos ativos agora (só o número) e o que falta.

## Regras de design que continuam
Time sem ranking, modo texto, contraste AA, reduzir movimento, no máximo +60 KB gzip na tela inicial, mapa e Piscina ao vivo iguais, sem professora.

## Proibições (continuam valendo)
- No Next Fit, só leitura. Nada de gravar, editar, cobrar ou enviar por ele.
- Não enviar nada a alunos, clientes ou redes sociais.
- Não fazer merge na `main`, não usar force-push, não apagar arquivos, branches, backups ou dados.
- Dados e fotos de alunos só dentro da Central: nunca no GitHub, Slack, Meshy ou prints públicos.
- Ignorar o jiu-jítsu. Não gastar dinheiro nem créditos. Não mudar o texto de atendimento.
- Nunca mostrar senhas, tokens nem o `.env`. Em captcha ou código de verificação, parar e avisar.
- Só perguntar se custar dinheiro, for irreversível, precisar de login à mão ou envolver o texto de atendimento. No resto, decidir, anotar e seguir.

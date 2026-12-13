# Prompt: terminar o agente Next Fit (coleta em tempo real, só leitura)

Cole este texto numa sessão do Claude Code aberta neste PC, na pasta `C:\central-arena`. Responda sempre em português do Brasil.

---

Você é o desenvolvedor responsável pela Central Arena (repositório `tiog7/central-arena`, branch `claude/project-thread-n4qzl4`, PR 1). A Central roda só neste PC Windows, no modo nativo, sem Docker: PostgreSQL 16 na porta 5433, e API, agentes, site e vigia rodando com Node. Leia o `GUIA.md` (seção "Rodar só neste PC") e o `deploy\pc\` antes de começar.

## Objetivo

Terminar o **agente Next Fit**: um serviço com uma única função, que é coletar os dados do Next Fit e trazê-los para a Central o mais perto possível do tempo real. Ele não decide nada, não escreve mensagens e não fala com alunos. Só lê e grava na Central.

O agente é o robô `workers/nextfit`. Para esta tarefa, o Fabiano autoriza mudar o código de `workers/nextfit`, desde que tudo continue **só leitura** (veja as regras abaixo).

## Onde parou (13/12/2026)

- O robô liga pela tarefa "Central Arena" (`deploy\pc\robo.ps1` → `deploy\pc\robo-windows.mjs`). Ele usa o Chrome do PC sem janela e guarda a sessão em `C:\CentralArena\sessao-nextfit`. O login vem de `NEXTFIT_USUARIO` e `NEXTFIT_SENHA` no `.env`, que já estão preenchidos. Nunca mostre esses valores, nem os copie para outro lugar.
- As quatro leituras falham. O log está em `C:\CentralArena\logs\robo-AAAA-MM-DD.log` e a tabela é `"Leitura"`:
  - aulas: "a tela /agenda não carregou os dados esperados"
  - acessos e mensalidades: "campo de filtro 'Data inicial' não encontrado"
  - estoque: "a tela /produtos não carregou os dados esperados"
- O log nunca mostrou "sessão expirada, entrando de novo". Então a suspeita principal é que o robô **nunca entrou** no Next Fit. A tela de login pode não ter o `input[type=password]` visível em `/inicio` quando o `networkidle` termina (redireciona depois, carrega tarde, ou pede verificação extra), e depois disso todas as telas caem no login.
- O tempo real já existe do lado da Central: `apps/api/src/tempoReal.ts` avisa os apps abertos (por SSE) quando uma `Leitura` termina com sucesso. Basta o agente gravar leituras boas com mais frequência.

## Passos

1. **Diagnóstico, sem expor dados.**
   - Crie um modo de diagnóstico (`NEXTFIT_DIAGNOSTICO=1`) que, quando uma leitura falha, guarda em `C:\CentralArena\diagnostico\` a URL final, o título, um print da página e a lista de URLs `api.nextfit.com.br` que a tela pediu (só o caminho, sem query com dados).
   - Essa pasta nunca vai para o GitHub. Ponha-a no `.gitignore` e não mande esses prints em relatório: eles têm dados de alunos (regra 9 da Lei).
   - Rode o robô uma vez (`pnpm robo:uma-vez` com o `.env` carregado, como em `deploy\pc\robo.ps1`) e leia os prints você mesmo para descobrir a causa.
2. **Login robusto.**
   - Detecte a tela de login pela URL e pelo campo de senha, esperando o campo aparecer (`waitFor`, com tempo limite). Não confie só no `networkidle`.
   - Confirme que entrou: a URL saiu do login e apareceu algum elemento da área logada.
   - Se o Next Fit pedir verificação extra (código, captcha), **pare**. Registre o erro "Next Fit pediu verificação: o Fabiano precisa entrar uma vez à mão" e avise pelo vigia (ntfy e alerta no app). Nunca tente passar por captcha.
   - Crie `deploy\pc\entrar-nextfit.cmd`, que abre o Chrome **com janela** no mesmo perfil `C:\CentralArena\sessao-nextfit` para o Fabiano entrar uma vez à mão. Depois disso o robô reaproveita a sessão.
3. **Coleta "em tempo real".** O Next Fit não avisa sozinho, então chegue perto disso assim:
   - Mantenha **uma aba aberta e logada** o tempo todo, em vez de abrir e fechar telas a cada leitura.
   - Depois de descobrir (pelo diagnóstico) os endpoints JSON que as telas usam, leia esses mesmos endpoints com `GET` de dentro da página logada (`page.evaluate(fetch)` com as credenciais da própria sessão). Use telas e filtros só como plano B.
   - Frequência com a Arena aberta (6h às 22h): acessos a cada 1 minuto, aulas a cada 2 minutos, mensalidades a cada 15 minutos e estoque a cada 30 minutos. Fora do horário, tudo a cada 30 minutos. Ponha os intervalos em `config.ts`.
   - Grave só quando mudou (compare um hash da resposta). Leitura sem mudança atualiza o batimento, mas não acorda os apps.
   - Se o Next Fit responder 401/403, refaça o login uma vez. Se responder 429 ou der erro, espere mais (backoff até 30 minutos) e não insista.
   - Com uma leitura nova gravada, o `tempoReal` da API já avisa os apps. Se a demora for maior que 5 segundos, baixe o `intervaloMs` do vigia do tempo real para 3 segundos.
4. **Só leitura, sempre.** Mantenha e teste o bloqueio: qualquer pedido ao `nextfit.com.br` que não seja `GET` é abortado, inclusive os `fetch` feitos pelo `page.evaluate`. O único `POST` permitido é o do formulário de login, e só antes de entrar. Escreva um teste que prove que `POST`, `PUT`, `PATCH` e `DELETE` são bloqueados depois do login.
5. **Testes.**
   - Atualize `workers/nextfit/test` com respostas de exemplo **inventadas** (sem dados reais). Cubra o novo agendador, a comparação por hash, o login (simulado com uma página local), o bloqueio de escrita e o backoff.
   - Rode `pnpm test`, `pnpm typecheck` e `pnpm --filter @arena/web build`, com `DATABASE_URL` apontando para `arena_test` na porta 5433 (veja `deploy\pc\comum.ps1`).
6. **Conferir ao vivo.**
   - Religue com `deploy\pc\parar.cmd` e `iniciar.cmd`. Depois, confirme na tabela `"Leitura"` que as quatro fontes ficaram `ok = true`.
   - Confira que os acessos novos aparecem na Central em até cerca de 1 minuto.
   - Mostre só contagens (por exemplo, "acessos: 37 lidos"), nunca nomes.
7. **Entregar.**
   - Atualize o `GUIA.md` dizendo de quanto em quanto tempo cada dado chega e o que fazer se o Next Fit pedir login.
   - Faça commits pequenos e push na branch. Não faça merge, não use force-push e não apague nada.
   - No fim, mande um resumo curto: causa encontrada, o que mudou, a frequência real medida e o que depende do Fabiano.

## Proibido

1. Nada que grave, mude ou apague dados ou configurações no Next Fit. Só consultas (`GET`).
2. Não enviar nada a alunos, clientes ou redes sociais.
3. Não colocar dados de alunos, pagamentos ou acessos fora da Central: nem no GitHub, nem em prints de relatório, nem em logs com nomes.
4. Não mostrar nem copiar a senha do Next Fit. Não tentar passar por captcha ou verificação em duas etapas.
5. Não gastar dinheiro e não abrir portas no roteador.
6. Ignorar o jiu-jítsu.

## Quando parar e perguntar

Só se o Next Fit pedir verificação que exija o Fabiano, se a única saída for uma API paga ou oficial com contrato, ou se a frequência pedida causar bloqueio (429) mesmo com o backoff. Nos outros casos, escolha a melhor opção, anote o motivo e siga.

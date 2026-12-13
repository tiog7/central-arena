# Decisões técnicas e visuais

- **Slack por webhook de entrada, e não por bot com token.** O webhook só posta num canal escolhido na hora de criar e não lê nada. É o menor poder possível, combina com "não poste em outros canais" e é gratuito.
- **GitHub sem o conector.** O conector não chega a esta sessão, então CI e modelos vão como arquivos no repositório (o push funciona). Para labels, issues e descrição do PR uso o `gh` (gratuito, oficial). O login é à mão pelo Fabiano; os comandos ficam prontos em `deploy/pc/github-organizar.ps1`.
- **whisper.cpp binário oficial (b5907, CPU, sem CUDA).** O Ryzen 5600G não tem placa NVIDIA. O binário oficial evita instalar compilador. O modelo `ggml-small` (cerca de 466 MB) é um bom equilíbrio entre qualidade em português e tempo.
- **Slack: a primeira mensagem é aprovada pelo Fabiano dentro da Central** (Minha conta > Avisos no Slack). O botão mostra o rascunho e um exemplo do resumo com os números do momento. Antes do "Aprovar", o laço de avisos não envia nada, nem com o webhook configurado. Só o dono vê e liga.
- **Resumo das 7h e das 21h só no horário certo.** Se o PC estava desligado na hora, o resumo não sai atrasado, para não chegar um "Bom dia" às 10h.
- **"Next Fit pediu login" vai ao Slack na hora** (a partir da leitura com erro de login), sem esperar os 10 min do vigia.
- **CI:** o workflow já existia. Acrescentei typecheck, cancelamento de execuções repetidas da mesma branch e tempo máximo, para não gastar a cota grátis à toa.
- **Vitrine em localhost:8090 com dados inventados** (`deploy/pc/vitrine.ps1`, banco `arena_test`). A auditoria e os prints que podem sair do PC usam só ela. O `?exemplo=cheio` só existia no mapa; a vitrine cobre as 14 telas.
- **Cor da marca como texto:** novo token `--marca-texto` (e `--marca-texto-forte`), que clareia no escuro. A causa dos 31 erros de contraste era que os ajustes do escuro só valiam com o tema forçado, e não quando o aparelho está no escuro (tema automático).
- **Salas do mapa:** o nome lido pelo leitor de tela começa pelo texto visível (WCAG 2.5.3), e o detalhe vai num texto só para leitor de tela.

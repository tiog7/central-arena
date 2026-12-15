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
- **Painel "Como a Arena está" como página própria** (`#painel`, segunda no menu), com a rota `/painel` só de agregados. O mapa continua sendo a tela inicial (é o jogo), e o painel é o "num olhar". No celular, a barra de baixo ficou com Arena, Painel, Missões e Piscina; Mensalidades foi para "Mais", porque o painel já resume as mensalidades.
- **Gráficos sem biblioteca** (SVG próprio, 3,7 KB gzip, carregado só ao abrir a página). Ocupação em barras horizontais de uma cor (o comprimento é o dado; ≥ 90% em tom mais forte). Entradas em colunas desta semana (azul) × semana passada (cinza neutro), com legenda. Mensalidades numa barra segmentada com as cores de situação, sempre com ícone e texto. Agentes em barras com a cor de cada personagem e o nome ao lado.
- **Valores em reais só para o dono** também no painel: a API nem manda os valores para a recepção.
- **Meshy: sem geração.** O login funcionou (100 créditos de saldo), mas a API respondeu que o plano grátis não cria tarefas e pede um plano pago. Pela regra "não gaste dinheiro", não assinei nada: a arte continua na pixel art própria, e a direção de arte (`direcao-de-arte.md`) fica pronta para quando houver plano. Nenhum crédito foi gasto.
- **Compressão no servidor do PC** (brotli ou gzip em memória, em `deploy/pc/servidor-web.mjs`). Era o maior ganho do Lighthouse: cerca de 237 KB a menos por carga. Desempenho no celular passou de 72–81 para 91–93 em 14 das 15 telas.
- **Piscina ao vivo: 82 no Lighthouse.** O cenário da piscina é desenhado pixel a pixel numa tarefa de cerca de 450 ms ao abrir. Fica registrado como pendente: levar esse desenho para um Worker (OffscreenCanvas) ou guardar o cenário pronto. A acessibilidade dela é 100.

## Etapa D (13/12/2026, noite): Arena realista e hub atual
- **Arte no Blender, não no Meshy.** A API do Meshy recusa o plano Free (`plan_upgrade_required`); o site está logado no navegador do PC, mas numa janela pop-up que eu não posso controlar. Pedi ao Fabiano para fechá-la. Enquanto isso, a maquete foi feita no Blender (grátis, local), por script, sem texturas baixadas: tudo procedural (ladrilhos, madeira, água, cáusticas). Nenhum crédito do Meshy foi gasto.
- **Mesma geometria do mapa.** A câmera do Blender reproduz exatamente a projeção 2:1 do mapa antigo (conferido: os 4 cantos caem nos mesmos pixels), então os botões das salas e os postos dos agentes não mudaram.
- **Imagens, não 3D no navegador.** O app mostra WebP prontos (60 KB por período); nenhum JS de 3D. A pixel art continua como opção em Minha conta > Jeito de usar.
- **Tela de entrar com a maquete.** Isso tirou o motor da piscina do pacote principal: 94 → 76 KB gzip para todas as telas.
- **Piscina ao vivo continua em pixel art**, agora montada em fatias depois que a página aparece (Lighthouse 82 → 93). Trocar a cena da piscina por arte 3D com os nadadores é o próximo passo grande (precisa refazer as camadas de profundidade).
- **Dependências:** atualizadas só as de mesma versão principal (React 19.3, Fastify 5.12, @fastify/cookie e cors, bcryptjs, tsx). As que mudam de versão principal (Prisma 7, Vite 8, TypeScript 7, Vitest 5, jsdom 31, @fastify/jwt 10) ficaram para depois, porque mudam APIs e o app de verdade roda deste código. O Playwright do robô do Next Fit não foi mexido.

### Maquete igual ao local real (pedido do Fabiano, 13/12 à noite)
- A piscina da maquete e da Piscina ao vivo seguem as fotos do local: piscina única e comprida, sem raias nem boias, tanque pintado de azul-claro, corrimão de metal na borda, capa térmica azul enrolada no carretel, piso de cacos de pedra, pilares e treliças azul-claros, poltronas de bambu com almofada cinza sob um toldo, alambrado com tela verde-escura, parede cinza com cadeiras brancas, tatames EVA, pranchas e espaguetes, porta do vestiário e bandeirolas cinza-escuro e turquesa.
- O painel de LED usa a imagem do logo que já está no repositório (`apps/web/public/logo.jpg`), sem redesenhar: só recortado no círculo e aceso.
- As fotos de referência têm alunos: ficam só na conversa, nunca no repositório nem em prints públicos (regra 9).
- Na Piscina ao vivo, treliças e bandeirolas viram uma camada da frente (passam por cima das pessoas) e os pilares entram na ordem de profundidade. As raias continuam existindo para os nadadores, só não aparecem.
- A aba do Meshy fica com o Fabiano. Quando os GLBs chegarem em Downloads, eu importo (professor como base dos 8 agentes) e registro o crédito CC BY 4.0.

## Etapa E (13/12/2026, noite): design com o material do Meshy
- Material usado: a pasta ARENA do Fabiano (lido e copiado para `C:\CentralArena\meshy\lote-1\`, nada apagado lá). As planilhas de chamada da pasta têm dados de alunos e não foram copiadas nem usadas.
- Salão da piscina: das três versões do Meshy (arena-diorama, v2, v3) a v3 é a mais nova e completa, mas tem telhados grandes por cima da piscina e outra medida de tanque. Fica a piscina do Blender (já igual ao local real, com o logo original no LED) e entram dela as ideias da v3: piso de pedra em toda a Arena, pilares e treliças azul-claros, bandeirolas.
- Salas: recepção, vestiário, almoxarifado, escritório (financeiro), sala da equipe e estúdio do Meshy (cada uma só tem uma versão). Entram na maquete os móveis e objetos de cada uma, girados e na escala de cada sala; piso, paredes e faixas são os da maquete, para o mapa ficar com as mesmas paredes baixas e sem esconder as salas de trás. O que fica pendurado numa parede que no mapa é mureta sai junto.
- Recepção: o balcão, o computador e as catracas são os do Meshy; o painel com o logo original (imagem do repositório), o sofá, as plantas e o tapete continuam.
- Sem professora (lembrete do Fabiano, 20h51): os 8 agentes seguem com o professor aprovado.
- Mapa e Piscina ao vivo iguais (pedido do Fabiano, 21h01): a Piscina ao vivo sai do mesmo script e dos mesmos blocos da maquete (materiais, peças, logo), recortada só na piscina, em dia e noite como o mapa. `node arte/gerar.mjs` gera os dois juntos sempre.
- A luz da Piscina ao vivo agora vem pronta do Blender (imagens de dia e de noite) em vez de misturar cores no navegador: fica igual ao mapa e o celular não trava.
- GLBs do Meshy ficam fora do GitHub (pesados e com licença própria); os scripts procuram em `C:\CentralArena\meshy\lote-1` (ou `$env:MESHY_DIR`). Sem eles, a maquete sai só com as peças do Blender (`$env:SEM_MESHY="1"`).

## Etapa F (14/12/2026): só alunos ativos
- Pedido do Fabiano: daqui pra frente só contam alunos ativos. Aluno inativo e mensalidade vencida há mais de 30 dias ficam fora de contas, listas, avisos, agentes e telas. Nada é apagado; o filtro fica num lugar só (API) e vale para tudo.
- Situação do aluno vem da lista de clientes do Next Fit (ClienteParametro.Status: 1 ativo, 2 bloqueado, 3 inativo), lida de hora em hora, só leitura. Bloqueado continua contando: em geral é uma mensalidade recente em aberto, e o que tiver mais de 30 dias já sai pela regra.
- O que já foi recebido continua contando, mesmo de quem ficou inativo depois: é dinheiro que entrou (gráfico de recebidos e caixa do mês).
- A regra fica em `packages/db/src/regras.ts` (`mensalidadesQueContam` e `mensalidadeConta`), com teste; API, Painel, Progresso, Financeiro e Gerente usam a mesma.
- A conquista "Mês sem atraso longo" passou a olhar atraso acima de 7 dias (com a regra, acima de 30 dias seria sempre zero).
- Efeito no Financeiro: mensalidade com mais de 30 dias sai da Central, então o aviso "conversar com o aluno" (Lei 6, que era depois de 30 dias) não aparece mais. Decisão do Fabiano (15/12/2026): o aviso "conversar com o aluno" vem aos 20 dias de atraso, e a equipe tem 10 dias para conversar antes de a mensalidade sair da Central. De 8 a 19 dias continua o lembrete de "atrasada"; o texto dos lembretes não mudou (`AVISO_PESSOA_DIAS` em workers/agentes/src/financeiro.ts).
- Acessos: o Next Fit mudou o relatório (o código do acesso agora é CodigoContratoClienteAcesso) e a leitura falhava desde 13/12. Consertado.
- Turmas da semana: lidas da tela Ocupação (grade de horários) de hora em hora; mostram alunos e vagas por horário. Jiu-jítsu fica fora.
- Indicadores do Next Fit (15/12/2026): lidos do painel gerencial a cada 6 horas, do último mês fechado, da academia inteira (o painel não separa modalidade; está escrito na tela). Evasão, renovação, alunos em risco e tempo médio para todos; receita, vendas e ticket médio só para o dono. Custo de aquisição vem zerado e ficou fora.
- Ficou para depois no Next Fit: inadimplência do painel financeiro (a Central já calcula a sua, com a regra dos ativos), contratos/planos e caixa.

## Etapa G (15/12/2026): caixa da recepção
- Caixa só leitura no Next Fit: a Central nunca abre, fecha, lança nem estorna nada lá. A conferência da recepção fica só na Central.
- Formas de pagamento do Next Fit: 1 crédito, 2 débito, 3 dinheiro, 10 PIX ou depósito (conferido com o resumo do caixa). Tipos: 1 entrada, 2 retirada (sangria), 3 abertura.
- Quem pagou: o lançamento de origem 7 (conta a receber) traz o código da mensalidade; a Central usa o nome do aluno que já tem. Outros lançamentos aparecem como "Retirada do caixa" ou "Outro lançamento".
- Dinheiro esperado na gaveta: o "saldo em dinheiro" do caixa aberto; se o caixa foi fechado há menos de 3 h, o troco deixado nele.
- Tolerância da conferência: R$ 1,00 (moedas). Acima disso, o aviso ao Fabiano é alerta.
- Reais (valores, saldos, diferença e cédulas) só para o dono; a recepção vê quem pagou, a forma, o horário e o próprio total contado.
- Desconto fora do comum: 25% ou mais do preço cheio e pelo menos R$ 20. Só o dono vê.
- Aniversariantes: só a contagem; nomes e telefones ficam no Next Fit.
- Planos encerrados por motivo: "Automático" quer dizer que venceu e não renovou; os outros motivos são cancelamentos.
- Falhas do robô: a tela mostra uma frase curta; a mensagem técnica fica no log do robô.


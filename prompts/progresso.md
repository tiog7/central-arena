# Progresso (ler primeiro ao voltar)

## Etapa G: caixa da recepção e Next Fit mais perto (15/12/2026, desde 18h40)
Pedido do Fabiano: trazer todos os dados importantes do Next Fit e fiscalizar a Arena por completo, inclusive o caixa da recepção (quem pagou, forma de pagamento, quanto tem no caixa), com algum recurso de interação. Prompt em `prompts/etapa-g-caixa.md`.

### Feito
- Robô lê o caixa da recepção no Next Fit, só leitura: caixa aberto a cada 5 min (lançamentos e resumo) e histórico de caixas de hora em hora. Somas conferidas com o resumo do próprio Next Fit.
- Cada recebimento é ligado à mensalidade (o código do lançamento é o da conta a receber): a tela mostra quem pagou, a forma e o horário.
- Tela **Caixa** (menu Mais): caixa aberto, recebimentos por forma de pagamento, lançamentos, pontos de atenção e caixas anteriores. Valores em reais só para o dono; a recepção vê quem pagou e a forma.
- Conferência: a recepção conta as cédulas e moedas na tela; a Central soma e compara com o dinheiro que o Next Fit diz que está na gaveta. Fica guardado quem contou, quando e quanto. O Fabiano recebe um aviso (alerta se não bateu) e aprova ou comenta. Nada é lançado no Next Fit.
- Conferências automáticas: abertura diferente do troco deixado no caixa anterior, caixa aberto há mais de 14 h, lançamento que não é recebimento nem retirada (possível estorno) e retiradas do caixa.
- Vendas do mês (Financeiro > Vendas, a cada 30 min) com desconto; desconto de 25% ou mais (e pelo menos R$ 20) aparece marcado e vira ponto de atenção (só dono).
- Painel operacional do Next Fit (a cada 6 h): ocupação das turmas, planos a vencer, planos encerrados por motivo (venceram sem renovar ou cancelados: perda de renda, mudança de endereço…), aniversariantes (só a contagem) e avaliações físicas vencidas. Aparecem em "Como a Arena está".
- Falhas do robô com texto curto para a equipe ("O Next Fit não respondeu agora. O robô tenta de novo sozinho."); o detalhe técnico continua no log.
- Piscina ao vivo leve no celular: o cenário é montado num Worker (fora da tela principal) e as telas não ligam a aceleração de vídeo na primeira pintura; quadros mais espaçados em aparelho lento. Lighthouse celular ficou entre 89 e 92 em quase todas as rodadas (antes variava de 70 a 88).
- Consertado: a Piscina ao vivo só mostrava quem estava na água a partir da leitura seguinte; agora começa com as pessoas.
- Central do PC religada com backup antes (`C:\CentralArena\backups`), nada apagado.

### Ficou para depois
- Avaliações físicas e treinos: o Next Fit da Arena não usa (contagem zero); a Central mostra só se aparecer.
- Frequência por professor: o painel do professor do Next Fit não separa por professor; fica para quando houver relatório com esse corte.

## Etapa F: Central profissional e só alunos ativos (14/12/2026, desde 13h40)
Pedido do Fabiano: prompt para aperfeiçoar tudo e tirar o máximo do Next Fit; daqui pra frente só alunos ativos (inativos e mensalidades vencidas há mais de 30 dias não contam). Prompt em `prompts/etapa-f-profissional.md`.

### Feito
- Robô lê a situação dos alunos (ativo, bloqueado, inativo) e a lotação das turmas da semana, só leitura.
- Regra única dos ativos (packages/db/src/regras.ts) em Mensalidades, Painel, Progresso, Financeiro e Gerente; Mensalidades diz quantas ficaram de fora.
- Leitura de acessos consertada (o Next Fit mudou o relatório em 13/12).
- Piscina ao vivo: seção "Turmas da semana" (alunos, vagas, lotadas).
- Agentes 76 → 93 e Base 72 → 93 no Lighthouse; Base com esqueleto, tela vazia e confirmação antes de remover; aviso técnico de notificações trocado por texto simples.
- Lei 6: o aviso "conversar com o aluno" passou a vir aos 20 dias de atraso (decisão do Fabiano, 15/12/2026).
- Contagem no Next Fit hoje (só números): 182 ativos, 103 bloqueados, 319 inativos (todas as modalidades).

- Indicadores do último mês fechado do Next Fit no "Como a Arena está" (robô lê a cada 6 horas; reais só para o dono).
- Revisão profissional registrada em prompts/revisao-profissional.md.

### Falta
1. Ligar na Central de verdade: backup, três migrações no banco real (alunos ativos, turmas, indicadores) e religar API, robô e agentes (pedi o ok do Fabiano).
2. Piscina ao vivo no Lighthouse do celular varia entre 72 e 88 (ver prompts/revisao-profissional.md).

## Etapa E: design com o material do Meshy (13/12/2026, desde 20h50)
Pedido do Fabiano: usar o melhor e mais novo do Meshy (pasta ARENA), seguir no Blender e não perder o sentido da Central (organizar a Arena e entender a empresa). Só design.

### Lembretes do Fabiano
- 20h51: não precisa de professora (os 8 agentes saem só do professor aprovado).
- 21h01: atualizar tudo junto. O mapa da Arena e a Piscina ao vivo usam a mesma cena do Blender e a mesma arte e ficam iguais; a Piscina ao vivo mostra só a piscina (mesma luz, materiais, logo, dia e noite).

### Feito
- Maquete do mapa com as 6 salas do Meshy (recepção, vestiário, almoxarifado, financeiro, equipe, estúdio) e piso de pedra em toda a Arena; dia e noite renderizados.
- Piscina ao vivo: dia e noite feitos no Blender (mesma regra do mapa: noite das 18h36 às 6h); cópias em 2x para o celular; a luz não é mais misturada no navegador; a água em pixel não é mais montada quando a arte 3D está ligada.

### Conferido (21h)
- Auditoria visual: 0 problemas em 57 telas. Testes 41 ok, typecheck e build ok, JS da tela inicial igual (87 KB gzip).
- Lighthouse celular: acessibilidade 100 em todas. Desempenho 92 a 93 na maioria; Piscina ao vivo foi de 61 para 67 a 90 (varia entre rodadas; o resto é o carregamento da página, igual no modo sem 3D).
- Abaixo de 90 por causa de cartões que pulam quando os dados chegam (CLS), não da arte: Agentes (76, CLS 0,35 na fila de aprovação) e Base da Arena (72, CLS 0,55 no formulário). Arena e Painel ficaram em 87 e 88 nesta rodada.

### Pendências da Etapa E
1. Reservar a altura da fila de aprovação (Agentes) e do formulário (Base) para não pularem; rodar Lighthouse de novo.
2. Alunos do Meshy (crawl, hidro, criança com prancha, bebê) quando chegarem: rig, loops e maquete com e sem pessoas.
3. Arte nova também em Progresso e nas telas vazias (hoje usam os objetos 3D já feitos).

## Etapa D: Arena realista e hub atual (13/12/2026, desde 19h06)
Prompt: `prompts/arena-realista.md` e `prompts/etapa-d-arena-realista.md`.

### Feito
- Blender 5.3 instalado. Maquete 3D da Arena por script (`arte/maquete.py`), mesma projeção do mapa; dia e noite em WebP.
- Agentes em 3D (3 poses) e retratos 3D (acordado/descansando) — `arte/agentes.py`. Objetos das telas vazias — `arte/objetos.py`. Tudo gerado por `node arte/gerar.mjs`.
- Mapa: maquete de fundo, agentes e marcas de estado por cima, brilho da água; pixel art como opção em Minha conta.
- Tela de entrar com a maquete (pacote principal 94 → 76 KB gzip).
- Piscina ao vivo: cenário em fatias e telas auxiliares na memória comum (Lighthouse 82 → 93).
- Barra de comando Ctrl+K. React 19.3, Fastify 5.12, tsx atualizados.
- Auditoria AA: 0 problemas em 57 combinações.

### Feito depois (13/12, 20h)
- Piscina ao vivo e maquete do mapa refeitas como o local real (fotos do Fabiano): piscina comprida sem raias, tanque azul-claro, corrimão, capa térmica no carretel, piso de cacos de pedra, pilares e treliças azul-claros, poltronas de bambu com almofada cinza sob toldo, alambrado verde-escuro, parede cinza com cadeiras brancas, tatames EVA, pranchas, espaguetes, porta do vestiário, bandeirolas cinza-escuro e turquesa e painel de LED com o logo (imagem do repositório). `arte/piscina.py` e `arte/maquete.py`.
- Piscina ao vivo: motor desenha a arte 3D (fundo, 4 quadros de água, pilares na ordem de profundidade, treliças e bandeirolas por cima), céu liso; sem arte, volta a pixel art.
- Professor do Meshy (`C:\CentralArena\meshy\professor\staff-male.glb`, aprovado) virou a base dos 8 agentes: esqueleto feito no Blender, camisa na cor da função, cabelo variado, 5 poses e loop de 4 quadros (`arte/professor.py`). No mapa a animação só carrega depois da tela e não aparece com "reduzir movimento".
- Crédito ao Meshy (CC BY 4.0) no GUIA e em Minha conta.
- Botão Procurar com nome no celular (achado da auditoria). Scripts de qualidade param se a vitrine estiver vazia.
- Pacote principal: 87 KB gzip (React 19.3 é ~11 KB maior que o 19.1; ainda abaixo dos 94 KB de antes da etapa).

### Pausa pedida pelo Fabiano (20h18) enquanto ele gera no Meshy
Não mexer na aba do Meshy. Voltar só quando ele disser que pode seguir.

### Pedido único ao Meshy (enviado ao Fabiano às 19h43, ~273 de 300 créditos)
1 salão da piscina como o local real (painel de LED com círculo em branco), 2 moça da equipe (pose A), 3 adulto nadador, 4 mulher da hidro com halteres, 5 criança com prancha verde, 6 bebê com colete e boia (alunos em pose A, para eu fazer o esqueleto), 7 recepção. Se faltar crédito: sai a recepção, depois a moça.
Ao chegar: salão no mapa e na Piscina ao vivo (misturar com o do Blender, logo verdadeiro no painel); moça + professor dividem os 8 agentes; alunos com esqueleto e loops; recepção na sala do mapa. Vigia dos Downloads ligado (só olha, não mexe).

### Também feito antes da pausa
- Painel pequeno com o logo atrás do balcão da recepção em `arte/maquete.py` (falta renderizar: `$env:SO="maquete"; node arte/gerar.mjs`).
- Auditoria e Lighthouse da vitrine rodando quando pausei; conferir o resultado ao voltar (saída em `C:\CentralArena\prints\visual\lighthouse`).

### Pendências (nada esquecido)
1. Importar do Downloads para `C:\CentralArena\meshy\` (uma pasta por peça, nunca no GitHub):
   - maquete do local, se vier boa: misturar com a do Blender;
   - alunos genéricos: adulto no crawl (touca e óculos), mulher na hidroginástica (halteres de espuma), criança ~7 anos com prancha verde, bebê ~2 anos com boia e colete;
   - 6 ambientes: recepção (balcão, catraca, painel pequeno com o logo), vestiário, almoxarifado, escritório (financeiro), sala da equipe, canto do estúdio. Usar nas salas do mapa.
2. O que não vier por falta de créditos: fazer no Blender no mesmo estilo e cores (piso de pedra, azul #4A8FD0, azul-claro #8CCFF5, cinza #6B7A8C); para alunos que faltarem, manter a figura atual.
3. Alunos na maquete: versão com pessoas e versão sem pessoas.
4. Alunos na Piscina ao vivo: sprites 3D com rig e loops no Blender (braçada de crawl, pernada com prancha, hidro com halteres, bebê boiando); natação nas raias, hidro junto da professora, criança e bebê nas turmas infantis; quem chegou cedo espera na borda; nomes só dentro da Central. WebP leve, carrega sob demanda, "reduzir movimento" mostra a pose parada.
5. Auditoria final (axe + layout, 57 combinações), Lighthouse celular ≥ 90 e acessibilidade 100 em todas as telas (rodar com a vitrine recarregada: `deploy\pc\vitrine.ps1`), prints antes/depois, GUIA, push e resumo ao Fabiano (o que mudou, instalado, Meshy usado, o que depende dele).
6. Rebuild do web da Central real (`apps/web` build) para ela mostrar a arte nova.
7. Regra 9: as fotos de referência têm alunos; ficam só na conversa/PC, nunca em commit ou print público.
8. Dependências de versão principal (Prisma 7, Vite 8, TS 7, Vitest 5): uma por vez, em branch separada.

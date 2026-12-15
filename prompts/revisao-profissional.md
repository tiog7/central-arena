# Revisão profissional da Central (Etapa F, 14 e 15/12/2026)

O que foi conferido tela por tela, o que mudou e o que ainda falta. Regras de sempre: equipe sem ranking, modo texto,
contraste AA, movimento reduzido, no máximo +60 KB gzip, Lighthouse no celular ≥ 90 de desempenho e 100 de acessibilidade,
mapa e Piscina ao vivo com a mesma cena, sem professora.

## Feito
- Números com contexto: Mensalidades diz quantas ficaram de fora pela regra dos ativos; os indicadores do mês dizem o que
  cada número mede e comparam com o mês anterior em texto (não só cor).
- Telas que pulavam ao carregar: Agentes (76 → 93) e Base da Arena (72 → 93). O aviso "Atualizado agora" saiu do fluxo.
- Base da Arena: esqueleto ao carregar, tela vazia com orientação, erro de carga visível e confirmação antes de remover.
- Textos técnicos trocados por texto simples: notificações (Minha conta), dados incompletos, sem conexão e erro genérico.
- Piscina ao vivo: a cena é montada em partes, sem tarefa longa no carregamento.
- Lei 6: o aviso "conversar com o aluno" vem aos 20 dias de atraso (decisão do Fabiano, 15/12/2026).
- Testes de dinheiro e presença: regra dos ativos (API), lembretes e avisos do Financeiro (agentes), leitura de clientes,
  turmas e indicadores (robô), indicadores sem reais para a recepção (API).

## Falta
- Piscina ao vivo no Lighthouse do celular varia entre 72 e 88. No navegador de verdade não há tarefa longa na página;
  o que pesa é a placa de vídeo desenhando a cena pela primeira vez, que o Lighthouse às vezes conta.
- Mensagens de falha do robô do Next Fit (tela Piscina ao vivo > Leitura do Next Fit) ainda citam o endereço da tela;
  servem para o suporte, mas podem ganhar um texto mais curto para a recepção.

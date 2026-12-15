# Central Arena

Sistema de agentes de IA e painel da **Arena Petrovale** (natação e hidroginástica). Usado só pelo Fabiano e pela Jaqueline.

## Fase 1: fundação

- Login do Fabiano (dono) e da Jaqueline (recepção), com troca de senha e proteção contra tentativas repetidas.
- **Lei da Arena** com versões: todos leem, só o Fabiano publica uma versão nova, com motivo e histórico.
- **Base da Arena** editável: turmas e horários, preços, regras da piscina, perguntas frequentes e tom de voz.
- **Agentes**: os 7 agentes listados, todos começando com "pede aprovação". Só o Fabiano libera.
- **Diário do time**: toda ação fica registrada com data, hora e quem fez.
- App instalável no PC e no celular (PWA), com tema claro e escuro.

## Fase 2: leitura do Next Fit

O robô (`workers/nextfit`) abre o Next Fit num navegador sem janela, com o login da Arena, e lê o que as próprias telas carregam:

| Tela | O que lê | Frequência (aberto) |
| --- | --- | --- |
| Agenda (`/agenda`) | Aulas da semana com ocupação "X de Y" | 4 min |
| Relatórios > Clientes > Acessos | Entradas de hoje (liberadas e negadas), com horário | 4 min |
| Contas a receber (`/financeiro/receber`) | Mensalidades com vencimento a partir de 01/11/2026 | 30 min |
| Estoque (`/produtos`) | Produtos e quantidade em estoque | 30 min |

Contas a receber com vencimento antes de novembro de 2026 são ignoradas (ajustável em `MENSALIDADES_DESDE`).

Garantias:
- **Só leitura.** Depois do login, todo pedido ao Next Fit que não seja consulta é bloqueado no próprio navegador.
- **Nunca apaga.** O que some da tela continua no banco. Se a tela mudar e nada puder ser lido, nada é gravado e o app mostra o alerta.
- Fora do horário (22h às 6h) tudo é lido a cada 30 minutos. Se falhar, tenta de novo em 1, 2 e 4 minutos.
- Tudo que depende das telas do Next Fit fica em `workers/nextfit/src/config.ts`.

**Calibração (primeira vez no servidor):** com `NEXTFIT_CALIBRAR=1`, rode `pnpm robo:uma-vez`. O robô grava as respostas em `amostras/` (só no servidor, nunca no GitHub) e mostra no log apenas a forma dos dados, para ajustar os nomes dos campos se preciso. Depois volte para `NEXTFIT_CALIBRAR=0`.

## Fase 3: piscina ao vivo e painéis

- **Piscina ao vivo** (tela principal): desenho original em pixel art isométrica, animado. Mostra os alunos da aula atual na água, cada um com o nome (natação nas raias, hidroginástica se exercitando junto com a professora), quem chegou mais cedo esperando na borda com o horário de chegada, o placar "X de Y alunos" do Next Fit, a turma e o professor. Quem passa na catraca entra pela porta. Entradas negadas aparecem em vermelho. Sem aula agora, mostra a próxima e um botão "Ver um exemplo".
- **Mensalidades**: recebidas, vencendo em 7 dias e atrasadas (com dias de atraso).
- **Acessos**: entradas por hora comparadas com o mesmo dia da semana passada, negadas na catraca e alunos sumidos há mais de 14 dias.
- **Estoque**: quantidade, alerta de repor e mínimo editável por produto.
- **Jiu-jitsu fica de fora** de todos os painéis (aulas, acessos e contas com "jiu" ou "bjj" no nome).
- **Horários** sempre em America/Sao_Paulo, em qualquer aparelho.

Como a entrada vira "aula": vale a aula de início mais próximo, entre as que começaram até 20 minutos antes da entrada (atraso) e as que começam até 90 minutos depois. Se o contrato diz a modalidade (natação ou hidro), só aulas dela contam.

**Tempo real:** o app abre um canal com o servidor (`/tempo-real`, Server-Sent Events). A cada 5 segundos o servidor confere se o robô terminou uma leitura nova e avisa só os painéis que mudaram; mudanças feitas no app (estoque mínimo) chegam na hora para os dois. O canal manda uma batida a cada 20 s; se ela parar, o app reabre sozinho. Ao reconectar, tudo é recarregado. O indicador "Ao vivo" / "Reconectando…" fica no menu.

## Fase 4: agentes de gestão

O processo `workers/agentes` confere a agenda a cada 30 segundos (a última rodada de cada rotina fica no banco, então um reinício não repete nem pula nada).

- **Financeiro** (8h e a cada leitura de mensalidades): prepara lembretes gentis para quem vence em até 3 dias ou atrasou; mais de 30 dias de atraso vira aviso para uma pessoa conversar. O Claude só escreve modelos de texto com marcadores (`{nome}`, `{valor}`, `{vencimento}`); nome e valor são preenchidos dentro da central.
- **Operações** (a cada 5 min): estoque abaixo do mínimo, leitura do Next Fit parada e alunos sumidos.
- **Gerente**: transforma recados em tarefas (com o Claude), lembra prazos e manda o resumo às 7h e às 21h.
- **Fila de aprovação**: nada sai para cliente sem alguém aprovar; aprovar deixa o texto pronto para a recepção mandar pelo WhatsApp dela.

## Fase 6: fábrica de conteúdo

- **Pesquisa** (segunda, 8h): sugere as pautas da semana com o Claude e busca na web, evitando assuntos já usados. Sem a chave, usa uma lista própria.
- **Produção**: escreve o roteiro da pauta aprovada, recebe o vídeo pelo app e edita com FFmpeg: corta silêncios, deixa em 9:16 (vídeo deitado ganha fundo desfocado), grava as legendas (falas do roteiro, editáveis no app) e faz a capa. Devolve para aprovação.
- **Publicação**: monta o calendário pela frequência configurada (só o Fabiano muda) e, na hora marcada, avisa a equipe com vídeo e legenda prontos. Publicar no Instagram continua manual até a integração da fase 5.
- **Memória de conteúdo**: cada post publicado com tema, data, formato e desempenho.

## Fase 7: implantação

Veja o **[GUIA.md](GUIA.md)**: servidor, domínio, HTTPS automático (Caddy), backup diário do banco, alerta no celular (ntfy) quando algo para mais de 10 minutos e o que fazer quando algo parar.

Próxima fase: 5 WhatsApp e Instagram.

## Estrutura

```
apps/web         app do Fabiano e da Jaqueline (React + Vite)
apps/api         servidor (Fastify), login, Lei, base, diário
packages/db      banco (PostgreSQL + Prisma) e seed
packages/lei     a Lei da Arena e os 7 agentes, compartilhados
workers/nextfit  robô de leitura do Next Fit (fase 2)
workers/agentes  agentes (fases 4 e 6), com a edição de vídeo
deploy/          servidor web, HTTPS, backup, vigia e instalador
```

## Onde roda

Nada roda no computador do Fabiano nem no notebook da recepção: servidor, banco e robô ficam na nuvem, ligados 24 horas.
Os dois só abrem o app no navegador (Chrome ou Edge) e podem instalá-lo como aplicativo pelo ícone de instalar na barra de endereço.
No notebook da recepção (Samsung), basta abrir o endereço do app e entrar com o login da Jaqueline.

## Colocar no ar (servidor com Docker)

Passo a passo completo no [GUIA.md](GUIA.md). Em resumo: `sh deploy/instalar.sh` num Ubuntu novo, preencher o `.env` e rodar de novo.

## Desenvolvimento

Requisitos: Node 22, pnpm 10, PostgreSQL 16.

```
pnpm install
cp .env.example .env            # preencha
export DATABASE_URL=postgresql://arena:arena@localhost:5432/arena
pnpm db:migrate && pnpm db:seed
pnpm --filter @arena/api dev    # API em :3001
pnpm --filter @arena/web dev    # app em :5173
```

Testes (usam um banco separado, com "test" no nome):

```
DATABASE_URL=postgresql://arena:arena@localhost:5432/arena_test pnpm test
pnpm typecheck
```

# Central Arena

Sistema de agentes de IA e painel da **Arena Petrovale** (natação e hidroginástica). Usado só pelo Fabiano e pela Jaqueline.

## Estado atual: fase 1 (fundação)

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

Próximas fases: 3 piscina ao vivo e painéis · 4 agentes de gestão · 5 WhatsApp e Instagram · 6 fábrica de conteúdo · 7 implantação.

## Estrutura

```
apps/web         app do Fabiano e da Jaqueline (React + Vite)
apps/api         servidor (Fastify), login, Lei, base, diário
packages/db      banco (PostgreSQL + Prisma) e seed
packages/lei     a Lei da Arena e os 7 agentes, compartilhados
workers/nextfit  robô de leitura do Next Fit (fase 2)
workers/agentes  agentes (fases 4 a 6)
deploy/          configuração do servidor web
```

## Onde roda

Nada roda no computador do Fabiano nem no notebook da recepção: servidor, banco e robô ficam na nuvem, ligados 24 horas.
Os dois só abrem o app no navegador (Chrome ou Edge) e podem instalá-lo como aplicativo pelo ícone de instalar na barra de endereço.
No notebook da recepção (Samsung), basta abrir o endereço do app e entrar com o login da Jaqueline.

## Colocar no ar (servidor com Docker)

1. Copie `.env.example` para `.env` e preencha (senhas fortes; `JWT_SECRET` com `openssl rand -hex 32`).
2. `docker compose up -d --build`
3. Abra `http://IP-DO-SERVIDOR:8080` e entre com os e-mails e senhas iniciais do `.env`. Troque a senha em "Minha conta".

Tudo reinicia sozinho se cair ou se o servidor reiniciar. O banco fica num volume e não se perde.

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

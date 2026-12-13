# Central Arena

Sistema de agentes de IA e painel da **Arena Petrovale** (natação e hidroginástica). Usado só pelo Fabiano e pela Jaqueline.

## Estado atual: fase 1 (fundação)

- Login do Fabiano (dono) e da Jaqueline (recepção), com troca de senha e proteção contra tentativas repetidas.
- **Lei da Arena** com versões: todos leem, só o Fabiano publica uma versão nova, com motivo e histórico.
- **Base da Arena** editável: turmas e horários, preços, regras da piscina, perguntas frequentes e tom de voz.
- **Agentes**: os 7 agentes listados, todos começando com "pede aprovação". Só o Fabiano libera.
- **Diário do time**: toda ação fica registrada com data, hora e quem fez.
- App instalável no PC e no celular (PWA), com tema claro e escuro.

Próximas fases: 2 leitura do Next Fit · 3 piscina ao vivo e painéis · 4 agentes de gestão · 5 WhatsApp e Instagram · 6 fábrica de conteúdo · 7 implantação.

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

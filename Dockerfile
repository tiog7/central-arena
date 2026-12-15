# Uma imagem para a API (e, nas próximas fases, os robôs e agentes).
FROM node:22-bookworm-slim AS base
RUN corepack enable && apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/db/package.json packages/db/
COPY packages/db/prisma packages/db/prisma
COPY packages/lei/package.json packages/lei/
COPY workers/nextfit/package.json workers/nextfit/
COPY workers/agentes/package.json workers/agentes/
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm --filter @arena/db generate

FROM base AS api
ENV NODE_ENV=production PASTA_VIDEOS=/dados/videos
EXPOSE 3001
# Aplica migrações pendentes e o seed (idempotente) antes de subir.
CMD ["sh", "-c", "pnpm --filter @arena/db migrate && pnpm --filter @arena/db seed && pnpm --filter @arena/api start"]

# Robô do Next Fit: usa a imagem oficial do Playwright, que já traz o Chromium e suas dependências.
FROM mcr.microsoft.com/playwright:v1.56.1-noble AS robo
RUN corepack enable
WORKDIR /app
COPY --from=base /app /app
ENV NODE_ENV=production NEXTFIT_PASTA_SESSAO=/dados/sessao-nextfit
CMD ["pnpm", "--filter", "@arena/nextfit", "start"]

# Agentes (Gerente, Financeiro e Operações): só preparam textos e avisos; nada sai para clientes sem aprovação.
# Também editam os vídeos da fábrica de conteúdo com FFmpeg (fase 6).
# Legendas faladas (jogo, etapa 6): whisper.cpp, gratuito, roda no próprio servidor (o áudio não sai da Arena).
# O modelo "small" é bom em português; troque por "base" (mais leve) ou "medium" (mais preciso) com --build-arg.
FROM debian:bookworm-slim AS whisper
ARG WHISPER_VERSAO=v1.9.6
ARG WHISPER_MODELO=small
RUN apt-get update && apt-get install -y --no-install-recommends git cmake g++ make ca-certificates curl && rm -rf /var/lib/apt/lists/*
RUN git clone --depth 1 --branch ${WHISPER_VERSAO} https://github.com/ggml-org/whisper.cpp /src \
 && cmake -S /src -B /src/build -DCMAKE_BUILD_TYPE=Release -DGGML_NATIVE=OFF -DBUILD_SHARED_LIBS=OFF -DWHISPER_BUILD_TESTS=OFF \
 && cmake --build /src/build -j"$(nproc)" --target whisper-cli \
 && mkdir -p /opt/whisper && cp /src/build/bin/whisper-cli /opt/whisper/ \
 && curl -fL --retry 3 -o /opt/whisper/ggml-${WHISPER_MODELO}.bin https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-${WHISPER_MODELO}.bin

FROM base AS agentes
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg fonts-dejavu-core libgomp1 && rm -rf /var/lib/apt/lists/*
ARG WHISPER_MODELO=small
COPY --from=whisper /opt/whisper /opt/whisper
ENV NODE_ENV=production PASTA_VIDEOS=/dados/videos WHISPER_BIN=/opt/whisper/whisper-cli WHISPER_MODELO=/opt/whisper/ggml-${WHISPER_MODELO}.bin
CMD ["pnpm", "--filter", "@arena/agentes", "start"]

FROM base AS web-build
RUN pnpm --filter @arena/web build

FROM nginx:1.27-alpine AS web
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=web-build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 80

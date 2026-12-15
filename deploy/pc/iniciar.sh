#!/bin/sh
# Linux ou macOS: liga a Central Arena (Docker) e o robô do Next Fit com o Chrome deste PC.
# Para ligar sozinho, adicione ao crontab do usuário:  @reboot sh /caminho/central-arena/deploy/pc/iniciar.sh
#                                                     */15 * * * * sh /caminho/central-arena/deploy/pc/iniciar.sh
set -u
REPO=$(cd "$(dirname "$0")/../.." && pwd)
BASE=${CENTRAL_ARENA_PASTA:-$HOME/CentralArena}
mkdir -p "$BASE/logs" "$BASE/sessao-nextfit"
cd "$REPO"
docker compose -f docker-compose.pc.yml --env-file .env $(grep -q '^IP_LOCAL=.' .env && echo --profile celular) up -d
if ! pgrep -f "deploy/pc/robo-loop" >/dev/null; then
  nohup sh -c '
    while true; do
      set -a; . ./.env; set +a
      export DATABASE_URL="postgresql://arena:${SENHA_BANCO}@127.0.0.1:5433/arena" NODE_ENV=production
      export NEXTFIT_PASTA_SESSAO="${NEXTFIT_PASTA_SESSAO:-'"$BASE"'/sessao-nextfit}"
      pnpm --filter @arena/nextfit start
      sleep 30
    done' deploy/pc/robo-loop >> "$BASE/logs/robo.log" 2>&1 &
fi
echo "App em http://localhost:8080"

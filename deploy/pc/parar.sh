#!/bin/sh
# Linux ou macOS: desliga a Central Arena (os dados ficam guardados).
REPO=$(cd "$(dirname "$0")/../.." && pwd)
cd "$REPO"
pkill -f "deploy/pc/robo-loop"; pkill -f "@arena/nextfit"
docker compose -f docker-compose.pc.yml --env-file .env --profile celular stop

#!/bin/sh
# Restaura um backup do banco. Uso (na pasta da Central Arena):
#   sh deploy/restaurar.sh backups/arena-2026-12-14.dump
# ATENÇÃO: substitui todos os dados atuais pelos do backup.
set -eu
ARQ=${1:?Informe o arquivo, ex.: backups/arena-2026-12-14.dump}
[ -f "$ARQ" ] || { echo "Arquivo não encontrado: $ARQ"; exit 1; }
printf "Isto troca TODOS os dados atuais pelos de %s. Digite RESTAURAR para continuar: " "$ARQ"
read -r resp
[ "$resp" = "RESTAURAR" ] || { echo "Cancelado."; exit 1; }
docker compose stop api agentes robo-nextfit
docker compose exec -T banco pg_restore -U arena -d arena --clean --if-exists < "$ARQ"
docker compose start api agentes robo-nextfit
echo "Backup restaurado."

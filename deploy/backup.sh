#!/bin/sh
# Backup diário do banco às 3h (horário de Brasília), guardando os últimos 14 dias.
# Roda dentro do serviço "backup" do docker-compose. Para restaurar, veja o GUIA.md.
set -u
PASTA=${PASTA_BACKUP:-/backups}
DIAS=${BACKUP_DIAS:-14}
mkdir -p "$PASTA"

avisar() {
  [ -n "${NTFY_TOPICO:-}" ] || return 0
  wget -q -O /dev/null --header "Title: Central Arena: $1" --header "Priority: high" \
    ${NTFY_TOKEN:+--header "Authorization: Bearer $NTFY_TOKEN"} --post-data "$2" "${NTFY_URL:-https://ntfy.sh}/$NTFY_TOPICO" || true
}

fazer_backup() {
  # data de Brasília (UTC-3) no nome do arquivo
  ARQ="$PASTA/arena-$(date -u -d "@$(( $(date -u +%s) - 10800 ))" +%Y-%m-%d).dump"
  if pg_dump -h "${PGHOST:-banco}" -U arena -d arena -Fc -f "$ARQ.tmp"; then
    mv "$ARQ.tmp" "$ARQ"
    echo "$(date -u +%FT%TZ) backup ok: $ARQ ($(du -h "$ARQ" | cut -f1))"
    find "$PASTA" -name 'arena-*.dump' -mtime +"$DIAS" -delete
  else
    rm -f "$ARQ.tmp"
    echo "$(date -u +%FT%TZ) backup FALHOU"
    avisar "backup falhou" "O backup diário do banco não foi feito. Veja os logs: docker compose logs backup"
  fi
}

[ "${1:-}" = "agora" ] && { fazer_backup; exit 0; }

echo "backup diário ligado (3h de Brasília, guarda $DIAS dias)"
while true; do
  # 06:00 UTC = 03:00 em Brasília (sem horário de verão desde 2019)
  if [ "$(date -u +%H)" = "06" ] && [ ! -f "$PASTA/.feito-$(date -u +%F)" ]; then
    fazer_backup
    rm -f "$PASTA"/.feito-*
    touch "$PASTA/.feito-$(date -u +%F)"
  fi
  sleep 300
done

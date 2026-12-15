#!/bin/sh
# Vigia externo: confere a cada minuto se o app e a API respondem.
# Se algo ficar fora do ar por mais de 10 minutos, avisa o celular do Fabiano (ntfy, gratuito).
# O robô e os agentes são vigiados pela própria API (alerta no app + ntfy).
set -u
LIMITE=600
fora_desde=""
avisado=""

avisar() {
  [ -n "${NTFY_TOPICO:-}" ] || { echo "sem NTFY_TOPICO: $1"; return 0; }
  wget -q -O /dev/null --header "Title: Central Arena: $1" --header "Priority: ${3:-high}" \
    ${NTFY_TOKEN:+--header "Authorization: Bearer $NTFY_TOKEN"} --post-data "$2" "${NTFY_URL:-https://ntfy.sh}/$NTFY_TOPICO" || true
}

echo "vigia ligado"
while true; do
  if wget -q -T 10 -O /dev/null http://api:3001/saude && wget -q -T 10 -O /dev/null http://web/; then
    if [ -n "$avisado" ]; then avisar "app voltou" "A Central Arena está no ar de novo." default; fi
    fora_desde=""; avisado=""
  else
    agora=$(date +%s)
    [ -z "$fora_desde" ] && fora_desde=$agora && echo "$(date -u +%FT%TZ) app ou API sem resposta"
    if [ -z "$avisado" ] && [ $((agora - fora_desde)) -ge $LIMITE ]; then
      avisar "app fora do ar" "O app ou a API não respondem há mais de 10 minutos. O Docker tenta reiniciar sozinho; se continuar, veja o GUIA.md (seção Algo parou)."
      avisado=1
    fi
  fi
  sleep 60
done

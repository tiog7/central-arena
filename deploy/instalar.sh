#!/bin/sh
# Instala a Central Arena num servidor Ubuntu novo (22.04 ou 24.04). Rode como root:
#   curl -fsSL https://raw.githubusercontent.com/tiog7/central-arena/main/deploy/instalar.sh | sh
# (o repositório é privado: se preferir, copie este arquivo para o servidor e rode "sh instalar.sh")
set -eu
PASTA=/opt/central-arena

echo "1/4 Instalando o Docker..."
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sh
fi

echo "2/4 Baixando a Central Arena..."
if [ ! -d "$PASTA/.git" ]; then
  apt-get install -y git >/dev/null
  git clone https://github.com/tiog7/central-arena.git "$PASTA"
fi
cd "$PASTA"

echo "3/4 Preparando o .env..."
if [ ! -f .env ]; then
  cp .env.example .env
  sed -i "s/^SENHA_BANCO=.*/SENHA_BANCO=$(openssl rand -hex 16)/" .env
  sed -i "s/^JWT_SECRET=.*/JWT_SECRET=$(openssl rand -hex 32)/" .env
  sed -i "s/^NTFY_TOPICO=.*/NTFY_TOPICO=arena-$(openssl rand -hex 6)/" .env
  # chaves das notificações do app (Web Push), geradas com openssl, sem baixar nada
  openssl ecparam -genkey -name prime256v1 -noout -out /tmp/vapid.pem 2>/dev/null
  VAPID_PRIV=$(openssl ec -in /tmp/vapid.pem -outform DER 2>/dev/null | tail -c +8 | head -c 32 | base64 | tr '+/' '-_' | tr -d '=\n')
  VAPID_PUB=$(openssl ec -in /tmp/vapid.pem -pubout -outform DER 2>/dev/null | tail -c 65 | base64 | tr '+/' '-_' | tr -d '=\n')
  rm -f /tmp/vapid.pem
  sed -i "s/^VAPID_PUBLICA=.*/VAPID_PUBLICA=$VAPID_PUB/" .env
  sed -i "s/^VAPID_PRIVADA=.*/VAPID_PRIVADA=$VAPID_PRIV/" .env
  echo
  echo ">>> Abra o arquivo $PASTA/.env (nano .env) e preencha DOMINIO, ORIGEM_WEB,"
  echo ">>> os e-mails e senhas iniciais, o login do Next Fit e a ANTHROPIC_API_KEY."
  echo ">>> Depois rode de novo: sh deploy/instalar.sh"
  exit 0
fi

echo "4/4 Subindo tudo (a primeira vez demora alguns minutos)..."
docker compose up -d --build
docker compose ps
echo
echo "Pronto. Abra: $(grep ^ORIGEM_WEB= .env | cut -d= -f2)"
echo "Alertas no celular: instale o app ntfy e assine o tópico $(grep ^NTFY_TOPICO= .env | cut -d= -f2)"

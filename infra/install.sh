#!/usr/bin/env bash
# One-command installation for a single restaurant (Linux / macOS / VPS).
# Usage:  bash infra/install.sh
set -euo pipefail

cd "$(dirname "$0")/.."

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker is not installed. Install Docker Engine + Compose v2 first (see infra/DEPLOY.md)."
  exit 1
fi

if ! docker compose version >/dev/null 2>&1; then
  echo "Docker Compose v2 is not available. See infra/DEPLOY.md."
  exit 1
fi

random_part() {
  LC_ALL=C tr -dc 'A-Za-z0-9' </dev/urandom | head -c 20
}

GENERATED_ADMIN_PASSWORD=""
if [ ! -f .env ]; then
  cp .env.example .env
  SA_PASSWORD="Sa-$(random_part)9!"
  ADMIN_PASSWORD="Adm-$(random_part)9!"
  GENERATED_ADMIN_PASSWORD="$ADMIN_PASSWORD"
  sed -i.bak \
    -e "s|^MSSQL_SA_PASSWORD=.*|MSSQL_SA_PASSWORD=${SA_PASSWORD}|" \
    -e "s|^ADMIN_PASSWORD=.*|ADMIN_PASSWORD=${ADMIN_PASSWORD}|" \
    .env
  rm -f .env.bak
  echo "Created .env with generated strong passwords."
else
  echo "Using existing .env (left unchanged)."
fi

ADMIN_EMAIL="$(grep -E '^ADMIN_EMAIL=' .env | cut -d= -f2-)"
APP_PORT="$(grep -E '^APP_PORT=' .env | cut -d= -f2-)"
APP_PORT="${APP_PORT:-8080}"

echo "Building and starting the stack (first run can take several minutes)..."
docker compose --env-file .env -f infra/compose.yaml up -d --build

echo "Waiting for the application to become ready..."
READY=0
for _ in $(seq 1 60); do
  if curl -fsS "http://localhost:${APP_PORT}/health/ready" >/dev/null 2>&1; then
    READY=1
    break
  fi
  sleep 5
done

if [ "$READY" != "1" ]; then
  echo "The application did not become ready in time. Check logs with:"
  echo "  docker compose --env-file .env -f infra/compose.yaml logs api"
  exit 1
fi

echo ""
echo "=============================================================="
echo "Installation complete."
echo "  Customer site : http://localhost:${APP_PORT}/"
echo "  Management    : http://localhost:${APP_PORT}/management/sign-in"
echo "  Admin email   : ${ADMIN_EMAIL}"
if [ -n "$GENERATED_ADMIN_PASSWORD" ]; then
  echo "  Admin password: ${GENERATED_ADMIN_PASSWORD}"
  echo "  ^^ Save this password now — it is shown only once."
else
  echo "  Admin password: the ADMIN_PASSWORD value in your .env file."
fi
echo ""
echo "Next: sign in to Management, open Settings, enter the restaurant's"
echo "name/logo/colors/contact details, then import the menu"
echo "(Management -> Menu -> Import). See infra/DEPLOY.md."
echo "=============================================================="

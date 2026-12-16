#!/usr/bin/env bash
set -eu
schema=$(realpath "${1:?Informe o caminho para siaro_teste04.sql}")
cd "$(dirname "$0")/.."
test -f vendor/autoload.php || { echo 'Execute composer install'; exit 1; }
test -f public/build/manifest.json || { echo 'Execute npm ci e npm run build'; exit 1; }
test ! -f bootstrap/cache/config.php || { echo 'Configuração em cache. Use uma cópia local sem cache.'; exit 1; }
test ! -f public/hot || { echo 'Encerre o Vite antes de usar o build local.'; exit 1; }
pg_virtualenv bash -ec '
  psql -X -v ON_ERROR_STOP=1 -q -f "$1"
  export APP_ENV=local APP_DEBUG=false APP_URL=http://127.0.0.1:${SIARO_PORT:-8000}
  export APP_KEY=base64:$(openssl rand -base64 32) SIARO_EMAIL_KEY=$(openssl rand -hex 32)
  export SESSION_DRIVER=file CACHE_STORE=file QUEUE_CONNECTION=sync SESSION_COOKIE=siaro_demo_${SIARO_PORT:-8000}
  export DB_URL="" DB_CONNECTION=pgsql DB_HOST="$PGHOST" DB_PORT="$PGPORT"
  export DB_DATABASE="$PGDATABASE" DB_USERNAME="$PGUSER" DB_PASSWORD="$PGPASSWORD"
  php tests/seed-demo.php
  php artisan serve --host=127.0.0.1 --port="${SIARO_PORT:-8000}" --tries=1
' siaro "$schema"

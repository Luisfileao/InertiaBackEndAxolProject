#!/usr/bin/env bash
set -eu
schema=$(realpath "${1:?Informe o caminho para siaro_teste04.sql}")
cd "$(dirname "$0")/.."
test ! -f bootstrap/cache/config.php || { echo 'Use uma cópia de teste sem configuração em cache.'; exit 1; }
pg_virtualenv bash -ec '
  psql -X -v ON_ERROR_STOP=1 -q -f "$1"
  export DB_URL="" SIARO_TEST_CLUSTER=temporary DB_CONNECTION=pgsql DB_HOST="$PGHOST" DB_PORT="$PGPORT"
  export DB_DATABASE="$PGDATABASE" DB_USERNAME="$PGUSER" DB_PASSWORD="$PGPASSWORD"
  vendor/bin/phpunit --testsuite Feature
' siaro "$schema"

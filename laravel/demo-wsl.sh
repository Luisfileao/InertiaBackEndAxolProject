#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
sql=${1:-"$HOME/siaro-laravel-build/siaro_teste04.sql"}
[[ -f "$sql" ]] || { echo "Informe o caminho do siaro_teste04.sql como primeiro argumento."; exit 1; }
sql=$(realpath "$sql")
if [[ ! -f public/build/manifest.json ]] || find resources ../src vite.config.js package-lock.json -newer public/build/manifest.json -print -quit | grep -q .; then
  npm_cli=(npm)
  if [[ "$PWD" == /mnt/* ]] && command -v npm.cmd >/dev/null && command -v cmd.exe >/dev/null; then
    npm_cli=(cmd.exe /d /c npm.cmd)
  fi
  if [[ ! -d node_modules || package-lock.json -nt node_modules/.package-lock.json ]]; then
    "${npm_cli[@]}" ci
  fi
  "${npm_cli[@]}" run build
fi
# Cada execução usa uma cópia temporária das fontes no disco Linux.
umask 077
mkdir -p "$HOME/.cache/siaro"
work=$(mktemp -d "$HOME/.cache/siaro/run.XXXXXXXX")
cleanup() {
  if [[ "$work" == "$HOME"/.cache/siaro/run.???????? && -d "$work" && ! -L "$work" ]]; then
    rm -rf -- "$work"
  fi
}
trap cleanup EXIT
tar --exclude='bootstrap/cache/*.php' -cf - app bootstrap config public/build public/index.php resources routes tests composer.json composer.lock phpunit.xml artisan | tar -xf - -C "$work"
tar -C ../public -cf - map-data pdf-assets templates viewer-3d.html viewer-3d favicon.ico | tar -xf - -C "$work/public"
cd "$work"
mkdir -p storage/framework/{cache/data,sessions,views} storage/logs database
composer install --no-interaction --prefer-dist --no-progress --quiet
if [[ "${2:-}" == "--test" ]]; then
  bash tests/postgres.sh "$sql"
else
  cp tests/servidor-demo.php server.php
  bash tests/demo.sh "$sql"
fi

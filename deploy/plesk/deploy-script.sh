#!/usr/bin/env bash
# ==============================================================================
# ModrixCRM - Plesk Git Deployment & SSH Installer
# ==============================================================================
# Paste into Plesk -> Websites & Domains -> Git -> Additional deployment actions
# or run via SSH in your Plesk vhost root (/var/www/vhosts/<domain>/httpdocs).
# Ensure Plesk DocumentRoot points to: httpdocs/public
# ==============================================================================

set -euo pipefail

APP_DIR="${1:-$(pwd)}"
cd "$APP_DIR"

PHP_BIN="${PHP_BIN:-}"
if [ -z "$PHP_BIN" ]; then
    for candidate in /opt/plesk/php/8.4/bin/php /opt/plesk/php/8.3/bin/php php8.4 php8.3 php; do
        if command -v "$candidate" >/dev/null 2>&1; then
            PHP_BIN="$candidate"
            break
        fi
    done
fi

echo "[Plesk] Using PHP: $PHP_BIN"

if [ ! -f ".env" ] && [ -f ".env.example" ]; then
    cp .env.example .env
fi

COMPOSER_BIN="$(command -v composer || true)"
if [ -n "$COMPOSER_BIN" ]; then
    "$PHP_BIN" -d allow_url_fopen=1 "$COMPOSER_BIN" install --no-interaction --prefer-dist --optimize-autoloader --no-dev
fi

if command -v npm >/dev/null 2>&1; then
    npm ci
    npm run build
fi

mkdir -p storage/app/public storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs bootstrap/cache
chmod -R 775 storage bootstrap/cache 2>/dev/null || true

"$PHP_BIN" artisan modrix:deploy
"$PHP_BIN" artisan queue:restart || true

echo "[Plesk] ModrixCRM deployment complete!"

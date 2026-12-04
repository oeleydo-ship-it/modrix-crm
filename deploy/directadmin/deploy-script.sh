#!/usr/bin/env bash
# ==============================================================================
# ModrixCRM - DirectAdmin SSH / Git Deploy Script
# ==============================================================================
# Usage: bash deploy/directadmin/deploy-script.sh
# Point Domain Setup -> Document Root to `/public` (or copy
# `deploy/cpanel/.htaccess` to `public_html/.htaccess` if forced).
# ==============================================================================

set -euo pipefail

cd "$(pwd)"

PHP_BIN="${PHP_BIN:-}"
if [ -z "$PHP_BIN" ]; then
    for candidate in /usr/local/php84/bin/php /usr/local/php83/bin/php php84 php83 php; do
        if command -v "$candidate" >/dev/null 2>&1; then
            PHP_BIN="$candidate"
            break
        fi
    done
fi

echo "[DirectAdmin] Using PHP: $PHP_BIN"

if [ "$(basename "$(pwd)")" = "public_html" ] && [ ! -f ".htaccess" ] && [ -f "deploy/cpanel/.htaccess" ]; then
    cp deploy/cpanel/.htaccess .htaccess
    echo "[DirectAdmin] Copied root .htaccess for public_html routing."
fi

if [ ! -f ".env" ] && [ -f ".env.example" ]; then
    cp .env.example .env
fi

if command -v composer >/dev/null 2>&1; then
    COMPOSER_ALLOW_SUPERUSER=1 composer install --no-interaction --prefer-dist --optimize-autoloader --no-dev
fi

if command -v npm >/dev/null 2>&1; then
    npm ci
    npm run build
fi

mkdir -p storage/app/public storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs bootstrap/cache
chmod -R 775 storage bootstrap/cache 2>/dev/null || true

"$PHP_BIN" artisan modrix:deploy
"$PHP_BIN" artisan queue:restart || true

echo "[DirectAdmin] ModrixCRM deployment complete!"

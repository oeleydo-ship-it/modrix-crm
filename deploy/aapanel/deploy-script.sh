#!/usr/bin/env bash
# ==============================================================================
# ModrixCRM - aaPanel / bt.cn Git Webhook & SSH Deploy Script
# ==============================================================================
# Usage: bash deploy/aapanel/deploy-script.sh
# Point Site -> Site directory -> Running directory to `/public`
# (or use `current/public` for zero-downtime deployments).
# ==============================================================================

set -euo pipefail

cd "$(pwd)"

PHP_BIN="${PHP_BIN:-}"
if [ -z "$PHP_BIN" ]; then
    for candidate in /www/server/php/84/bin/php /www/server/php/83/bin/php php8.4 php8.3 php; do
        if command -v "$candidate" >/dev/null 2>&1; then
            PHP_BIN="$candidate"
            break
        fi
    done
fi

echo "[aaPanel] Using PHP: $PHP_BIN"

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
chown -R www:www storage bootstrap/cache 2>/dev/null || true
chmod -R 775 storage bootstrap/cache 2>/dev/null || true

"$PHP_BIN" artisan modrix:deploy
"$PHP_BIN" artisan queue:restart || true

echo "[aaPanel] ModrixCRM deployment complete!"

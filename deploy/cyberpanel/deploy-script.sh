#!/usr/bin/env bash
# ==============================================================================
# ModrixCRM - CyberPanel (OpenLiteSpeed) Deploy Script
# ==============================================================================
# Usage: bash deploy/cyberpanel/deploy-script.sh
# Point Website DocumentRoot to: /home/<domain>/public_html/public
# Apply OpenLiteSpeed rewrite rules from: deploy/cyberpanel/rewrite-rules.conf
# ==============================================================================

set -euo pipefail

cd "$(pwd)"

PHP_BIN="${PHP_BIN:-}"
if [ -z "$PHP_BIN" ]; then
    for candidate in /usr/local/lsws/lsphp84/bin/php /usr/local/lsws/lsphp83/bin/php php8.4 php8.3 php; do
        if command -v "$candidate" >/dev/null 2>&1; then
            PHP_BIN="$candidate"
            break
        fi
    done
fi

echo "[CyberPanel] Using PHP: $PHP_BIN"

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

echo "[CyberPanel] ModrixCRM deployment complete!"

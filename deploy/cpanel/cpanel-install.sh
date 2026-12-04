#!/usr/bin/env bash
# ==============================================================================
# ModrixCRM - Dedicated cPanel SSH Installer
# ==============================================================================
# Usage:
#   bash deploy/cpanel/cpanel-install.sh [--public-html]
# ==============================================================================

set -euo pipefail

APP_DIR="$(pwd)"
PUBLIC_HTML_MODE=false

for arg in "$@"; do
    case "$arg" in
        --public-html)
            PUBLIC_HTML_MODE=true
            ;;
        *)
            echo "Unknown option: $arg"
            echo "Usage: bash deploy/cpanel/cpanel-install.sh [--public-html]"
            exit 1
            ;;
    esac
done

if [ "$(basename "$APP_DIR")" = "public_html" ]; then
    PUBLIC_HTML_MODE=true
fi

echo "=================================================="
echo "  ModrixCRM cPanel SSH Installer"
echo "=================================================="

detect_php() {
    if [ -n "${PHP_BIN:-}" ] && command -v "$PHP_BIN" >/dev/null 2>&1; then
        echo "$PHP_BIN"
        return 0
    fi
    for candidate in \
        /usr/local/bin/ea-php84 \
        /usr/local/bin/ea-php83 \
        /opt/cpanel/ea-php84/root/usr/bin/php \
        /opt/cpanel/ea-php83/root/usr/bin/php \
        ea-php84 \
        ea-php83 \
        php; do
        if command -v "$candidate" >/dev/null 2>&1; then
            echo "$candidate"
            return 0
        fi
    done
    return 1
}

PHP_BIN="$(detect_php || true)"
if [ -z "$PHP_BIN" ]; then
    echo "Error: Could not locate a PHP CLI binary (ea-php83, ea-php84, or php)."
    exit 1
fi

PHP_VERSION="$("$PHP_BIN" -r 'echo PHP_VERSION;')"
echo "[1/6] Using PHP ($PHP_BIN): $PHP_VERSION"
if ! "$PHP_BIN" -r 'exit(version_compare(PHP_VERSION, "8.3.0", ">=") ? 0 : 1);'; then
    echo "Error: ModrixCRM requires PHP 8.3.0 or higher (found $PHP_VERSION)."
    echo "Please switch PHP version in cPanel -> MultiPHP Manager."
    exit 1
fi

if [ "$PUBLIC_HTML_MODE" = true ] && [ ! -f ".htaccess" ] && [ -f "deploy/cpanel/.htaccess" ]; then
    echo "[2/6] Copying root .htaccess for public_html DocumentRoot..."
    cp deploy/cpanel/.htaccess .htaccess
else
    echo "[2/6] DocumentRoot .htaccess check complete."
fi

if [ ! -f ".env" ] && [ -f ".env.example" ]; then
    echo "[3/6] Creating .env from .env.example..."
    cp .env.example .env
else
    echo "[3/6] Existing .env found."
fi

echo "[4/6] Installing Composer dependencies..."
COMPOSER_BIN="${COMPOSER_BIN:-}"
if [ -z "$COMPOSER_BIN" ]; then
    for candidate in /opt/cpanel/composer/bin/composer /usr/local/bin/composer composer; do
        if command -v "$candidate" >/dev/null 2>&1; then
            COMPOSER_BIN="$candidate"
            break
        fi
    done
fi

if [ -n "$COMPOSER_BIN" ]; then
    "$PHP_BIN" -d allow_url_fopen=1 "$(command -v "$COMPOSER_BIN")" install --no-interaction --prefer-dist --optimize-autoloader --no-dev
elif [ -f "composer.phar" ]; then
    "$PHP_BIN" -d allow_url_fopen=1 composer.phar install --no-interaction --prefer-dist --optimize-autoloader --no-dev
else
    echo "Warning: Composer not found. Ensure the vendor/ directory is uploaded."
fi

if command -v npm >/dev/null 2>&1; then
    echo "[5/6] Building frontend Vite assets..."
    npm ci
    npm run build
else
    echo "[5/6] Node.js / npm not found — ensure pre-built public/build/ is uploaded."
fi

echo "[6/6] Setting permissions and running php artisan modrix:deploy..."
mkdir -p storage/app/public storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs bootstrap/cache
chmod -R 775 storage bootstrap/cache 2>/dev/null || true

"$PHP_BIN" artisan modrix:deploy

echo ""
echo "=================================================="
echo "  ModrixCRM cPanel Setup Complete!"
echo "=================================================="
echo "Next steps in cPanel:"
echo "  1. Open your domain in a browser to complete /install (or /install/superadmin)."
echo "  2. Add these cPanel Cron Jobs (every minute: * * * * *):"
echo "     Scheduler:"
echo "       * * * * * $PHP_BIN $APP_DIR/artisan schedule:run >> /dev/null 2>&1"
echo "     Queue (if using QUEUE_CONNECTION=database on shared hosting):"
echo "       * * * * * $PHP_BIN $APP_DIR/artisan queue:work --stop-when-empty --tries=3 >> /dev/null 2>&1"
echo "=================================================="

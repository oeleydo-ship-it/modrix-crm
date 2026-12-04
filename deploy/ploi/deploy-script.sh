#!/usr/bin/env bash
# ==============================================================================
# ModrixCRM Auto-Deploy Script for Ploi / Laravel Forge / Coolify / VPS
# ==============================================================================
# Paste this into your Ploi Site -> Deploy Script.
# When your database is configured in .env, this script installs dependencies,
# builds frontend assets, automatically runs migrations, and prepares the
# first-visit Super Admin setup screen at your site URL.
# ==============================================================================

set -euo pipefail

cd "${SITE_DIRECTORY:-$(pwd)}"

git pull origin "${BRANCH:-main}"

composer install --no-interaction --prefer-dist --optimize-autoloader --no-dev

if command -v npm >/dev/null 2>&1; then
    npm ci
    npm run build
fi

# Auto-detects database, runs migrations, initializes settings & storage link,
# warms caches, and leaves first-visit Super Admin setup ready if none exists.
php artisan modrix:deploy

# Gracefully reload PHP-FPM if configured in Ploi
if [ -n "${PHP_FPM_SERVICE:-}" ]; then
    echo "" | sudo -S service "$PHP_FPM_SERVICE" reload || true
fi

# Restart queue workers so they pick up the new release
php artisan queue:restart || true

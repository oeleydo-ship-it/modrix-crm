#!/usr/bin/env bash
# ==============================================================================
# ModrixCRM Universal SSH Installer (CloudPanel, Plesk, CyberPanel, cPanel, VPS)
# ==============================================================================
# Usage: bash deploy/install.sh
# ==============================================================================

set -euo pipefail

echo "=================================================="
echo "  ModrixCRM Universal Server Installer"
echo "=================================================="

PHP_BIN="${PHP_BIN:-php}"
COMPOSER_BIN="${COMPOSER_BIN:-composer}"

echo "[1/5] Checking PHP version..."
$PHP_BIN -v | head -n 1

if [ ! -f ".env" ] && [ -f ".env.example" ]; then
    echo "[2/5] Creating .env from .env.example..."
    cp .env.example .env
else
    echo "[2/5] Existing .env found."
fi

echo "[3/5] Installing PHP dependencies..."
$COMPOSER_BIN install --no-interaction --prefer-dist --optimize-autoloader --no-dev

if command -v npm >/dev/null 2>&1; then
    echo "[4/5] Building frontend assets..."
    npm ci
    npm run build
else
    echo "[4/5] Node/npm not found — skipping frontend build (ensure public/build is uploaded)."
fi

echo "[5/5] Setting writable permissions and running auto-deploy..."
chmod -R ug+rwx storage bootstrap/cache 2>/dev/null || true

$PHP_BIN artisan modrix:deploy

echo ""
echo "=================================================="
echo "  Setup complete!"
echo "  Open your site URL in a browser to finish:"
echo "   - If DB is not configured: Web Installer (/install)"
echo "   - If DB is configured:     Super Admin Setup (/install/superadmin)"
echo "=================================================="

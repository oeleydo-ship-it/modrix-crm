#!/usr/bin/env bash
# ==============================================================================
# ModrixCRM - Zero-Downtime Atomic Git Deployment Script
# ==============================================================================
# Compatible with: cPanel (SSH), CloudPanel, Plesk, DirectAdmin, CyberPanel,
# aaPanel, FastPanel, HestiaCP, Ploi, Laravel Forge, and standard Linux VPS.
#
# Directory Structure Created Under DEPLOY_BASE:
#   $DEPLOY_BASE/
#     ├── current -> releases/<timestamp>-<sha>  (Point Web Root to current/public)
#     ├── releases/
#     │   ├── 20261204120000-a1b2c3d/
#     │   └── 20261204123000-e4f5g6h/
#     └── shared/
#         ├── .env
#         └── storage/
#
# Usage:
#   bash deploy/zero-downtime-deploy.sh --repo=https://github.com/org/modrixcrm.git --path=/var/www/modrixcrm --branch=main
#   bash deploy/zero-downtime-deploy.sh --path=/var/www/modrixcrm --rollback
# ==============================================================================

set -euo pipefail

REPO_URL="${REPO_URL:-}"
BRANCH="${BRANCH:-main}"
DEPLOY_BASE="${DEPLOY_BASE:-$(pwd)}"
KEEP_RELEASES="${KEEP_RELEASES:-5}"
PHP_BIN="${PHP_BIN:-}"
PHP_FPM_SERVICE="${PHP_FPM_SERVICE:-}"
SKIP_NPM="${SKIP_NPM:-false}"
ROLLBACK=false

for arg in "$@"; do
    case "$arg" in
        --repo=*)
            REPO_URL="${arg#*=}"
            ;;
        --branch=*)
            BRANCH="${arg#*=}"
            ;;
        --path=*)
            DEPLOY_BASE="${arg#*=}"
            ;;
        --keep=*)
            KEEP_RELEASES="${arg#*=}"
            ;;
        --php=*)
            PHP_BIN="${arg#*=}"
            ;;
        --fpm=*)
            PHP_FPM_SERVICE="${arg#*=}"
            ;;
        --skip-npm)
            SKIP_NPM=true
            ;;
        --rollback)
            ROLLBACK=true
            ;;
        *)
            echo "Unknown option: $arg"
            exit 1
            ;;
    esac
done

detect_php() {
    if [ -n "$PHP_BIN" ] && command -v "$PHP_BIN" >/dev/null 2>&1; then
        echo "$PHP_BIN"
        return 0
    fi
    for candidate in \
        /usr/local/bin/ea-php84 \
        /usr/local/bin/ea-php83 \
        /opt/plesk/php/8.4/bin/php \
        /opt/plesk/php/8.3/bin/php \
        /usr/local/lsws/lsphp84/bin/php \
        /usr/local/lsws/lsphp83/bin/php \
        /www/server/php/84/bin/php \
        /www/server/php/83/bin/php \
        /opt/php84/bin/php \
        /opt/php83/bin/php \
        /usr/local/php84/bin/php \
        /usr/local/php83/bin/php \
        php8.4 \
        php8.3 \
        php; do
        if command -v "$candidate" >/dev/null 2>&1; then
            echo "$candidate"
            return 0
        fi
    done
    return 1
}

atomic_swap() {
    local target="$1"
    local link_path="$2"
    local tmp_link="${link_path}.tmp.$$"
    ln -sfn "$target" "$tmp_link"
    if mv -Tf "$tmp_link" "$link_path" 2>/dev/null; then
        return 0
    fi
    rm -f "$tmp_link"
    ln -sfn "$target" "$link_path"
}

reload_services() {
    if [ -n "$PHP_FPM_SERVICE" ]; then
        if command -v systemctl >/dev/null 2>&1; then
            sudo -n systemctl reload "$PHP_FPM_SERVICE" 2>/dev/null || systemctl reload "$PHP_FPM_SERVICE" 2>/dev/null || true
        elif command -v service >/dev/null 2>&1; then
            sudo -n service "$PHP_FPM_SERVICE" reload 2>/dev/null || service "$PHP_FPM_SERVICE" reload 2>/dev/null || true
        fi
    fi

    if [ -x "$PHP_BIN" ] || command -v "$PHP_BIN" >/dev/null 2>&1; then
        if [ -f "$DEPLOY_BASE/current/artisan" ]; then
            "$PHP_BIN" "$DEPLOY_BASE/current/artisan" queue:restart || true
        fi
    fi
}

PHP_BIN="$(detect_php || true)"
if [ -z "$PHP_BIN" ]; then
    echo "Error: Unable to locate PHP >= 8.3 binary. Pass --php=/path/to/php."
    exit 1
fi

mkdir -p "$DEPLOY_BASE/releases" "$DEPLOY_BASE/shared"

if [ "$ROLLBACK" = true ]; then
    echo "=================================================="
    echo "  ModrixCRM Zero-Downtime Rollback"
    echo "=================================================="
    CURRENT_TARGET=""
    if [ -L "$DEPLOY_BASE/current" ]; then
        CURRENT_TARGET="$(readlink -f "$DEPLOY_BASE/current" 2>/dev/null || readlink "$DEPLOY_BASE/current")"
    fi

    PREVIOUS_RELEASE=""
    for dir in $(ls -1dt "$DEPLOY_BASE/releases"/*/ 2>/dev/null); do
        clean_dir="${dir%/}"
        if [ "$clean_dir" != "$CURRENT_TARGET" ]; then
            PREVIOUS_RELEASE="$clean_dir"
            break
        fi
    done

    if [ -z "$PREVIOUS_RELEASE" ]; then
        echo "Error: No previous release found in $DEPLOY_BASE/releases to roll back to."
        exit 1
    fi

    echo "Switching active release:"
    echo "  From: ${CURRENT_TARGET:-none}"
    echo "  To:   $PREVIOUS_RELEASE"
    atomic_swap "$PREVIOUS_RELEASE" "$DEPLOY_BASE/current"
    reload_services
    echo "Rollback complete! Active release: $(basename "$PREVIOUS_RELEASE")"
    exit 0
fi

if [ -z "$REPO_URL" ]; then
    if [ -d "$DEPLOY_BASE/.git" ]; then
        REPO_URL="$(git -C "$DEPLOY_BASE" config --get remote.origin.url || true)"
    elif [ -L "$DEPLOY_BASE/current" ] && [ -d "$DEPLOY_BASE/current/.git" ]; then
        REPO_URL="$(git -C "$DEPLOY_BASE/current" config --get remote.origin.url || true)"
    fi
fi

if [ -z "$REPO_URL" ]; then
    echo "Error: --repo=<git_url> (or REPO_URL env var) is required on initial deploy."
    exit 1
fi

TIMESTAMP="$(date -u +%Y%m%d%H%M%S)"
TMP_CLONE="$DEPLOY_BASE/releases/.tmp-$TIMESTAMP"

echo "=================================================="
echo "  ModrixCRM Zero-Downtime Git Deployment"
echo "=================================================="
echo "Repository : $REPO_URL ($BRANCH)"
echo "Deploy Base: $DEPLOY_BASE"
echo "PHP Binary : $PHP_BIN"

cleanup_tmp() {
    rm -rf "$TMP_CLONE"
}
trap cleanup_tmp EXIT

echo "[1/7] Cloning branch '$BRANCH'..."
git clone --depth 1 --branch "$BRANCH" "$REPO_URL" "$TMP_CLONE"
SHORT_SHA="$(git -C "$TMP_CLONE" rev-parse --short HEAD)"
RELEASE_ID="${TIMESTAMP}-${SHORT_SHA}"
RELEASE_DIR="$DEPLOY_BASE/releases/$RELEASE_ID"
mv "$TMP_CLONE" "$RELEASE_DIR"
trap - EXIT

echo "[2/7] Preparing shared .env and storage/..."
if [ ! -f "$DEPLOY_BASE/shared/.env" ]; then
    if [ -f "$DEPLOY_BASE/.env" ]; then
        cp "$DEPLOY_BASE/.env" "$DEPLOY_BASE/shared/.env"
    elif [ -f "$RELEASE_DIR/.env.example" ]; then
        cp "$RELEASE_DIR/.env.example" "$DEPLOY_BASE/shared/.env"
    else
        touch "$DEPLOY_BASE/shared/.env"
    fi
fi

if [ ! -d "$DEPLOY_BASE/shared/storage" ]; then
    if [ -d "$DEPLOY_BASE/storage" ] && [ ! -L "$DEPLOY_BASE/storage" ]; then
        cp -a "$DEPLOY_BASE/storage" "$DEPLOY_BASE/shared/storage"
    elif [ -d "$RELEASE_DIR/storage" ]; then
        cp -a "$RELEASE_DIR/storage" "$DEPLOY_BASE/shared/storage"
    fi
fi

mkdir -p \
    "$DEPLOY_BASE/shared/storage/app/public" \
    "$DEPLOY_BASE/shared/storage/framework/cache/data" \
    "$DEPLOY_BASE/shared/storage/framework/sessions" \
    "$DEPLOY_BASE/shared/storage/framework/views" \
    "$DEPLOY_BASE/shared/storage/logs"

rm -rf "$RELEASE_DIR/storage" "$RELEASE_DIR/.env"
ln -sfn "$DEPLOY_BASE/shared/.env" "$RELEASE_DIR/.env"
ln -sfn "$DEPLOY_BASE/shared/storage" "$RELEASE_DIR/storage"
mkdir -p "$RELEASE_DIR/bootstrap/cache"
chmod -R 775 "$DEPLOY_BASE/shared/storage" "$RELEASE_DIR/bootstrap/cache" 2>/dev/null || true

echo "[3/7] Installing Composer dependencies in new release..."
cd "$RELEASE_DIR"
COMPOSER_ALLOW_SUPERUSER=1 composer install --no-interaction --prefer-dist --optimize-autoloader --no-dev

if [ "$SKIP_NPM" != "true" ] && command -v npm >/dev/null 2>&1; then
    echo "[4/7] Building Vite frontend assets..."
    npm ci
    npm run build
else
    echo "[4/7] Skipping npm build (SKIP_NPM=$SKIP_NPM or npm unavailable)."
fi

echo "[5/7] Running modrix:deploy (migrations, settings, storage link, caches)..."
"$PHP_BIN" artisan modrix:deploy

echo "[6/7] Atomically switching current -> $RELEASE_ID..."
atomic_swap "$RELEASE_DIR" "$DEPLOY_BASE/current"
reload_services

echo "[7/7] Pruning old releases (keeping latest $KEEP_RELEASES)..."
cd "$DEPLOY_BASE/releases"
ls -1dt */ 2>/dev/null | tail -n +"$((KEEP_RELEASES + 1))" | xargs -r rm -rf --

echo ""
echo "=================================================="
echo "  Zero-Downtime Deployment Complete!"
echo "  Active Release : $RELEASE_ID"
echo "  Commit SHA     : $SHORT_SHA"
echo "  Web Root       : $DEPLOY_BASE/current/public"
echo "  Rollback Cmd   : bash deploy/zero-downtime-deploy.sh --path=$DEPLOY_BASE --rollback"
echo "=================================================="

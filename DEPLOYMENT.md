# ModrixCRM Deployment, Control Panel & Zero-Downtime Git Guide

ModrixCRM ships with:
1. A built-in **Web Installer** (`/install`) with automatic panel detection (cPanel, CloudPanel, Plesk, DirectAdmin, CyberPanel, aaPanel, FastPanel, HestiaCP, Ploi, Laravel Forge, Coolify, Docker).
2. A **Zero-Downtime Atomic Git Deployment** pipeline (`deploy/zero-downtime-deploy.sh` + `.github/workflows/zero-downtime-deploy.yml`) with release history and one-command rollback.
3. Native **Control Panel Installers & Configs** for cPanel (`.cpanel.yml` + `deploy/cpanel/cpanel-install.sh`), Plesk, DirectAdmin, CyberPanel, aaPanel, FastPanel, CloudPanel, and Ploi/Forge.

---

## How First-Visit Web Installer Works (`/install`)

1. **Fresh upload / unconfigured database (cPanel, Plesk, DirectAdmin, CloudPanel, etc.):**
   - Visiting your domain automatically redirects to `/install`.
   - **Step 1 (`/install`)**: Checks PHP (`>= 8.3`), required extensions, database PDO drivers, and writable directory permissions.
   - **Step 2 (`/install/database`)**: Configures your App URL, environment, session/cache/queue drivers, and database (with a live **Test Connection** button), writing `.env` and `APP_KEY`.
   - **Step 3 (`/install/migrate`)**: Runs all database migrations, seeds default platform settings, and links `public/storage`.
   - **Step 4 (`/install/superadmin`)**: Creates your **Super Admin** account (and optional initial workspace), signs you in, and locks `/install` permanently via `storage/app/installed.lock`.

2. **Pre-configured database / Git Auto-Deploy:**
   - Run `php artisan modrix:deploy` in your deploy script (or let ModrixCRM auto-migrate on the first HTTP request).
   - On the first visit to your URL, ModrixCRM detects the migrated database with no Super Admin yet and jumps straight to `/install/superadmin`.

---

## Zero-Downtime Git Deployment (Atomic Releases)

Use [`deploy/zero-downtime-deploy.sh`](deploy/zero-downtime-deploy.sh) on any VPS or SSH-enabled control panel (cPanel SSH, CloudPanel, Plesk, DirectAdmin, CyberPanel, aaPanel, FastPanel, HestiaCP, Ploi, Forge).

### Directory Layout
```text
/var/www/modrixcrm/
├── current -> releases/20261204120000-a1b2c3d   # Point DocumentRoot to current/public
├── releases/
│   ├── 20261204110000-0f1e2d3/
│   └── 20261204120000-a1b2c3d/
└── shared/
    ├── .env
    └── storage/
```

### Initial & Subsequent Deploys via SSH
```bash
bash deploy/zero-downtime-deploy.sh \
  --repo=https://github.com/your-org/modrixcrm.git \
  --branch=main \
  --path=/var/www/modrixcrm \
  --fpm=php8.3-fpm
```
What happens with **zero downtime**:
1. Clones the commit into a fresh timestamped directory under `releases/`.
2. Symlinks persistent `shared/.env` and `shared/storage/` into the new release.
3. Installs Composer dependencies (`--no-dev --optimize-autoloader`) and builds Vite assets (`npm ci && npm run build`, or pass `--skip-npm` if Node is unavailable).
4. Runs `php artisan modrix:deploy` (migrations, default settings, `storage:link`, production caches).
5. Atomically swaps the `current` symlink (`ln -sfn` + `mv -Tf`), reloads PHP-FPM, restarts queues (`queue:restart`), and prunes old releases (keeping the latest 5 by default).

### Instant Zero-Downtime Rollback
```bash
bash deploy/zero-downtime-deploy.sh --path=/var/www/modrixcrm --rollback
```

### GitHub Actions Automated Zero-Downtime CI/CD
[`.github/workflows/zero-downtime-deploy.yml`](.github/workflows/zero-downtime-deploy.yml) deploys automatically on push to `main` (when repository variable `AUTO_DEPLOY_ENABLED=true`) or manually via **Actions -> Zero-Downtime Git Deployment** (including a **Rollback** checkbox).

Required GitHub Repository Secrets:
- `DEPLOY_HOST`: Server IP or hostname
- `DEPLOY_PORT`: SSH port (default `22`)
- `DEPLOY_USER`: SSH username
- `DEPLOY_SSH_KEY`: Private SSH key
- `DEPLOY_PATH`: Base deployment path (e.g. `/var/www/modrixcrm`)
- Optional: `DEPLOY_PHP_BIN`, `DEPLOY_PHP_FPM_SERVICE`

---

## Panel-Specific Instructions

### 1. cPanel (Git Version Control, SSH, or ZIP Upload)
- **Option A — cPanel Git Version Control (`.cpanel.yml`)**:
  1. Open **cPanel -> Git Version Control -> Create** and clone your repository.
  2. Click **Manage -> Pull or Deploy -> Deploy HEAD Commit**.
  3. [`.cpanel.yml`](.cpanel.yml) automatically syncs files to `$HOME/public_html` (preserving `.env` and `storage/`), runs Composer, and triggers `php artisan modrix:deploy`.
  4. If your domain DocumentRoot is `public_html` instead of `public_html/public`, copy [`deploy/cpanel/.htaccess`](deploy/cpanel/.htaccess) to `public_html/.htaccess`.
- **Option B — cPanel SSH Installer**:
  ```bash
  bash deploy/cpanel/cpanel-install.sh --public-html
  ```
  Auto-detects `ea-php84` / `ea-php83`, sets permissions, installs dependencies, runs `modrix:deploy`, and prints your exact cron commands.
- **Option C — Shared Hosting Cron Jobs**:
  ```cron
  * * * * * /usr/local/bin/ea-php83 /home/USER/public_html/artisan schedule:run >> /dev/null 2>&1
  * * * * * /usr/local/bin/ea-php83 /home/USER/public_html/artisan queue:work --stop-when-empty --tries=3 >> /dev/null 2>&1
  ```

### 2. CloudPanel
1. Create a **PHP Site** (PHP 8.3 or 8.4) using the **Laravel** template and set Root Directory to `/home/<site-user>/htdocs/<domain>/current/public` (zero-downtime) or `.../public` (reference: [`deploy/cloudpanel/nginx.conf`](deploy/cloudpanel/nginx.conf)).
2. Create a database in **CloudPanel -> Databases**.
3. Run `bash deploy/zero-downtime-deploy.sh` or `bash deploy/install.sh` via SSH, then visit `https://your-domain.com`.

### 3. Plesk
1. Enable PHP **8.3+** and set Document Root to `httpdocs/public` (or `httpdocs/current/public`).
2. In **Plesk -> Git**, paste [`deploy/plesk/deploy-script.sh`](deploy/plesk/deploy-script.sh) into **Additional deployment actions**, or use `deploy/zero-downtime-deploy.sh` over SSH.

### 4. DirectAdmin
1. Set PHP version to **8.3+** and point Domain Setup -> Document Root to `/public` (or copy [`deploy/cpanel/.htaccess`](deploy/cpanel/.htaccess) to `public_html/.htaccess`).
2. Run [`deploy/directadmin/deploy-script.sh`](deploy/directadmin/deploy-script.sh) or `deploy/zero-downtime-deploy.sh`.

### 5. CyberPanel (OpenLiteSpeed)
1. Set Document Root to `/home/<domain>/public_html/public` and apply [`deploy/cyberpanel/rewrite-rules.conf`](deploy/cyberpanel/rewrite-rules.conf).
2. Run [`deploy/cyberpanel/deploy-script.sh`](deploy/cyberpanel/deploy-script.sh) or `deploy/zero-downtime-deploy.sh`.

### 6. aaPanel / bt.cn
1. Set Site directory Running directory to `/public` (or `/www/wwwroot/<domain>/current/public`) and add rewrite rules from [`deploy/aapanel/nginx.conf`](deploy/aapanel/nginx.conf).
2. Use [`deploy/aapanel/deploy-script.sh`](deploy/aapanel/deploy-script.sh) in aaPanel Git Webhook or run `deploy/zero-downtime-deploy.sh`.

### 7. FastPanel
1. Set Root directory to `.../public` (or `.../current/public`).
2. Run [`deploy/fastpanel/deploy-script.sh`](deploy/fastpanel/deploy-script.sh) or `deploy/zero-downtime-deploy.sh`.

### 8. Ploi / Laravel Forge / Coolify
1. Set PHP **8.3+** and Web Directory `/public`.
2. Configure `DB_*` and `APP_URL` in `.env`, then paste [`deploy/ploi/deploy-script.sh`](deploy/ploi/deploy-script.sh) into your deploy script (or use native Ploi/Forge Zero-Downtime + `php artisan modrix:deploy`).
3. Visit `https://your-domain.com` to finish `/install/superadmin`.

---

## Headless / CI-CD Super Admin Provisioning (Optional)

```bash
php artisan modrix:deploy \
  --superadmin-name="Platform Admin" \
  --superadmin-email="admin@yourdomain.com" \
  --superadmin-password="your-strong-password" \
  --workspace-name="Your Company HQ"
```

## Security Notes
- Once a Super Admin is created, `storage/app/installed.lock` is written and all `/install*` endpoints are permanently disabled (`GET` redirects to `/login`; `POST` returns `404`).
- To disable the web installer completely via environment variable, set `INSTALLER_ENABLED=false` in `.env`.

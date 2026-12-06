<?php

namespace App\Console\Commands;

use App\Services\InstallerService;
use App\Services\VersionService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Artisan;

class AutoDeploy extends Command
{
    protected $signature = 'modrix:deploy
        {--no-optimize : Skip caching config, routes, and views}
        {--superadmin-name= : Optional name to create initial Super Admin headlessly}
        {--superadmin-email= : Optional email to create initial Super Admin headlessly}
        {--superadmin-password= : Optional password to create initial Super Admin headlessly}
        {--workspace-name= : Optional initial workspace name when creating Super Admin headlessly}';

    protected $description = 'Auto-deploy ModrixCRM (Ploi, Forge, CloudPanel, cPanel, Docker): detects DB, runs migrations, initializes settings, and prepares first-visit Super Admin setup.';

    public function handle(InstallerService $installer, VersionService $versions): int
    {
        $this->info('Starting ModrixCRM auto-deploy...');

        // 1. Ensure .env and APP_KEY exist
        $installer->bootstrapEnvironmentIfNeeded();
        $this->line('✓ Environment and APP_KEY verified.');

        // 2. Detect database connection
        if (! $installer->hasConfiguredDatabase() || ! $installer->isDatabaseConnected()) {
            $this->warn('Database is not configured or not reachable yet.');
            $this->line('→ Visit your site URL in a browser to complete the Web Installer (/install).');

            return self::SUCCESS;
        }

        $this->line('✓ Database connection detected ('.config('database.default').').');

        // 3. Run migrations
        $this->info('Running database migrations...');
        $result = $versions->applyUpdate(null, 'cli');
        if ($result['output'] !== '') {
            $this->line($result['output']);
        }
        $this->line("✓ ModrixCRM version {$result['to']} recorded.");

        // 4. Initialize default PlatformSettings without hardcoded superadmin
        $installer->seedDefaultPlatformSettings();
        $this->line('✓ Platform settings initialized.');

        // 5. Ensure public/storage symlink
        if ($installer->ensureStorageLink()) {
            $this->line('✓ Storage link verified.');
        } else {
            $this->warn('Could not create public/storage symlink (symlink() may be disabled on shared hosting).');
        }

        // 6. Optional headless Super Admin creation (only if none exists yet)
        if (! $installer->isInstalled()) {
            $email = trim((string) $this->option('superadmin-email'));
            $password = (string) $this->option('superadmin-password');
            $name = trim((string) $this->option('superadmin-name')) ?: 'Platform Administrator';

            if ($email !== '' && $password !== '') {
                $installer->createSuperAdminAndFinalize([
                    'name' => $name,
                    'email' => $email,
                    'password' => $password,
                    'workspace_name' => $this->option('workspace-name') ?: config('app.name', 'ModrixCRM').' HQ',
                ]);
                $this->info("✓ Super Admin account created for {$email} and installer locked.");
            }
        }

        // 7. Optimize caches for production
        if (! $this->option('no-optimize') && app()->environment('production')) {
            Artisan::call('config:cache');
            Artisan::call('route:cache');
            Artisan::call('view:cache');
            $this->line('✓ Production caches warmed (config, routes, views).');
        }

        if ($installer->isInstalled()) {
            if (! $installer->hasLockFile()) {
                $installer->writeLockFile([
                    'installed_at' => now()->toIso8601String(),
                    'panel' => $installer->detectHostingPanel(),
                    'mode' => 'auto-deploy',
                ]);
            }
            $this->info('ModrixCRM deployment complete and ready!');
        } else {
            $this->newLine();
            $this->info('✓ Database migrated successfully!');
            $this->warn('→ First-visit Super Admin setup is ready: open '.config('app.url').' in your browser to create your Super Admin account.');
        }

        return self::SUCCESS;
    }
}

<?php

namespace App\Services;

use App\Models\Organization;
use App\Models\PlatformSetting;
use App\Models\User;
use Illuminate\Encryption\Encrypter;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use PDO;

class InstallerService
{
    /**
     * Determine whether the application has completed initial installation.
     */
    public function isInstalled(): bool
    {
        if (File::exists($this->lockFilePath())) {
            return true;
        }

        // Backward-compatibility for existing deployments or local dev DBs
        // where a Super Admin already exists without an installed.lock file.
        if ($this->hasSuperAdmin()) {
            return true;
        }

        return false;
    }

    /**
     * Check whether the installer lock file exists on disk.
     */
    public function hasLockFile(): bool
    {
        return File::exists($this->lockFilePath());
    }

    public function lockFilePath(): string
    {
        return (string) config('installer.lock_file', storage_path('app/installed.lock'));
    }

    /**
     * Determine if a Super Admin user already exists in the database.
     */
    public function hasSuperAdmin(): bool
    {
        try {
            if (! $this->isDatabaseConnected()) {
                return false;
            }

            if (! Schema::hasTable('users')) {
                return false;
            }

            return User::query()->where('is_superadmin', true)->exists();
        } catch (\Throwable) {
            return false;
        }
    }

    /**
     * Determine if the currently configured database connection is reachable.
     */
    public function isDatabaseConnected(): bool
    {
        try {
            $connection = (string) config('database.default');

            if ($connection === 'sqlite') {
                $dbPath = (string) config('database.connections.sqlite.database');
                if ($dbPath === '') {
                    return false;
                }
                if ($dbPath !== ':memory:' && ! File::exists($dbPath)) {
                    return false;
                }
            }

            DB::connection()->getPdo();

            return true;
        } catch (\Throwable) {
            return false;
        }
    }

    /**
     * Determine if a database appears to be pre-configured (e.g. Ploi, Forge, Docker, CloudPanel).
     */
    public function hasConfiguredDatabase(): bool
    {
        $connection = (string) config('database.default');

        if ($connection === 'sqlite') {
            $dbPath = (string) config('database.connections.sqlite.database');

            return $dbPath !== '' && ($dbPath === ':memory:' || File::exists($dbPath));
        }

        $database = (string) config("database.connections.{$connection}.database");
        $host = (string) config("database.connections.{$connection}.host");
        $url = (string) config("database.connections.{$connection}.url");

        if ($url !== '') {
            return true;
        }

        return $database !== '' && $host !== '';
    }

    /**
     * Check whether core application tables have been migrated.
     */
    public function isMigrated(): bool
    {
        try {
            if (! $this->isDatabaseConnected()) {
                return false;
            }

            return Schema::hasTable('migrations')
                && Schema::hasTable('users')
                && Schema::hasTable('organizations')
                && Schema::hasTable('platform_settings');
        } catch (\Throwable) {
            return false;
        }
    }

    /**
     * Ensure .env and APP_KEY exist on fresh uploads (e.g. cPanel / CloudPanel zip deploys)
     * so encryption, CSRF tokens, and sessions work on the very first request.
     */
    public function bootstrapEnvironmentIfNeeded(): void
    {
        $envPath = base_path('.env');
        $examplePath = base_path('.env.example');

        if (! File::exists($envPath) && File::exists($examplePath) && is_writable(base_path())) {
            @File::copy($examplePath, $envPath);
        }

        if (empty(config('app.key'))) {
            $key = 'base64:'.base64_encode(Encrypter::generateKey((string) config('app.cipher', 'AES-256-CBC')));
            config(['app.key' => $key]);

            if (File::exists($envPath) && is_writable($envPath)) {
                $this->updateEnv(['APP_KEY' => $key]);
            }
        }
    }

    /**
     * Fall back session/cache drivers to file when database is not yet ready.
     */
    public function ensureSafeDriversBeforeInstall(): void
    {
        if (app()->runningUnitTests()) {
            return;
        }

        $sessionDriver = (string) config('session.driver');
        $cacheDriver = (string) config('cache.default');

        if ($sessionDriver !== 'database' && $cacheDriver !== 'database') {
            return;
        }

        try {
            if ($this->isDatabaseConnected()) {
                if ($sessionDriver === 'database' && ! Schema::hasTable((string) config('session.table', 'sessions'))) {
                    config(['session.driver' => 'file']);
                }
                if ($cacheDriver === 'database' && ! Schema::hasTable((string) config('cache.stores.database.table', 'cache'))) {
                    config(['cache.default' => 'file']);
                }

                return;
            }
        } catch (\Throwable) {
            // Fall through to file drivers.
        }

        if ($sessionDriver === 'database') {
            config(['session.driver' => 'file']);
        }
        if ($cacheDriver === 'database') {
            config(['cache.default' => 'file']);
        }
    }

    /**
     * Attempt automatic migration when a pre-configured database is detected (Ploi / Forge / Docker).
     *
     * @return array{migrated: bool, auto_detected: bool, error: ?string}
     */
    public function tryAutoMigrateForPreconfiguredDb(): array
    {
        if (! $this->hasConfiguredDatabase() || ! $this->isDatabaseConnected()) {
            return ['migrated' => false, 'auto_detected' => false, 'error' => null];
        }

        if ($this->isMigrated()) {
            $this->seedDefaultPlatformSettings();

            return ['migrated' => true, 'auto_detected' => true, 'error' => null];
        }

        if (! config('installer.auto_migrate', true)) {
            return ['migrated' => false, 'auto_detected' => true, 'error' => null];
        }

        try {
            $this->runMigrations();
            $this->seedDefaultPlatformSettings();
            $this->ensureStorageLink();

            return ['migrated' => true, 'auto_detected' => true, 'error' => null];
        } catch (\Throwable $e) {
            return ['migrated' => false, 'auto_detected' => true, 'error' => $e->getMessage()];
        }
    }

    /**
     * Inspect server requirements, PHP extensions, directory permissions, and hosting panel hints.
     *
     * @return array{
     *     php: array{current: string, minimum: string, ok: bool},
     *     extensions: list<array{name: string, ok: bool}>,
     *     db_drivers: list<array{name: string, label: string, ok: bool}>,
     *     permissions: list<array{path: string, label: string, ok: bool}>,
     *     optional: list<array{name: string, ok: bool, hint: string}>,
     *     panel: string,
     *     all_passed: bool
     * }
     */
    public function checkRequirements(): array
    {
        $minPhp = (string) config('installer.min_php_version', '8.3.0');
        $phpOk = version_compare(PHP_VERSION, $minPhp, '>=');

        $extensions = [];
        $allExtensionsOk = true;
        foreach ((array) config('installer.required_extensions', []) as $ext) {
            $loaded = extension_loaded((string) $ext);
            $extensions[] = ['name' => (string) $ext, 'ok' => $loaded];
            if (! $loaded) {
                $allExtensionsOk = false;
            }
        }

        $dbDrivers = [
            ['name' => 'pdo_mysql', 'label' => 'MySQL / MariaDB (pdo_mysql)', 'ok' => extension_loaded('pdo_mysql')],
            ['name' => 'pdo_pgsql', 'label' => 'PostgreSQL (pdo_pgsql)', 'ok' => extension_loaded('pdo_pgsql')],
            ['name' => 'pdo_sqlite', 'label' => 'SQLite (pdo_sqlite)', 'ok' => extension_loaded('pdo_sqlite')],
        ];
        $hasAnyDbDriver = collect($dbDrivers)->contains(fn (array $d): bool => $d['ok']);

        $envPath = base_path('.env');
        $envWritable = File::exists($envPath) ? is_writable($envPath) : is_writable(base_path());

        $permissionTargets = [
            ['path' => '.env', 'label' => '.env configuration file', 'ok' => $envWritable],
            ['path' => 'storage/app', 'label' => 'storage/app', 'ok' => is_writable(storage_path('app'))],
            ['path' => 'storage/framework', 'label' => 'storage/framework', 'ok' => is_writable(storage_path('framework'))],
            ['path' => 'storage/logs', 'label' => 'storage/logs', 'ok' => is_writable(storage_path('logs'))],
            ['path' => 'bootstrap/cache', 'label' => 'bootstrap/cache', 'ok' => is_writable(base_path('bootstrap/cache'))],
        ];
        $allPermissionsOk = collect($permissionTargets)->every(fn (array $p): bool => $p['ok']);

        $optional = [
            [
                'name' => 'Frontend Build Assets (public/build/manifest.json)',
                'ok' => File::exists(public_path('build/manifest.json')),
                'hint' => 'Run "npm ci && npm run build" or upload the pre-built public/build folder.',
            ],
            [
                'name' => 'PHP symlink() Function',
                'ok' => function_exists('symlink'),
                'hint' => 'Used for public/storage symlink (fallback supported on restricted cPanel hosts).',
            ],
            [
                'name' => 'OpenSSL & HTTPS',
                'ok' => request()->isSecure() || app()->environment('local'),
                'hint' => 'Recommended for production deployments (SSL via cPanel AutoSSL, CloudPanel, or Ploi).',
            ],
        ];

        return [
            'php' => [
                'current' => PHP_VERSION,
                'minimum' => $minPhp,
                'ok' => $phpOk,
            ],
            'extensions' => $extensions,
            'db_drivers' => $dbDrivers,
            'permissions' => $permissionTargets,
            'optional' => $optional,
            'panel' => $this->detectHostingPanel(),
            'all_passed' => $phpOk && $allExtensionsOk && $hasAnyDbDriver && $allPermissionsOk,
        ];
    }

    /**
     * Best-effort detection of the hosting panel or deployment platform.
     */
    public function detectHostingPanel(): string
    {
        $base = base_path();

        if (getenv('COOLIFY_FQDN') !== false || getenv('COOLIFY_URL') !== false) {
            return 'Coolify';
        }
        if (is_dir('/home/ploi') || str_contains($base, '/home/ploi/')) {
            return 'Ploi';
        }
        if (is_dir('/home/forge') || str_contains($base, '/home/forge/')) {
            return 'Laravel Forge';
        }
        if (is_dir('/home/clp') || is_dir('/etc/cloudpanel') || str_contains($base, '/htdocs/')) {
            return 'CloudPanel';
        }
        if (is_dir('/usr/local/cpanel') || str_contains($base, '/public_html')) {
            return 'cPanel';
        }
        if (is_dir('/usr/local/psa') || str_contains($base, '/vhosts/')) {
            return 'Plesk';
        }
        if (is_dir('/usr/local/CyberCP')) {
            return 'CyberPanel';
        }
        if (is_dir('/usr/local/directadmin')) {
            return 'DirectAdmin';
        }
        if (is_dir('/www/server/panel')) {
            return 'aaPanel';
        }
        if (is_dir('/usr/local/fastpanel2')) {
            return 'FastPanel';
        }
        if (is_dir('/usr/local/hestia')) {
            return 'HestiaCP';
        }
        if (File::exists('/.dockerenv')) {
            return 'Docker / Container';
        }

        return 'Standard PHP / Control Panel';
    }

    /**
     * Test a database connection using provided credentials before saving .env.
     *
     * @param  array<string, mixed>  $params
     * @return array{ok: bool, message: string}
     */
    public function testDatabaseConnection(array $params): array
    {
        $driver = (string) ($params['db_connection'] ?? 'mysql');

        try {
            if ($driver === 'sqlite') {
                $path = trim((string) ($params['db_database'] ?? ''));
                if ($path === '') {
                    $path = database_path('database.sqlite');
                }
                if ($path !== ':memory:') {
                    $dir = dirname($path);
                    if (! is_dir($dir)) {
                        @mkdir($dir, 0755, true);
                    }
                    if (! File::exists($path)) {
                        @touch($path);
                    }
                }

                new PDO("sqlite:{$path}");

                return ['ok' => true, 'message' => "SQLite database is accessible at {$path}."];
            }

            $host = (string) ($params['db_host'] ?? '127.0.0.1');
            $port = (string) ($params['db_port'] ?? ($driver === 'pgsql' ? '5432' : '3306'));
            $database = (string) ($params['db_database'] ?? '');
            $username = (string) ($params['db_username'] ?? '');
            $password = (string) ($params['db_password'] ?? '');

            $dsn = match ($driver) {
                'pgsql' => "pgsql:host={$host};port={$port};dbname={$database}",
                'mariadb', 'mysql' => "mysql:host={$host};port={$port};dbname={$database};charset=utf8mb4",
                default => throw new \InvalidArgumentException("Unsupported database driver: {$driver}"),
            };

            new PDO($dsn, $username, $password, [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_TIMEOUT => 5,
            ]);

            return ['ok' => true, 'message' => 'Database connection succeeded!'];
        } catch (\Throwable $e) {
            return ['ok' => false, 'message' => $e->getMessage()];
        }
    }

    /**
     * Safely update or append key=value pairs in the .env file.
     *
     * @param  array<string, string|int|bool|null>  $values
     */
    public function updateEnv(array $values): void
    {
        $envPath = base_path('.env');
        $examplePath = base_path('.env.example');

        if (! File::exists($envPath)) {
            if (File::exists($examplePath)) {
                File::copy($examplePath, $envPath);
            } else {
                File::put($envPath, '');
            }
        }

        $content = File::get($envPath);

        foreach ($values as $key => $rawValue) {
            $formatted = $this->formatEnvValue($rawValue);
            $pattern = '/^#?\s*'.preg_quote($key, '/').'\s*=.*$/m';

            if (preg_match($pattern, $content)) {
                $content = (string) preg_replace($pattern, "{$key}={$formatted}", $content, 1);
            } else {
                $content = rtrim($content, "\r\n").PHP_EOL."{$key}={$formatted}".PHP_EOL;
            }
        }

        File::put($envPath, $content);
    }

    /**
     * Apply database configuration immediately to the current PHP process.
     *
     * @param  array<string, mixed>  $params
     */
    public function applyRuntimeDatabaseConfig(array $params): void
    {
        $driver = (string) ($params['db_connection'] ?? 'mysql');

        config(['database.default' => $driver]);

        if ($driver === 'sqlite') {
            $path = trim((string) ($params['db_database'] ?? '')) ?: database_path('database.sqlite');
            config(['database.connections.sqlite.database' => $path]);
        } else {
            config([
                "database.connections.{$driver}.host" => (string) ($params['db_host'] ?? '127.0.0.1'),
                "database.connections.{$driver}.port" => (string) ($params['db_port'] ?? ($driver === 'pgsql' ? '5432' : '3306')),
                "database.connections.{$driver}.database" => (string) ($params['db_database'] ?? ''),
                "database.connections.{$driver}.username" => (string) ($params['db_username'] ?? ''),
                "database.connections.{$driver}.password" => (string) ($params['db_password'] ?? ''),
            ]);
        }

        DB::purge($driver);
        DB::reconnect($driver);
    }

    /**
     * Run all database migrations cleanly.
     */
    public function runMigrations(): string
    {
        Artisan::call('migrate', ['--force' => true]);

        return trim(Artisan::output());
    }

    /**
     * Seed default PlatformSetting entries without creating any hardcoded superadmin account.
     */
    public function seedDefaultPlatformSettings(): void
    {
        if (! Schema::hasTable('platform_settings')) {
            return;
        }

        foreach (PlatformSetting::defaultGroups() as $group => $fields) {
            foreach ($fields as $field => $defaultValue) {
                $fullKey = "{$group}.{$field}";
                if (PlatformSetting::query()->where('key', $fullKey)->exists()) {
                    continue;
                }

                $isEncrypted = in_array($fullKey, PlatformSetting::ENCRYPTED_KEYS, true);
                $stored = null;

                if ($defaultValue !== null) {
                    if (is_bool($defaultValue)) {
                        $stored = $defaultValue ? '1' : '0';
                    } elseif (is_array($defaultValue)) {
                        $stored = json_encode($defaultValue) ?: null;
                    } else {
                        $stored = (string) $defaultValue;
                    }
                }

                if ($isEncrypted && is_string($stored) && $stored !== '') {
                    $stored = Crypt::encryptString($stored);
                }

                PlatformSetting::query()->create([
                    'key' => $fullKey,
                    'group' => $group,
                    'value' => $stored,
                    'is_encrypted' => $isEncrypted,
                ]);
            }
        }
    }

    /**
     * Create the public/storage symlink if possible (safe on restricted shared hosting).
     */
    public function ensureStorageLink(): bool
    {
        $link = public_path('storage');
        if (file_exists($link) || is_link($link)) {
            return true;
        }

        if (! function_exists('symlink')) {
            return false;
        }

        try {
            Artisan::call('storage:link');

            return true;
        } catch (\Throwable) {
            return false;
        }
    }

    /**
     * Create the initial Super Admin account, optional default workspace, platform settings, and lock file.
     *
     * @param  array{
     *     name: string,
     *     email: string,
     *     password: string,
     *     platform_name?: string|null,
     *     base_domain?: string|null,
     *     support_email?: string|null,
     *     workspace_name?: string|null
     * }  $data
     * @return array{user: User, organization: ?Organization}
     */
    public function createSuperAdminAndFinalize(array $data): array
    {
        $this->seedDefaultPlatformSettings();

        [$user, $organization] = DB::transaction(function () use ($data): array {
            $user = User::query()->create([
                'name' => trim($data['name']),
                'email' => strtolower(trim($data['email'])),
                'password' => Hash::make($data['password']),
                'avatar_color' => '#102D84',
                'title' => 'Platform Administrator',
                'is_superadmin' => true,
                'status' => 'active',
                'suspended_at' => null,
                'email_verified_at' => now(),
            ]);

            $organization = null;
            $workspaceName = trim((string) ($data['workspace_name'] ?? ''));

            if ($workspaceName !== '') {
                $baseSlug = Str::slug($workspaceName) ?: 'workspace';
                $slug = $baseSlug;
                $attempt = 0;
                while (Organization::query()->where('slug', $slug)->exists()) {
                    $attempt++;
                    $slug = "{$baseSlug}-".Str::lower(Str::random(4));
                    if ($attempt > 10) {
                        $slug = "{$baseSlug}-".time();
                        break;
                    }
                }

                $organization = Organization::query()->create([
                    'name' => $workspaceName,
                    'slug' => $slug,
                    'plan' => 'enterprise',
                    'seats_limit' => 100,
                    'ai_credits_used' => 0,
                    'ai_credits_limit' => 25000,
                ]);

                $organization->users()->attach($user->id, ['role' => 'owner']);
            }

            $platformName = trim((string) ($data['platform_name'] ?? ''));
            if ($platformName !== '') {
                PlatformSetting::setValue('general.platform_name', $platformName, PlatformSetting::GROUP_GENERAL);
            }

            $baseDomain = strtolower(trim((string) ($data['base_domain'] ?? '')));
            if ($baseDomain !== '') {
                PlatformSetting::setValue('general.base_domain', $baseDomain, PlatformSetting::GROUP_GENERAL);
            }

            $supportEmail = strtolower(trim((string) ($data['support_email'] ?? $data['email'])));
            if ($supportEmail !== '') {
                PlatformSetting::setValue('general.support_email', $supportEmail, PlatformSetting::GROUP_GENERAL);
            }

            return [$user, $organization];
        });

        $this->ensureStorageLink();
        $this->writeLockFile([
            'installed_at' => now()->toIso8601String(),
            'panel' => $this->detectHostingPanel(),
            'superadmin_email' => $user->email,
            'php_version' => PHP_VERSION,
        ]);

        return [
            'user' => $user,
            'organization' => $organization,
        ];
    }

    /**
     * Write the installation lock file.
     *
     * @param  array<string, mixed>  $metadata
     */
    public function writeLockFile(array $metadata = []): void
    {
        $path = $this->lockFilePath();
        $dir = dirname($path);

        if (! is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }

        File::put($path, json_encode($metadata, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) ?: '{}');
    }

    private function formatEnvValue(string|int|bool|null $value): string
    {
        if ($value === null) {
            return '';
        }

        if (is_bool($value)) {
            return $value ? 'true' : 'false';
        }

        $str = (string) $value;
        if ($str === '') {
            return '';
        }

        if (preg_match('/[\s#"\'\\\\$]/', $str)) {
            $escaped = str_replace(['\\', '"'], ['\\\\', '\\"'], $str);

            return "\"{$escaped}\"";
        }

        return $str;
    }
}

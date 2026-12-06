<?php

namespace App\Services;

use App\Models\AppVersion;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Schema;
use Throwable;

/**
 * Tracks which ModrixCRM release is installed.
 *
 * - The code version is read from version.json, which ships with each release.
 * - The installed version is the newest row in app_versions, written when the
 *   database is brought up to date (installer, `modrix:update`, Super Admin).
 * - An update is pending when the uploaded code is newer than the installed
 *   version or when migrations have not run yet.
 */
class VersionService
{
    public const SEMVER = '/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/';

    private const CHECK_CACHE_KEY = 'modrix.update_check';

    private const CHECK_TTL_SECONDS = 43200; // 12 hours

    private ?string $manifestPath = null;

    /** Read the version manifest from another file (used by tests). */
    public function useManifest(string $path): static
    {
        $this->manifestPath = $path;

        return $this;
    }

    /** Version of the files on disk. Read directly so a stale config cache cannot hide an update. */
    public function codeVersion(): string
    {
        $manifest = $this->manifest();

        return is_string($manifest['version'] ?? null) && preg_match(self::SEMVER, $manifest['version'])
            ? $manifest['version']
            : (string) config('app.version', '0.0.0');
    }

    public function releasedAt(): ?string
    {
        $manifest = $this->manifest();

        return is_string($manifest['released_at'] ?? null) ? $manifest['released_at'] : null;
    }

    public function isTracking(): bool
    {
        try {
            return Schema::hasTable('app_versions');
        } catch (Throwable) {
            return false;
        }
    }

    /** The version the database was last brought up to, or null before tracking starts. */
    public function installedVersion(): ?string
    {
        if (! $this->isTracking()) {
            return null;
        }

        return AppVersion::query()->latest('id')->value('version');
    }

    /** Migration names that exist on disk but have not been run. */
    public function pendingMigrations(): array
    {
        try {
            $migrator = app('migrator');
            if (! $migrator->repositoryExists()) {
                return [];
            }
            $files = $migrator->getMigrationFiles(array_merge([database_path('migrations')], $migrator->paths()));
            $ran = $migrator->getRepository()->getRan();

            return array_values(array_diff(array_keys($files), $ran));
        } catch (Throwable) {
            return [];
        }
    }

    public function isUpdatePending(): bool
    {
        $installed = $this->installedVersion();

        if ($installed === null) {
            // Tracking table not migrated yet: the update creates it.
            return $this->pendingMigrations() !== [];
        }

        return version_compare($this->codeVersion(), $installed, '>') || $this->pendingMigrations() !== [];
    }

    /**
     * Bring the database up to the code version: run migrations, record the
     * release and clear cached config/routes/views.
     *
     * @return array{updated: bool, from: ?string, to: string, migrations_run: int, output: string}
     */
    public function applyUpdate(?User $user = null, string $source = 'web'): array
    {
        $from = $this->installedVersion();
        $pending = count($this->pendingMigrations());

        Artisan::call('migrate', ['--force' => true]);
        $output = trim(Artisan::output());

        // The tracking migration may just have created the table with its own baseline row.
        $installedNow = $this->installedVersion();
        $to = $this->codeVersion();
        $versionChanged = $installedNow === null || version_compare($to, $installedNow, '!=');

        // When this run created the tracking table, its baseline row already records $to.
        $record = $from !== null && ($versionChanged || $pending > 0);
        if ($record) {
            AppVersion::query()->create([
                'version' => $to,
                'previous_version' => $from ?? $installedNow,
                'type' => AppVersion::TYPE_UPDATE,
                'migrations_run' => $pending,
                'applied_by' => $user?->id,
                'source' => $source,
                'notes' => $versionChanged ? null : 'Applied pending database migrations.',
                'applied_at' => now(),
            ]);
        }

        try {
            Artisan::call('optimize:clear');
        } catch (Throwable) {
            // Cache clearing is best effort (e.g. read-only bootstrap/cache).
        }
        Cache::forget(self::CHECK_CACHE_KEY);

        return [
            'updated' => $record || ($from === null && $pending > 0),
            'from' => $from,
            'to' => $to,
            'migrations_run' => $pending,
            'output' => $output,
        ];
    }

    /**
     * Ask the configured update feed for the latest release. Cached for 12 hours.
     *
     * @return array{configured: bool, ok: bool, latest: ?string, released_at: ?string, notes: list<string>, download_url: ?string, is_newer: bool, checked_at: ?string, error: ?string}
     */
    public function checkForUpdates(bool $force = false): array
    {
        $url = trim((string) config('app.update_feed_url', ''));
        $empty = [
            'configured' => $url !== '',
            'ok' => false,
            'latest' => null,
            'released_at' => null,
            'notes' => [],
            'download_url' => null,
            'is_newer' => false,
            'checked_at' => null,
            'error' => null,
        ];

        if ($url === '' || ! preg_match('#^https?://#i', $url)) {
            return array_merge($empty, ['configured' => false]);
        }

        if ($force) {
            Cache::forget(self::CHECK_CACHE_KEY);
        }

        $result = Cache::remember(self::CHECK_CACHE_KEY, self::CHECK_TTL_SECONDS, function () use ($url, $empty) {
            try {
                $response = Http::timeout(8)->acceptJson()->get($url, ['current' => $this->codeVersion()]);
                if (! $response->successful()) {
                    return array_merge($empty, ['checked_at' => now()->toIso8601String(), 'error' => "Update server returned HTTP {$response->status()}."]);
                }

                $data = $response->json();
                $latest = is_array($data) ? ($data['version'] ?? null) : null;
                if (! is_string($latest) || ! preg_match(self::SEMVER, $latest)) {
                    return array_merge($empty, ['checked_at' => now()->toIso8601String(), 'error' => 'Update feed did not contain a valid version.']);
                }

                $notes = collect(is_array($data['notes'] ?? null) ? $data['notes'] : [])
                    ->filter(fn ($n) => is_string($n) && trim($n) !== '')
                    ->map(fn (string $n) => mb_substr(trim($n), 0, 300))
                    ->take(30)
                    ->values()
                    ->all();
                $download = is_string($data['download_url'] ?? null) && preg_match('#^https://#i', $data['download_url'])
                    ? $data['download_url']
                    : null;

                return array_merge($empty, [
                    'ok' => true,
                    'latest' => $latest,
                    'released_at' => is_string($data['released_at'] ?? null) ? mb_substr($data['released_at'], 0, 40) : null,
                    'notes' => $notes,
                    'download_url' => $download,
                    'checked_at' => now()->toIso8601String(),
                ]);
            } catch (Throwable $e) {
                return array_merge($empty, ['checked_at' => now()->toIso8601String(), 'error' => 'Could not reach the update server.']);
            }
        });

        // Compare at read time so the flag stays right after files are updated.
        $result['configured'] = true;
        $result['is_newer'] = $result['ok'] && version_compare((string) $result['latest'], $this->codeVersion(), '>');

        return $result;
    }

    /** @return Collection<int, AppVersion> */
    public function history(int $limit = 50): Collection
    {
        if (! $this->isTracking()) {
            return collect();
        }

        return AppVersion::query()->with('appliedBy:id,name,email')->latest('id')->limit($limit)->get();
    }

    /** Runtime details shown next to the version. */
    public function environment(): array
    {
        $driver = (string) config('database.default');
        $dbVersion = null;
        try {
            $dbVersion = DB::connection()->getPdo()->getAttribute(\PDO::ATTR_SERVER_VERSION);
        } catch (Throwable) {
        }

        return [
            'php' => PHP_VERSION,
            'laravel' => app()->version(),
            'database' => $driver.($dbVersion ? ' '.$dbVersion : ''),
            'environment' => (string) config('app.env'),
            'debug' => (bool) config('app.debug'),
        ];
    }

    private function manifest(): array
    {
        $raw = @file_get_contents($this->manifestPath ?? base_path('version.json'));
        $data = is_string($raw) ? json_decode($raw, true) : null;

        return is_array($data) ? $data : [];
    }
}

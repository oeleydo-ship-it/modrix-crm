<?php

namespace App\Console\Commands;

use App\Services\VersionService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;

/**
 * Author tool: bump version.json and open a CHANGELOG.md section before
 * building a new release with `modrix:package`.
 */
class ReleaseVersion extends Command
{
    protected $signature = 'modrix:release
        {version=patch : "major", "minor", "patch" or an exact version such as 1.2.0}
        {--date= : Release date (YYYY-MM-DD), defaults to today}';

    protected $description = 'Set the next ModrixCRM version in version.json and add a CHANGELOG.md entry.';

    public function handle(VersionService $versions): int
    {
        $current = $versions->codeVersion();
        $next = $this->nextVersion($current, (string) $this->argument('version'));

        if ($next === null) {
            $this->error('Use major, minor, patch or a version like 1.2.0.');

            return self::FAILURE;
        }
        if (version_compare($next, $current, '<=')) {
            $this->error("{$next} is not newer than the current version {$current}.");

            return self::FAILURE;
        }

        $date = (string) ($this->option('date') ?: now()->toDateString());
        if (! preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
            $this->error('Use --date=YYYY-MM-DD.');

            return self::FAILURE;
        }

        File::put(base_path('version.json'), json_encode(
            ['version' => $next, 'released_at' => $date],
            JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES,
        )."\n");

        $changelog = base_path('CHANGELOG.md');
        $existing = File::exists($changelog) ? File::get($changelog) : "# Changelog\n";
        $entry = "## [{$next}] - {$date}\n\n- Describe the changes in this release.\n\n";
        $updated = preg_match('/^## \[/m', $existing, $m, PREG_OFFSET_CAPTURE)
            ? substr($existing, 0, $m[0][1]).$entry.substr($existing, $m[0][1])
            : rtrim($existing)."\n\n".$entry;
        File::put($changelog, $updated);

        $this->info("Version set to {$next} ({$date}).");
        $this->line('Next: edit CHANGELOG.md, build assets, then run php artisan modrix:package.');

        return self::SUCCESS;
    }

    private function nextVersion(string $current, string $input): ?string
    {
        [$major, $minor, $patch] = array_map('intval', array_slice(explode('.', preg_replace('/[-+].*$/', '', $current)) + [0, 0, 0], 0, 3));

        return match ($input) {
            'major' => ($major + 1).'.0.0',
            'minor' => "{$major}.".($minor + 1).'.0',
            'patch' => "{$major}.{$minor}.".($patch + 1),
            default => preg_match(VersionService::SEMVER, $input) ? $input : null,
        };
    }
}

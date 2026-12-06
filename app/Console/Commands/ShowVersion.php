<?php

namespace App\Console\Commands;

use App\Services\VersionService;
use Illuminate\Console\Command;

class ShowVersion extends Command
{
    protected $signature = 'modrix:version
        {--check : Also ask the update feed (MODRIX_UPDATE_FEED_URL) for the latest release}';

    protected $description = 'Show the ModrixCRM code version, the installed version and the update history.';

    public function handle(VersionService $versions): int
    {
        $code = $versions->codeVersion();
        $installed = $versions->installedVersion();

        $this->table(['', ''], [
            ['Code version (version.json)', $code.($versions->releasedAt() ? ' · '.$versions->releasedAt() : '')],
            ['Installed version (database)', $installed ?? 'not tracked yet'],
            ['Pending migrations', (string) count($versions->pendingMigrations())],
            ['Update pending', $versions->isUpdatePending() ? 'yes: run php artisan modrix:update' : 'no'],
        ]);

        if ($this->option('check')) {
            $feed = $versions->checkForUpdates(true);
            if (! $feed['configured']) {
                $this->line('Update feed: not configured (set MODRIX_UPDATE_FEED_URL).');
            } elseif (! $feed['ok']) {
                $this->warn('Update feed: '.$feed['error']);
            } elseif ($feed['is_newer']) {
                $this->info("New release available: {$feed['latest']}".($feed['download_url'] ? " ({$feed['download_url']})" : ''));
            } else {
                $this->info("You are on the latest release ({$feed['latest']}).");
            }
        }

        $history = $versions->history(10);
        if ($history->isNotEmpty()) {
            $this->newLine();
            $this->line('Recent history');
            $this->table(['Version', 'From', 'Type', 'Migrations', 'Source', 'Applied'], $history->map(fn ($v) => [
                $v->version,
                $v->previous_version ?? '—',
                $v->type,
                $v->migrations_run,
                $v->source,
                $v->applied_at?->toDateTimeString(),
            ])->all());
        }

        return self::SUCCESS;
    }
}

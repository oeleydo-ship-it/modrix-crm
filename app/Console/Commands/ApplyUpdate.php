<?php

namespace App\Console\Commands;

use App\Services\VersionService;
use Illuminate\Console\Command;

class ApplyUpdate extends Command
{
    protected $signature = 'modrix:update';

    protected $description = 'Apply an uploaded ModrixCRM release: run migrations, record the new version and clear caches.';

    public function handle(VersionService $versions): int
    {
        if (! $versions->isUpdatePending()) {
            $this->info('ModrixCRM '.$versions->codeVersion().' is already up to date.');

            return self::SUCCESS;
        }

        $this->info('Updating ModrixCRM to '.$versions->codeVersion().'...');
        $result = $versions->applyUpdate(null, 'cli');

        if ($result['output'] !== '') {
            $this->line($result['output']);
        }
        $from = $result['from'] ?? 'untracked';
        $this->info("✓ Updated {$from} → {$result['to']} ({$result['migrations_run']} migrations).");

        return self::SUCCESS;
    }
}

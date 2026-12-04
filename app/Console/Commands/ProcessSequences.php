<?php

namespace App\Console\Commands;

use App\Services\SequenceService;
use Illuminate\Console\Command;

class ProcessSequences extends Command
{
    protected $signature = 'modrix:sequences {--org= : Organization ID} {--sequence= : Sequence ID}';

    protected $description = 'Process due email sequence enrollments and send scheduled step emails';

    public function handle(SequenceService $sequenceService): int
    {
        $orgId = $this->option('org') !== null ? (int) $this->option('org') : null;
        $sequenceId = $this->option('sequence') !== null ? (int) $this->option('sequence') : null;

        $count = $sequenceService->processDueEnrollments($orgId, $sequenceId);

        $this->info("Processed {$count} sequence email(s).");

        return self::SUCCESS;
    }
}

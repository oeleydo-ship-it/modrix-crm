<?php

namespace App\Console\Commands;

use App\Models\CalendarConnection;
use App\Models\EmailConnection;
use App\Models\Organization;
use App\Services\CalendarSyncService;
use App\Services\EmailSyncService;
use App\Support\TenantContext;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;
use Throwable;

class SyncConnectedAccounts extends Command
{
    protected $signature = 'modrix:sync-accounts';

    protected $description = 'Poll due active Calendar and Email sync connections across workspaces.';

    public function handle(CalendarSyncService $calendarSync, EmailSyncService $emailSync): int
    {
        $calSynced = 0;
        $emailSynced = 0;

        $calendars = CalendarConnection::withoutGlobalScopes()
            ->where('is_active', true)
            ->where('status', '!=', 'paused')
            ->get();

        foreach ($calendars as $conn) {
            $interval = max(5, (int) ($conn->sync_interval_minutes ?: 15));
            if ($conn->last_synced_at && $conn->last_synced_at->diffInMinutes(now()) < $interval) {
                continue;
            }

            try {
                $org = Organization::query()->find($conn->org_id);
                if (! $org) {
                    continue;
                }
                TenantContext::set($org);
                $calendarSync->syncConnection($conn);
                $calSynced++;
            } catch (Throwable $e) {
                Log::warning('Scheduled calendar sync failed', [
                    'connection_id' => $conn->id,
                    'error' => $e->getMessage(),
                ]);
            }
        }

        $emails = EmailConnection::withoutGlobalScopes()
            ->where('is_active', true)
            ->where('status', '!=', 'paused')
            ->get();

        foreach ($emails as $conn) {
            $interval = max(5, (int) ($conn->sync_interval_minutes ?: 10));
            if ($conn->last_synced_at && $conn->last_synced_at->diffInMinutes(now()) < $interval) {
                continue;
            }

            try {
                $org = Organization::query()->find($conn->org_id);
                if (! $org) {
                    continue;
                }
                TenantContext::set($org);
                $emailSync->syncConnection($conn);
                $emailSynced++;
            } catch (Throwable $e) {
                Log::warning('Scheduled email sync failed', [
                    'connection_id' => $conn->id,
                    'error' => $e->getMessage(),
                ]);
            }
        }

        $this->info("Synced {$calSynced} calendar(s) and {$emailSynced} mailbox(es).");

        return self::SUCCESS;
    }
}

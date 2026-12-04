<?php

namespace App\Http\Controllers\SuperAdmin;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Organization;
use App\Models\PlatformSetting;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Inertia\Inertia;
use Inertia\Response;

class AuditController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $orgId = $request->query('org_id');
        $category = trim((string) $request->query('category', ''));

        $orgNames = Organization::query()->pluck('name', 'id');

        $logs = AuditLog::withoutGlobalScopes()
            ->with('actor:id,name,email,avatar_color')
            ->when($orgId !== null && $orgId !== '', fn ($q) => $q->where('org_id', (int) $orgId))
            ->when($category !== '', fn ($q) => $q->where('action', 'like', "{$category}%"))
            ->when($search !== '', function ($q) use ($search) {
                $like = '%'.mb_strtolower($search).'%';
                $q->where(function ($sub) use ($like) {
                    $sub->whereRaw('LOWER(action) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(resource_type) LIKE ?', [$like])
                        ->orWhereHas('actor', function ($aq) use ($like) {
                            $aq->whereRaw('LOWER(name) LIKE ?', [$like])
                                ->orWhereRaw('LOWER(email) LIKE ?', [$like]);
                        });
                });
            })
            ->latest('id')
            ->paginate(20)
            ->withQueryString()
            ->through(fn (AuditLog $log) => [
                'id' => $log->id,
                'org_id' => $log->org_id,
                'org_name' => $orgNames[$log->org_id] ?? 'Platform',
                'action' => $log->action,
                'resource_type' => $log->resource_type,
                'resource_id' => $log->resource_id,
                'metadata' => $log->metadata,
                'actor' => $log->actor,
                'created_at' => $log->created_at?->toIso8601String(),
            ]);

        $dbHealthy = true;
        try {
            DB::select('SELECT 1');
        } catch (\Throwable) {
            $dbHealthy = false;
        }

        $pendingJobs = Schema::hasTable('jobs') ? (int) DB::table('jobs')->count() : 0;
        $failedJobsCount = Schema::hasTable('failed_jobs') ? (int) DB::table('failed_jobs')->count() : 0;
        $recentFailedJobs = Schema::hasTable('failed_jobs')
            ? DB::table('failed_jobs')
                ->orderByDesc('id')
                ->limit(10)
                ->get(['id', 'uuid', 'connection', 'queue', 'failed_at'])
            : collect();

        $smtpConfig = PlatformSetting::getGroup(PlatformSetting::GROUP_SMTP);
        $aiConfig = PlatformSetting::getGroup(PlatformSetting::GROUP_AI);
        $cfConfig = PlatformSetting::getGroup(PlatformSetting::GROUP_CLOUDFLARE);
        $payConfig = PlatformSetting::getGroup(PlatformSetting::GROUP_PAYMENT);

        return Inertia::render('SuperAdmin/AuditLogs', [
            'logs' => $logs,
            'organizations' => Organization::query()->orderBy('name')->get(['id', 'name']),
            'filters' => [
                'search' => $search,
                'org_id' => $orgId ? (string) $orgId : '',
                'category' => $category,
            ],
            'systemHealth' => [
                'db_healthy' => $dbHealthy,
                'php_version' => PHP_VERSION,
                'laravel_version' => app()->version(),
                'queue_connection' => (string) config('queue.default', 'sync'),
                'cache_driver' => (string) config('cache.default', 'file'),
                'pending_jobs' => $pendingJobs,
                'failed_jobs' => $failedJobsCount,
                'recent_failed_jobs' => $recentFailedJobs,
                'integrations' => [
                    'smtp' => ! empty($smtpConfig['host']),
                    'ai' => ! empty($aiConfig['active_provider']) || ! empty($aiConfig['openai_api_key']) || ! empty($aiConfig['claude_api_key']) || ! empty($aiConfig['gemini_api_key']),
                    'cloudflare' => ! empty($cfConfig['api_token']) && ! empty($cfConfig['zone_id']),
                    'payments' => ! empty($payConfig['stripe_enabled']) || ! empty($payConfig['paypal_enabled']) || ! empty($payConfig['razorpay_enabled']),
                ],
            ],
        ]);
    }

    public function retryFailedJobs(): RedirectResponse
    {
        Artisan::call('queue:retry', ['id' => ['all']]);

        return redirect()->back()->with('success', 'Queued all failed jobs for retry.');
    }

    public function clearFailedJobs(): RedirectResponse
    {
        Artisan::call('queue:flush');

        return redirect()->back()->with('success', 'Cleared all failed jobs.');
    }
}

<?php

namespace App\Http\Controllers\SuperAdmin;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Contact;
use App\Models\Deal;
use App\Models\Organization;
use App\Models\PlatformSetting;
use App\Models\Project;
use App\Models\Ticket;
use App\Models\User;
use App\Models\WorkspaceDomain;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    public function index(): Response
    {
        $totalWorkspaces = Organization::query()->count();
        $activeWorkspaces = Organization::query()->where('status', 'active')->count();
        $suspendedWorkspaces = Organization::query()->where('status', 'suspended')->count();

        $totalUsers = User::query()->count();
        $activeUsers = User::query()->where('status', 'active')->count();
        $suspendedUsers = User::query()->where('status', 'suspended')->count();
        $superadminUsers = User::query()->where('is_superadmin', true)->count();

        $verifiedCustomDomains = WorkspaceDomain::query()
            ->customDomains()
            ->active()
            ->count();

        $activeSubdomains = WorkspaceDomain::query()
            ->subdomains()
            ->active()
            ->count();

        $totalAiCreditsUsed = (int) Organization::query()->sum('ai_credits_used');
        $totalAiCreditsLimit = (int) Organization::query()->sum('ai_credits_limit');

        $planCounts = Organization::query()
            ->selectRaw('plan, COUNT(*) as aggregate')
            ->groupBy('plan')
            ->pluck('aggregate', 'plan');

        $planBreakdown = collect(['free', 'pro', 'enterprise'])
            ->map(fn (string $plan) => [
                'plan' => $plan,
                'count' => (int) ($planCounts[$plan] ?? 0),
            ])
            ->values();

        // Cross-tenant CRM & Delivery entity totals
        $totalContacts = (int) Contact::withoutGlobalScopes()->count();
        $totalDeals = (int) Deal::withoutGlobalScopes()->count();
        $totalPipelineValue = (float) Deal::withoutGlobalScopes()->sum('value');
        $totalProjects = (int) Project::withoutGlobalScopes()->count();
        $totalTickets = (int) Ticket::withoutGlobalScopes()->count();

        $thirtyDaysAgo = now()->subDays(30);
        $newWorkspaces30d = (int) Organization::query()->where('created_at', '>=', $thirtyDaysAgo)->count();
        $newUsers30d = (int) User::query()->where('created_at', '>=', $thirtyDaysAgo)->count();

        // Estimated MRR from plan pricing settings
        $plansConfig = PlatformSetting::getGroup(PlatformSetting::GROUP_PLANS);
        $proPrice = (float) ($plansConfig['pro_monthly_price'] ?? 49);
        $enterprisePrice = (float) ($plansConfig['enterprise_monthly_price'] ?? 149);
        $estimatedMrr = round(
            ((int) ($planCounts['pro'] ?? 0) * $proPrice)
            + ((int) ($planCounts['enterprise'] ?? 0) * $enterprisePrice),
            2
        );

        // 6-month growth series
        $growthSeries = collect(range(5, 0))
            ->map(function (int $monthsAgo): array {
                $start = Carbon::now()->startOfMonth()->subMonths($monthsAgo);
                $end = $start->copy()->endOfMonth();

                return [
                    'month' => $start->format('M Y'),
                    'short_month' => $start->format('M'),
                    'workspaces' => (int) Organization::query()
                        ->whereBetween('created_at', [$start, $end])
                        ->count(),
                    'users' => (int) User::query()
                        ->whereBetween('created_at', [$start, $end])
                        ->count(),
                ];
            })
            ->values();

        // System health & integration readiness
        $dbHealthy = true;
        try {
            DB::select('SELECT 1');
        } catch (\Throwable) {
            $dbHealthy = false;
        }

        $pendingJobs = Schema::hasTable('jobs') ? (int) DB::table('jobs')->count() : 0;
        $failedJobs = Schema::hasTable('failed_jobs') ? (int) DB::table('failed_jobs')->count() : 0;

        $smtpConfig = PlatformSetting::getGroup(PlatformSetting::GROUP_SMTP);
        $aiConfig = PlatformSetting::getGroup(PlatformSetting::GROUP_AI);
        $cfConfig = PlatformSetting::getGroup(PlatformSetting::GROUP_CLOUDFLARE);
        $payConfig = PlatformSetting::getGroup(PlatformSetting::GROUP_PAYMENT);

        $systemHealth = [
            'db_healthy' => $dbHealthy,
            'php_version' => PHP_VERSION,
            'laravel_version' => app()->version(),
            'queue_connection' => (string) config('queue.default', 'sync'),
            'cache_driver' => (string) config('cache.default', 'file'),
            'pending_jobs' => $pendingJobs,
            'failed_jobs' => $failedJobs,
            'integrations' => [
                'smtp' => ! empty($smtpConfig['host']),
                'ai' => ! empty($aiConfig['active_provider']) || ! empty($aiConfig['openai_api_key']) || ! empty($aiConfig['claude_api_key']) || ! empty($aiConfig['gemini_api_key']),
                'cloudflare' => ! empty($cfConfig['api_token']) && ! empty($cfConfig['zone_id']),
                'payments' => ! empty($payConfig['stripe_enabled']) || ! empty($payConfig['paypal_enabled']) || ! empty($payConfig['razorpay_enabled']),
            ],
        ];

        $recentWorkspaces = Organization::query()
            ->withCount(['users', 'domains'])
            ->latest('id')
            ->limit(6)
            ->get();

        $recentUsers = User::query()
            ->withCount('organizations')
            ->latest('id')
            ->limit(6)
            ->get([
                'id',
                'name',
                'email',
                'is_superadmin',
                'status',
                'avatar_color',
                'title',
                'last_login_at',
                'suspended_at',
                'created_at',
            ]);

        $orgNames = Organization::query()->pluck('name', 'id');
        $recentAuditLogs = AuditLog::withoutGlobalScopes()
            ->with('actor:id,name,email,avatar_color')
            ->latest('id')
            ->limit(8)
            ->get()
            ->map(fn (AuditLog $log) => [
                'id' => $log->id,
                'org_id' => $log->org_id,
                'org_name' => $orgNames[$log->org_id] ?? 'Platform',
                'action' => $log->action,
                'resource_type' => $log->resource_type,
                'resource_id' => $log->resource_id,
                'actor' => $log->actor,
                'created_at' => $log->created_at?->toIso8601String(),
            ]);

        return Inertia::render('SuperAdmin/Dashboard', [
            'kpis' => [
                'total_workspaces' => $totalWorkspaces,
                'active_workspaces' => $activeWorkspaces,
                'suspended_workspaces' => $suspendedWorkspaces,
                'total_users' => $totalUsers,
                'active_users' => $activeUsers,
                'suspended_users' => $suspendedUsers,
                'superadmin_users' => $superadminUsers,
                'verified_custom_domains' => $verifiedCustomDomains,
                'active_subdomains' => $activeSubdomains,
                'total_ai_credits_used' => $totalAiCreditsUsed,
                'total_ai_credits_limit' => $totalAiCreditsLimit,
                'total_contacts' => $totalContacts,
                'total_deals' => $totalDeals,
                'total_pipeline_value' => $totalPipelineValue,
                'total_projects' => $totalProjects,
                'total_tickets' => $totalTickets,
                'new_workspaces_30d' => $newWorkspaces30d,
                'new_users_30d' => $newUsers30d,
                'estimated_mrr' => $estimatedMrr,
            ],
            'planBreakdown' => $planBreakdown,
            'growthSeries' => $growthSeries,
            'systemHealth' => $systemHealth,
            'recentWorkspaces' => $recentWorkspaces,
            'recentUsers' => $recentUsers,
            'recentAuditLogs' => $recentAuditLogs,
        ]);
    }
}

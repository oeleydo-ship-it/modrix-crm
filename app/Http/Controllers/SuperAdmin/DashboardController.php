<?php

namespace App\Http\Controllers\SuperAdmin;

use App\Http\Controllers\Controller;
use App\Models\Organization;
use App\Models\User;
use App\Models\WorkspaceDomain;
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
            ],
            'planBreakdown' => $planBreakdown,
            'recentWorkspaces' => $recentWorkspaces,
            'recentUsers' => $recentUsers,
        ]);
    }
}

<?php

namespace App\Http\Middleware;

use App\Models\Organization;
use App\Models\PlatformSetting;
use App\Support\TenantContext;
use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that's loaded on the first page visit.
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determines the current asset version.
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        return [
            ...parent::share($request),
            'auth' => [
                'impersonating' => fn () => $request->session()->has('impersonating_from_id'),
                'user' => fn () => $request->user()?->only([
                    'id',
                    'name',
                    'email',
                    'avatar_color',
                    'avatar_url',
                    'title',
                    'timezone',
                    'notification_prefs',
                    'is_superadmin',
                    'status',
                    'email_verified_at',
                    'last_login_at',
                    'created_at',
                    'updated_at',
                ]),
            ],
            'platformBranding' => fn () => $this->resolvePlatformBranding(),
            // Only Super Admins learn whether an update is waiting; the check scans migrations.
            'appVersion' => function () use ($request): array {
                $versions = app(\App\Services\VersionService::class);
                $isSuperAdmin = (bool) $request->user()?->is_superadmin;

                return [
                    'version' => $versions->codeVersion(),
                    'update_pending' => $isSuperAdmin ? $this->safeUpdatePending($versions) : false,
                ];
            },
            'hostWorkspace' => function () use ($request): ?array {
                $org = $request->attributes->get('hostWorkspace');
                if (! $org instanceof Organization) {
                    return null;
                }

                return [
                    'id' => $org->id,
                    'name' => $org->name,
                    'slug' => $org->slug,
                    'subdomain' => $org->subdomain,
                    'custom_domain' => $org->custom_domain,
                    'status' => $org->status ?? 'active',
                    'logo_url' => $org->resolvedLogoUrl(),
                ];
            },
            'currentOrg' => fn () => $this->resolveCurrentOrg($request),
            'organizations' => fn () => $this->resolveUserOrganizations($request),
            'currentRole' => fn () => $this->resolveCurrentRole($request),
            'currentPermissions' => fn () => TenantContext::permissions(),
            'currentCustomRole' => fn () => TenantContext::customRole()?->only(['id', 'name', 'slug', 'color', 'base_role']),
            'adminTheme' => fn () => $this->resolveCurrentOrg($request)?->resolvedTheme() ?? Organization::defaultTheme(),
            'orgSettings' => fn () => $this->resolveCurrentOrg($request)?->resolvedSettings() ?? Organization::defaultSettings(),
            'moduleSetup' => fn () => $this->resolveCurrentOrg($request)?->resolvedModuleSetup() ?? Organization::defaultModuleSetup(),
            'hiddenModules' => fn () => PlatformSetting::hiddenModules(),
            'aiQuota' => function () use ($request): array {
                $org = $this->resolveCurrentOrg($request);

                if (! $org) {
                    return [
                        'used' => 0,
                        'limit' => 0,
                        'remaining' => 0,
                    ];
                }

                $used = (int) $org->ai_credits_used;
                $limit = (int) $org->ai_credits_limit;

                return [
                    'used' => $used,
                    'limit' => $limit,
                    'remaining' => max(0, $limit - $used),
                ];
            },
            'planGates' => fn () => $this->resolveCurrentOrg($request)?->planConfig()['gates'] ?? [],
            'planQuotas' => function () use ($request): array {
                $org = $this->resolveCurrentOrg($request);
                if (! $org) {
                    return [];
                }
                $cfg = $org->planConfig();

                return [
                    'seats_limit' => (int) ($org->seats_limit ?? $cfg['seats_limit'] ?? 5),
                    'ai_credits_limit' => (int) ($org->ai_credits_limit ?? $cfg['ai_credits_limit'] ?? 500),
                    'contacts_limit' => (int) ($cfg['contacts_limit'] ?? 0),
                    'companies_limit' => (int) ($cfg['companies_limit'] ?? 0),
                    'deals_limit' => (int) ($cfg['deals_limit'] ?? 0),
                    'quotes_limit' => (int) ($cfg['quotes_limit'] ?? 0),
                    'projects_limit' => (int) ($cfg['projects_limit'] ?? 0),
                    'tasks_limit' => (int) ($cfg['tasks_limit'] ?? 0),
                    'properties_limit' => (int) ($cfg['properties_limit'] ?? 0),
                ];
            },
            'flash' => [
                'success' => fn () => $request->session()->get('success'),
                'error' => fn () => $request->session()->get('error'),
                'createdCompanyId' => fn () => $request->session()->get('createdCompanyId'),
                'newApiKey' => fn () => $request->session()->get('newApiKey'),
            ],
        ];
    }

    private function resolveUserOrganizations(Request $request)
    {
        if ($request->attributes->has('inertia.user_orgs')) {
            return $request->attributes->get('inertia.user_orgs');
        }

        $user = $request->user();
        $orgs = $user
            ? $user->organizations()->orderBy('organizations.id')->get()
            : collect();

        $request->attributes->set('inertia.user_orgs', $orgs);

        return $orgs;
    }

    private function resolveCurrentOrg(Request $request): ?Organization
    {
        if ($org = TenantContext::organization()) {
            return $org;
        }

        if ($request->attributes->has('inertia.current_org')) {
            return $request->attributes->get('inertia.current_org');
        }

        $user = $request->user();
        if (! $user) {
            return null;
        }

        $organizations = $this->resolveUserOrganizations($request);
        $sessionOrgId = $request->hasSession() ? $request->session()->get('current_org_id') : null;

        $resolved = ($sessionOrgId ? $organizations->firstWhere('id', (int) $sessionOrgId) : null)
            ?? $organizations->first();

        $request->attributes->set('inertia.current_org', $resolved);

        return $resolved;
    }

    private function resolveCurrentRole(Request $request): ?string
    {
        if ($role = TenantContext::role()) {
            return $role;
        }

        return $this->resolveCurrentOrg($request)?->pivot?->role;
    }

    /**
     * @return array{
     *     app_name: string,
     *     tagline: string,
     *     logo_url: string|null,
     *     dark_logo_url: string|null,
     *     favicon_url: string|null,
     *     base_domain: string
     * }
     */
    private function safeUpdatePending(\App\Services\VersionService $versions): bool
    {
        try {
            return $versions->isUpdatePending();
        } catch (\Throwable) {
            return false;
        }
    }

    private function resolvePlatformBranding(): array
    {
        try {
            return PlatformSetting::branding();
        } catch (\Throwable) {
            return [
                'app_name' => (string) config('app.name', 'ModrixCRM'),
                'tagline' => 'AI-Native CRM & Project Delivery Platform',
                'logo_url' => null,
                'dark_logo_url' => null,
                'favicon_url' => null,
                'base_domain' => '',
            ];
        }
    }
}

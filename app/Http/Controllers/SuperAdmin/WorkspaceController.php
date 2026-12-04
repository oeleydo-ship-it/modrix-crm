<?php

namespace App\Http\Controllers\SuperAdmin;

use App\Http\Controllers\Controller;
use App\Models\Organization;
use App\Models\User;
use App\Models\WorkspaceDomain;
use App\Services\CloudflareService;
use App\Services\PaymentGatewayService;
use App\Services\WorkspaceStarterTemplateService;
use App\Support\TenantContext;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class WorkspaceController extends Controller
{
    public const RESERVED_SUBDOMAINS = [
        'www',
        'api',
        'app',
        'admin',
        'superadmin',
        'mail',
        'smtp',
        'cdn',
        'billing',
        'docs',
        'status',
    ];

    public function index(Request $request, CloudflareService $cloudflare): Response
    {
        $search = trim((string) $request->query('search', ''));
        $plan = trim((string) $request->query('plan', ''));
        $status = trim((string) $request->query('status', ''));

        $workspaces = Organization::query()
            ->withCount(['users', 'domains', 'contacts', 'deals', 'projects', 'tickets'])
            ->with([
                'domains' => fn ($q) => $q->latest('id'),
                'users:id,name,email,avatar_color,last_login_at',
            ])
            ->when($search !== '', function ($q) use ($search) {
                $like = '%'.mb_strtolower($search).'%';
                $q->where(function ($sub) use ($like) {
                    $sub->whereRaw('LOWER(name) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(slug) LIKE ?', [$like])
                        ->orWhereRaw("LOWER(COALESCE(subdomain, '')) LIKE ?", [$like])
                        ->orWhereRaw("LOWER(COALESCE(custom_domain, '')) LIKE ?", [$like]);
                });
            })
            ->when(in_array($plan, ['free', 'pro', 'enterprise'], true), fn ($q) => $q->where('plan', $plan))
            ->when(in_array($status, ['active', 'suspended'], true), fn ($q) => $q->where('status', $status))
            ->latest('id')
            ->paginate(15)
            ->withQueryString();

        $users = User::query()
            ->orderBy('name')
            ->get(['id', 'name', 'email']);

        return Inertia::render('SuperAdmin/Workspaces', [
            'workspaces' => $workspaces,
            'filters' => [
                'search' => $search,
                'plan' => $plan,
                'status' => $status,
            ],
            'users' => $users,
            'baseDomain' => $cloudflare->config()['base_domain'],
        ]);
    }

    public function store(
        Request $request,
        CloudflareService $cloudflare,
        PaymentGatewayService $payments,
    ): RedirectResponse {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'owner_id' => ['nullable', 'integer', 'exists:users,id'],
            'owner_email' => ['nullable', 'email', 'max:255'],
            'plan' => ['required', 'in:free,pro,enterprise'],
            'subdomain' => ['nullable', 'string', 'min:3', 'max:63', 'regex:/^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])?$/'],
            'seats_limit' => ['nullable', 'integer', 'min:1', 'max:100000'],
            'ai_credits_limit' => ['nullable', 'integer', 'min:0', 'max:100000000'],
        ]);

        $subdomainLabel = isset($validated['subdomain']) && $validated['subdomain'] !== ''
            ? strtolower(trim($validated['subdomain']))
            : null;

        if ($subdomainLabel !== null) {
            $this->assertSubdomainAvailable($subdomainLabel, null, $cloudflare->config()['base_domain']);
        }

        $owner = null;
        if (! empty($validated['owner_id'])) {
            $owner = User::find($validated['owner_id']);
        } elseif (! empty($validated['owner_email'])) {
            $owner = User::where('email', $validated['owner_email'])->first();
        }
        $owner ??= $request->user();

        $limits = $payments->planLimits($validated['plan']);

        $organization = DB::transaction(function () use ($validated, $owner, $limits) {
            $baseSlug = Str::slug($validated['name']) ?: 'workspace';
            $slug = $baseSlug;
            while (Organization::where('slug', $slug)->exists()) {
                $slug = "{$baseSlug}-".Str::lower(Str::random(4));
            }

            $org = Organization::create([
                'name' => $validated['name'],
                'slug' => $slug,
                'plan' => $validated['plan'],
                'status' => 'active',
                'seats_limit' => $validated['seats_limit'] ?? $limits['seats'],
                'ai_credits_used' => 0,
                'ai_credits_limit' => $validated['ai_credits_limit'] ?? $limits['ai_credits'],
            ]);

            if ($owner) {
                $org->users()->attach($owner->id, ['role' => 'owner']);
            }

            app(\App\Services\WorkspaceStarterTemplateService::class)->seedForOrganization($org, $owner);

            return $org;
        });

        if ($subdomainLabel !== null) {
            $result = $cloudflare->registerSubdomain($subdomainLabel);
            if (! $result['success']) {
                return redirect()->back()->with('error', "Workspace created, but subdomain registration failed: {$result['message']}");
            }

            WorkspaceDomain::create([
                'org_id' => $organization->id,
                'type' => WorkspaceDomain::TYPE_SUBDOMAIN,
                'domain' => $result['domain'],
                'subdomain_label' => $subdomainLabel,
                'status' => $result['status'],
                'ssl_status' => $result['ssl_status'],
                'cloudflare_record_id' => $result['record_id'] ?? null,
                'cname_target' => $result['cname_target'],
                'verified_at' => now(),
                'last_checked_at' => now(),
                'is_primary' => $organization->custom_domain === null,
            ]);

            $organization->update(['subdomain' => $subdomainLabel]);
        }

        return redirect()->back()->with('success', "Workspace \"{$organization->name}\" created.");
    }

    public function update(
        Request $request,
        Organization $organization,
        CloudflareService $cloudflare,
    ): RedirectResponse {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'plan' => ['required', 'in:free,pro,enterprise'],
            'seats_limit' => ['required', 'integer', 'min:1', 'max:100000'],
            'ai_credits_limit' => ['required', 'integer', 'min:0', 'max:100000000'],
            'status' => ['required', 'in:active,suspended'],
            'subdomain' => ['nullable', 'string', 'min:3', 'max:63', 'regex:/^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])?$/'],
        ]);

        $newSubdomain = isset($validated['subdomain']) && trim($validated['subdomain']) !== ''
            ? strtolower(trim($validated['subdomain']))
            : null;

        if ($newSubdomain !== $organization->subdomain) {
            if ($newSubdomain !== null) {
                $this->assertSubdomainAvailable($newSubdomain, $organization->id, $cloudflare->config()['base_domain']);
            }

            $existingDomain = $organization->domains()->subdomains()->first();
            if ($existingDomain) {
                $cloudflare->deleteSubdomain($existingDomain->cloudflare_record_id, $existingDomain->domain);
                $existingDomain->delete();
            }

            if ($newSubdomain !== null) {
                $result = $cloudflare->registerSubdomain($newSubdomain);
                if (! $result['success']) {
                    return redirect()->back()->with('error', "Subdomain update failed: {$result['message']}");
                }

                WorkspaceDomain::create([
                    'org_id' => $organization->id,
                    'type' => WorkspaceDomain::TYPE_SUBDOMAIN,
                    'domain' => $result['domain'],
                    'subdomain_label' => $newSubdomain,
                    'status' => $result['status'],
                    'ssl_status' => $result['ssl_status'],
                    'cloudflare_record_id' => $result['record_id'] ?? null,
                    'cname_target' => $result['cname_target'],
                    'verified_at' => now(),
                    'last_checked_at' => now(),
                    'is_primary' => $organization->custom_domain === null,
                ]);
            }
        }

        $organization->update([
            'name' => $validated['name'],
            'plan' => $validated['plan'],
            'seats_limit' => (int) $validated['seats_limit'],
            'ai_credits_limit' => (int) $validated['ai_credits_limit'],
            'status' => $validated['status'],
            'suspended_at' => $validated['status'] === 'suspended' ? ($organization->suspended_at ?? now()) : null,
            'subdomain' => $newSubdomain,
        ]);

        return redirect()->back()->with('success', "Workspace \"{$organization->name}\" updated.");
    }

    public function toggleStatus(Organization $organization): RedirectResponse
    {
        $nextStatus = $organization->isSuspended() ? 'active' : 'suspended';
        $organization->update([
            'status' => $nextStatus,
            'suspended_at' => $nextStatus === 'suspended' ? now() : null,
        ]);

        return redirect()->back()->with('success', "Workspace \"{$organization->name}\" is now {$nextStatus}.");
    }

    public function resetAiCredits(Organization $organization): RedirectResponse
    {
        $organization->update(['ai_credits_used' => 0]);

        return redirect()->back()->with('success', "Reset AI credits for \"{$organization->name}\".");
    }

    public function seedStarterTemplates(
        Organization $organization,
        WorkspaceStarterTemplateService $starterTemplates,
    ): RedirectResponse {
        $owner = $organization->users()->orderBy('users.id')->first();
        $starterTemplates->seedForOrganization($organization, $owner);

        return redirect()->back()->with('success', "Starter templates provisioned for \"{$organization->name}\".");
    }

    public function bulkAction(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'action' => ['required', 'in:activate,suspend,reset_ai_credits'],
            'workspace_ids' => ['required', 'array', 'min:1'],
            'workspace_ids.*' => ['integer', 'exists:organizations,id'],
        ]);

        $ids = $validated['workspace_ids'];
        $count = count($ids);

        if ($validated['action'] === 'activate') {
            Organization::query()->whereIn('id', $ids)->update([
                'status' => 'active',
                'suspended_at' => null,
            ]);

            return redirect()->back()->with('success', "Activated {$count} workspace(s).");
        }

        if ($validated['action'] === 'suspend') {
            Organization::query()->whereIn('id', $ids)->update([
                'status' => 'suspended',
                'suspended_at' => now(),
            ]);

            return redirect()->back()->with('success', "Suspended {$count} workspace(s).");
        }

        Organization::query()->whereIn('id', $ids)->update(['ai_credits_used' => 0]);

        return redirect()->back()->with('success', "Reset AI credits for {$count} workspace(s).");
    }

    public function switchInto(Request $request, Organization $organization): RedirectResponse
    {
        $user = $request->user();

        if (! $organization->users()->where('users.id', $user->id)->exists()) {
            $organization->users()->attach($user->id, ['role' => 'owner']);
        }

        $role = $organization->users()->where('users.id', $user->id)->first()?->pivot?->role ?? 'owner';
        $request->session()->put('current_org_id', $organization->id);
        TenantContext::set($organization, $role);

        return redirect('/')->with('success', "Switched into workspace \"{$organization->name}\".");
    }

    public function destroy(Organization $organization, CloudflareService $cloudflare): RedirectResponse
    {
        $domains = $organization->domains()->get();
        foreach ($domains as $domain) {
            if ($domain->isSubdomain()) {
                $cloudflare->deleteSubdomain($domain->cloudflare_record_id, $domain->domain);
            } else {
                $cloudflare->deleteCustomHostname($domain->cloudflare_hostname_id);
            }
        }

        $name = $organization->name;
        $organization->delete();

        return redirect()->back()->with('success', "Workspace \"{$name}\" deleted.");
    }

    private function assertSubdomainAvailable(string $label, ?int $ignoreOrgId, string $baseDomain): void
    {
        if (in_array($label, self::RESERVED_SUBDOMAINS, true)) {
            throw ValidationException::withMessages([
                'subdomain' => "The subdomain \"{$label}\" is reserved.",
            ]);
        }

        $orgConflict = Organization::query()
            ->where('subdomain', $label)
            ->when($ignoreOrgId !== null, fn ($q) => $q->where('id', '!=', $ignoreOrgId))
            ->exists();

        $fqdn = "{$label}.{$baseDomain}";
        $domainConflict = WorkspaceDomain::query()
            ->where('domain', $fqdn)
            ->when($ignoreOrgId !== null, fn ($q) => $q->where('org_id', '!=', $ignoreOrgId))
            ->exists();

        if ($orgConflict || $domainConflict) {
            throw ValidationException::withMessages([
                'subdomain' => "The subdomain \"{$label}\" is already taken.",
            ]);
        }
    }
}

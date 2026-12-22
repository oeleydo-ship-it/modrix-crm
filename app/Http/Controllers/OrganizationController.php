<?php

namespace App\Http\Controllers;

use App\Models\Organization;
use App\Services\AuditService;
use App\Support\TenantContext;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class OrganizationController extends Controller
{
    /**
     * Where signed-in users without a workspace land.
     */
    public function none(Request $request): Response|RedirectResponse
    {
        if ($request->user()->organizations()->exists()) {
            return redirect('/');
        }

        return Inertia::render('NoWorkspace', [
            'isSuperAdmin' => $request->user()->isSuperAdmin(),
        ]);
    }

    public function store(Request $request, AuditService $audit): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
        ]);

        $user = $request->user();

        $organization = DB::transaction(function () use ($validated, $user) {
            $baseSlug = Str::slug($validated['name']) ?: 'workspace';
            $slug = $baseSlug;
            while (Organization::where('slug', $slug)->exists()) {
                $slug = "{$baseSlug}-".Str::lower(Str::random(4));
            }

            $provisioning = \App\Models\PlatformSetting::defaultPlanProvisioning();

            $organization = Organization::create([
                'name' => $validated['name'],
                'slug' => $slug,
                'plan' => $provisioning['plan'],
                'seats_limit' => $provisioning['seats_limit'],
                'ai_credits_used' => 0,
                'ai_credits_limit' => $provisioning['ai_credits_limit'],
                'settings' => array_merge(Organization::defaultSettings(), [
                    'onboarding_completed' => false,
                    'onboarding_guide_dismissed' => false,
                ]),
            ]);

            $organization->users()->attach($user->id, ['role' => 'owner']);

            app(\App\Services\WorkspaceStarterTemplateService::class)->seedForOrganization($organization, $user);

            return $organization;
        });

        $request->session()->put('current_org_id', $organization->id);
        TenantContext::set($organization, 'owner');

        $audit->record('organization.created', 'organization', $organization->id, [
            'name' => $organization->name,
            'plan' => $organization->plan,
        ]);

        return redirect('/onboarding')->with('success', "Workspace \"{$organization->name}\" created. Select the modules and features you need.");
    }

    public function switch(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'org_id' => ['required', 'integer'],
        ]);

        $organization = $request->user()
            ->organizations()
            ->where('organizations.id', (int) $validated['org_id'])
            ->first();

        if (! $organization) {
            abort(403, 'You are not a member of the requested organization.');
        }

        $request->session()->put('current_org_id', $organization->id);
        TenantContext::set($organization, $organization->pivot?->role ?? 'member');

        return redirect('/')->with('success', "Switched to {$organization->name}.");
    }
}

<?php

namespace App\Http\Middleware;

use App\Models\Role;
use App\Support\PermissionCatalog;
use App\Support\TenantContext;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureOrganizationContext
{
    /**
     * "org:platform" also lets a super admin without a workspace through, for
     * tools shared with the super admin console. Those must handle a null
     * workspace themselves.
     */
    public function handle(Request $request, Closure $next, string $mode = ''): Response
    {
        $user = $request->user();

        if (! $user) {
            TenantContext::clear();

            return $next($request);
        }

        if ($user->isSuspended()) {
            TenantContext::clear();

            abort(403, 'Your account has been suspended. Please contact support.');
        }

        $organizations = $user->organizations()->orderBy('organizations.id')->get();

        $sessionOrgId = $request->hasSession() ? $request->session()->get('current_org_id') : null;

        $organization = $sessionOrgId
            ? $organizations->firstWhere('id', (int) $sessionOrgId)
            : null;

        if (! $organization) {
            $organization = $organizations->first(fn ($org) => ! $org->isSuspended())
                ?? $organizations->first();

            if ($organization && $request->hasSession()) {
                $request->session()->put('current_org_id', $organization->id);
            }
        }

        if ($organization && $organization->isSuspended()) {
            TenantContext::clear();

            abort(403, 'This workspace has been suspended. Please contact support.');
        }

        if ($organization) {
            $baseRole = $organization->pivot?->role ?? 'member';
            $customRoleId = $organization->pivot?->custom_role_id;
            $rawOverrides = $organization->pivot?->custom_permissions;

            $memberOverrides = null;
            if (is_string($rawOverrides) && $rawOverrides !== '') {
                $decoded = json_decode($rawOverrides, true);
                if (is_array($decoded)) {
                    $memberOverrides = $decoded;
                }
            } elseif (is_array($rawOverrides)) {
                $memberOverrides = $rawOverrides;
            }

            $customRole = null;
            if ($customRoleId) {
                $customRole = Role::withoutGlobalScopes()
                    ->where('org_id', $organization->id)
                    ->find($customRoleId);
            }

            $hasAllowOrDeny = ! empty($memberOverrides['allow']) || ! empty($memberOverrides['deny']);
            $hasCustomOverrides = $customRole !== null || $hasAllowOrDeny;

            $effectivePermissions = PermissionCatalog::resolveEffectivePermissions(
                $baseRole,
                $customRole?->permissions,
                $memberOverrides
            );

            TenantContext::set(
                $organization,
                $baseRole,
                $customRole,
                $effectivePermissions,
                $hasCustomOverrides
            );
        } else {
            TenantContext::clear();

            if ($mode === 'platform' && $user->isSuperAdmin()) {
                return $next($request);
            }

            // Never continue without a workspace: tenant models are only
            // filtered while one is set, so every tenant's data would show.
            if (! $request->isMethod('GET') || ($request->expectsJson() && ! $request->header('X-Inertia'))) {
                abort(403, 'You are not a member of any workspace.');
            }

            return redirect()->route('workspace.none');
        }

        return $next($request);
    }
}

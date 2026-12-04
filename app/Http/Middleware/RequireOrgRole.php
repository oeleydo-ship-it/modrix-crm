<?php

namespace App\Http\Middleware;

use App\Support\PermissionCatalog;
use App\Support\TenantContext;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class RequireOrgRole
{
    private const HIERARCHY = [
        'viewer' => 1,
        'member' => 2,
        'admin' => 3,
        'owner' => 4,
    ];

    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $currentRole = TenantContext::role();

        if ($currentRole === null || ! isset(self::HIERARCHY[$currentRole])) {
            abort(403, 'You do not have an active role in this organization.');
        }

        if ($roles === []) {
            return $next($request);
        }

        // Explicit permission key check (e.g. org.role:roles.manage)
        $isExplicitPermission = ! isset(self::HIERARCHY[$roles[0]]) && str_contains($roles[0], '.');
        if ($isExplicitPermission) {
            foreach ($roles as $permission) {
                if (TenantContext::hasPermission($permission)) {
                    return $next($request);
                }
            }

            abort(403, 'Insufficient organization permissions.');
        }

        // Custom role or per-member permission overrides active
        if (TenantContext::hasCustomOverrides()) {
            if ($currentRole === 'owner') {
                return $next($request);
            }

            if ($roles === ['owner']) {
                abort(403, 'Only organization owners can perform this action.');
            }

            $permission = PermissionCatalog::permissionForRequest($request);
            if ($permission !== null) {
                if (TenantContext::hasPermission($permission)) {
                    return $next($request);
                }

                abort(403, 'Insufficient organization permissions.');
            }
        }

        if (count($roles) === 1) {
            $requiredRole = $roles[0];
            $requiredLevel = self::HIERARCHY[$requiredRole] ?? PHP_INT_MAX;

            if (self::HIERARCHY[$currentRole] < $requiredLevel) {
                abort(403, 'Insufficient organization permissions.');
            }

            return $next($request);
        }

        if (! in_array($currentRole, $roles, true)) {
            abort(403, 'Insufficient organization permissions.');
        }

        return $next($request);
    }
}

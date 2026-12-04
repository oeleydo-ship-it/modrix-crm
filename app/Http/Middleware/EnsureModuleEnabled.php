<?php

namespace App\Http\Middleware;

use App\Models\PlatformSetting;
use App\Support\TenantContext;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureModuleEnabled
{
    public function handle(Request $request, Closure $next, string $module): Response
    {
        if (in_array($module, PlatformSetting::hiddenModules(), true)) {
            $message = 'This module is currently disabled by the platform administrator.';
            if ($request->expectsJson() || $request->is('api/*')) {
                return response()->json(['message' => $message], 403);
            }
            abort(403, $message);
        }

        $org = TenantContext::organization();
        if ($org) {
            $modules = $org->resolvedModuleSetup()['modules'] ?? [];
            if (array_key_exists($module, $modules) && ! $modules[$module]) {
                $message = 'This module is disabled for this workspace.';
                if ($request->expectsJson() || $request->is('api/*')) {
                    return response()->json(['message' => $message], 403);
                }

                return redirect('/')->with('error', $message);
            }
        }

        return $next($request);
    }
}

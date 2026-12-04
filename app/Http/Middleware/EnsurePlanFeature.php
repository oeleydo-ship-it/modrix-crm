<?php

namespace App\Http\Middleware;

use App\Support\TenantContext;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsurePlanFeature
{
    public function handle(Request $request, Closure $next, string $feature): Response
    {
        $org = TenantContext::organization();

        if ($org && ! $org->hasPlanFeature($feature)) {
            $planName = ucfirst((string) ($org->plan ?? 'free'));
            $message = "This feature is not available on your {$planName} plan. Upgrade your workspace plan in Settings to unlock it.";

            if ($request->expectsJson() || $request->is('api/*')) {
                return response()->json(['message' => $message], 403);
            }

            return redirect()->back()->with('error', $message);
        }

        return $next($request);
    }
}

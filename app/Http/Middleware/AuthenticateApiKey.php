<?php

namespace App\Http\Middleware;

use App\Models\ApiKey;
use App\Support\TenantContext;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class AuthenticateApiKey
{
    public function handle(Request $request, Closure $next, ?string $scope = null): Response
    {
        $token = $request->bearerToken();

        if (! $token) {
            return response()->json(['message' => 'Missing Bearer API key.'], 401);
        }

        $keyHash = hash('sha256', $token);

        $apiKey = ApiKey::withoutGlobalScopes()
            ->with('organization')
            ->where('key_hash', $keyHash)
            ->first();

        if (! $apiKey || ! $apiKey->organization) {
            return response()->json(['message' => 'Invalid API key.'], 401);
        }

        if ($scope !== null && $scope !== '') {
            $scopes = $apiKey->scopes ?? [];

            if (! in_array('*', $scopes, true) && ! in_array($scope, $scopes, true)) {
                return response()->json(['message' => "API key missing required scope: {$scope}."], 403);
            }
        }

        TenantContext::set($apiKey->organization);

        $apiKey->forceFill(['last_used_at' => now()])->saveQuietly();
        $request->attributes->set('api_key', $apiKey);

        return $next($request);
    }
}

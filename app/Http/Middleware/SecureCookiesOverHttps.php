<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Marks the session cookie "Secure" on HTTPS requests unless
 * SESSION_SECURE_COOKIE sets it explicitly.
 */
class SecureCookiesOverHttps
{
    public function handle(Request $request, Closure $next): Response
    {
        if (config('session.secure') === null && $request->isSecure()) {
            config(['session.secure' => true]);
        }

        return $next($request);
    }
}

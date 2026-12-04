<?php

namespace App\Http\Middleware;

use App\Services\InstallerService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureInstalled
{
    public function __construct(private readonly InstallerService $installer) {}

    public function handle(Request $request, Closure $next): Response
    {
        if (! config('installer.enabled', true)) {
            return $next($request);
        }

        if (app()->runningUnitTests() && ! config('installer.force_in_tests', false)) {
            return $next($request);
        }

        if ($this->shouldBypass($request)) {
            return $next($request);
        }

        if ($this->installer->isInstalled()) {
            return $next($request);
        }

        // Ploi / Forge / CloudPanel / Docker auto-deploy flow:
        // If a working database is already detected in .env, auto-migrate and
        // send the first visitor directly to Super Admin account setup.
        $auto = $this->installer->tryAutoMigrateForPreconfiguredDb();
        if ($auto['migrated']) {
            return redirect()->route('installer.superadmin');
        }

        return redirect()->route('installer.index');
    }

    private function shouldBypass(Request $request): bool
    {
        return $request->is(
            'install',
            'install/*',
            'up',
            'favicon.ico',
            'robots.txt',
            'build/*',
            'storage/*',
            'branding/*'
        );
    }
}

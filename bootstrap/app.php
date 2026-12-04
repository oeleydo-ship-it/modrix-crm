<?php

use App\Http\Middleware\AuthenticateApiKey;
use App\Http\Middleware\EnsureOrganizationContext;
use App\Http\Middleware\EnsureSuperAdmin;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\RequireOrgRole;
use App\Http\Middleware\ResolveTenantHost;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Routing\Middleware\SubstituteBindings;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->web(append: [
            ResolveTenantHost::class,
            HandleInertiaRequests::class,
        ]);

        $middleware->prependToPriorityList(
            SubstituteBindings::class,
            EnsureOrganizationContext::class,
        );
        $middleware->prependToPriorityList(
            EnsureOrganizationContext::class,
            ResolveTenantHost::class,
        );
        $middleware->prependToPriorityList(
            SubstituteBindings::class,
            AuthenticateApiKey::class,
        );

        $middleware->validateCsrfTokens(except: [
            'webhooks/workspace-payments/*',
            'ads/track/*',
            'ads/webhooks/*',
        ]);

        $middleware->alias([
            'org' => EnsureOrganizationContext::class,
            'org.role' => RequireOrgRole::class,
            'api.key' => AuthenticateApiKey::class,
            'superadmin' => EnsureSuperAdmin::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        //
    })->create();

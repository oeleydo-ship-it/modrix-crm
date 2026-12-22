<?php

use App\Http\Middleware\AuthenticateApiKey;
use App\Http\Middleware\EnsureInstalled;
use App\Http\Middleware\EnsureModuleEnabled;
use App\Http\Middleware\EnsureOrganizationContext;
use App\Http\Middleware\EnsurePlanFeature;
use App\Http\Middleware\EnsureSuperAdmin;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\RequireOrgRole;
use App\Http\Middleware\ResolveTenantHost;
use App\Http\Middleware\SecureAuthPages;
use App\Http\Middleware\SecureCookiesOverHttps;
use App\Http\Middleware\ServePlatformLandingPage;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Routing\Middleware\SubstituteBindings;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        channels: __DIR__.'/../routes/channels.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->web(
            prepend: [
                EnsureInstalled::class,
                SecureCookiesOverHttps::class,
            ],
            append: [
                ResolveTenantHost::class,
                HandleInertiaRequests::class,
                ServePlatformLandingPage::class,
            ],
        );

        $middleware->prependToPriorityList(
            \Illuminate\Contracts\Auth\Middleware\AuthenticatesRequests::class,
            ServePlatformLandingPage::class,
        );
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
            'webhooks/whatsapp/*',
            'ads/track/*',
            'ads/webhooks/*',
            'livechat/widget/*',
        ]);

        // Ends a user's other sessions as soon as their password changes.
        $middleware->authenticateSessions();

        $middleware->alias([
            'auth.page' => SecureAuthPages::class,
            'org' => EnsureOrganizationContext::class,
            'org.role' => RequireOrgRole::class,
            'api.key' => AuthenticateApiKey::class,
            'superadmin' => EnsureSuperAdmin::class,
            'plan.feature' => EnsurePlanFeature::class,
            'module' => EnsureModuleEnabled::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        //
    })->create();

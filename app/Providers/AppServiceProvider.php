<?php

namespace App\Providers;

use App\Models\PlatformSetting;
use App\Services\InstallerService;
use App\Support\TenantContext;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Console\ServeCommand;
use Illuminate\Http\Middleware\TrustProxies;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->singleton(TenantContext::class);
        $this->app->singleton(InstallerService::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $lockFile = (string) config('installer.lock_file', storage_path('app/installed.lock'));

        if (config('installer.enabled', true) && ! file_exists($lockFile)) {
            $installer = $this->app->make(InstallerService::class);
            $installer->bootstrapEnvironmentIfNeeded();
            $installer->ensureSafeDriversBeforeInstall();
        }

        // "php artisan serve" hides these from the app, which leaves Windows
        // without a writable temp folder and breaks file uploads.
        array_push(ServeCommand::$passthroughVariables, 'TEMP', 'TMP');

        PlatformSetting::applyRuntimeConfig();

        if ($proxies = config('app.trusted_proxies')) {
            TrustProxies::at($proxies);
        }

        // Build reset links from APP_URL, never from the request's Host header:
        // a forged host would send the token to someone else's server.
        ResetPassword::createUrlUsing(fn ($user, string $token): string => rtrim((string) config('app.url'), '/')
            .route('password.reset', ['token' => $token, 'email' => $user->getEmailForPasswordReset()], false));
    }
}

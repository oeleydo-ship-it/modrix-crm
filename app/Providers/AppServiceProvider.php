<?php

namespace App\Providers;

use App\Models\PlatformSetting;
use App\Services\InstallerService;
use App\Support\TenantContext;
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

        PlatformSetting::applyRuntimeConfig();
    }
}

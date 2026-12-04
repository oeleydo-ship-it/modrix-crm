<?php

use App\Http\Controllers\SuperAdmin\SettingsController as SuperAdminSettingsController;
use App\Http\Controllers\WorkspaceDomainController;
use Illuminate\Support\Facades\Route;

Route::get('/branding/{filename}', [SuperAdminSettingsController::class, 'serveBranding'])
    ->where('filename', '[A-Za-z0-9._-]+')
    ->name('branding.serve');

Route::middleware(['auth', 'org', 'org.role:admin'])->group(function () {
    Route::get('/settings/domains/check-subdomain', [WorkspaceDomainController::class, 'checkSubdomain'])
        ->name('settings.domains.check-subdomain');
    Route::post('/settings/domains/subdomain', [WorkspaceDomainController::class, 'storeSubdomain'])
        ->name('settings.domains.subdomain.store');
    Route::delete('/settings/domains/subdomain', [WorkspaceDomainController::class, 'destroySubdomain'])
        ->name('settings.domains.subdomain.destroy');

    Route::post('/settings/domains/custom', [WorkspaceDomainController::class, 'storeCustomDomain'])
        ->name('settings.domains.custom.store');
    Route::post('/settings/domains/{workspaceDomain}/verify', [WorkspaceDomainController::class, 'verifyCustomDomain'])
        ->whereNumber('workspaceDomain')
        ->name('settings.domains.custom.verify');
    Route::post('/settings/domains/{workspaceDomain}/primary', [WorkspaceDomainController::class, 'setPrimaryDomain'])
        ->whereNumber('workspaceDomain')
        ->name('settings.domains.custom.primary');
    Route::delete('/settings/domains/{workspaceDomain}', [WorkspaceDomainController::class, 'destroyCustomDomain'])
        ->whereNumber('workspaceDomain')
        ->name('settings.domains.custom.destroy');

    Route::post('/settings/organization/logo', [WorkspaceDomainController::class, 'uploadOrgLogo'])
        ->name('settings.organization.logo.store');
    Route::delete('/settings/organization/logo', [WorkspaceDomainController::class, 'destroyOrgLogo'])
        ->name('settings.organization.logo.destroy');
});

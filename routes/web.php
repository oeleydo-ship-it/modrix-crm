<?php

use App\Http\Controllers\ActivityController;
use App\Http\Controllers\Auth\AuthController;
use App\Http\Controllers\Auth\SocialAuthController;
use App\Http\Controllers\CompanyController;
use App\Http\Controllers\ContactController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\DealController;
use App\Http\Controllers\LeadController;
use App\Http\Controllers\OrganizationController;
use App\Http\Controllers\SettingsController;
use Illuminate\Support\Facades\Route;

Route::middleware('guest')->group(function () {
    Route::get('/login', [AuthController::class, 'showLogin'])->name('login');
    Route::post('/login', [AuthController::class, 'login'])->name('login.attempt');
    Route::post('/login/demo', [AuthController::class, 'demoLogin'])->name('login.demo');
    Route::get('/register', [AuthController::class, 'showRegister'])->name('register');
    Route::post('/register', [AuthController::class, 'register'])->name('register.store');
    Route::get('/auth/oauth/{provider}/redirect', [SocialAuthController::class, 'redirect'])
        ->whereIn('provider', ['google', 'outlook'])
        ->name('auth.oauth.redirect');
    Route::get('/auth/oauth/{provider}/callback', [SocialAuthController::class, 'callback'])
        ->whereIn('provider', ['google', 'outlook'])
        ->name('auth.oauth.callback');
});

Route::middleware('auth')->group(function () {
    Route::post('/logout', [AuthController::class, 'logout'])->name('logout');

    Route::post('/organizations', [OrganizationController::class, 'store'])->name('organizations.store');
    Route::post('/organizations/switch', [OrganizationController::class, 'switch'])->name('organizations.switch');

    Route::middleware('org')->group(function () {
        Route::get('/', [DashboardController::class, 'index'])->name('dashboard');
        Route::get('/search', [DashboardController::class, 'search'])->name('search');

        Route::get('/companies', [CompanyController::class, 'index'])->name('companies.index');
        Route::get('/companies/{company}', [CompanyController::class, 'show'])->whereNumber('company')->name('companies.show');

        Route::get('/leads', [LeadController::class, 'index'])->name('leads.index');
        Route::get('/leads/export.csv', [LeadController::class, 'exportCsv'])->name('leads.export');

        Route::get('/contacts', [ContactController::class, 'index'])->name('contacts.index');
        Route::get('/contacts/{contact}', [ContactController::class, 'show'])->whereNumber('contact')->name('contacts.show');

        Route::get('/deals', [DealController::class, 'index'])->name('deals.index');

        Route::get('/settings', [SettingsController::class, 'index'])->name('settings.index');

        Route::middleware('org.role:member')->group(function () {
            Route::post('/companies', [CompanyController::class, 'store'])->name('companies.store');
            Route::put('/companies/{company}', [CompanyController::class, 'update'])->name('companies.update');
            Route::delete('/companies/{company}', [CompanyController::class, 'destroy'])->name('companies.destroy');

            Route::post('/leads', [LeadController::class, 'store'])->name('leads.store');
            Route::patch('/leads/{contact}/stage', [LeadController::class, 'updateStage'])->whereNumber('contact')->name('leads.stage');
            Route::post('/leads/bulk-action', [LeadController::class, 'bulkAction'])->name('leads.bulk');
            Route::post('/leads/{contact}/quick-activity', [LeadController::class, 'quickActivity'])->whereNumber('contact')->name('leads.quick-activity');
            Route::post('/leads/{contact}/convert', [LeadController::class, 'convert'])->whereNumber('contact')->name('leads.convert');

            Route::post('/contacts', [ContactController::class, 'store'])->name('contacts.store');
            Route::post('/contacts/bulk-action', [ContactController::class, 'bulkAction'])->name('contacts.bulk');
            Route::put('/contacts/{contact}', [ContactController::class, 'update'])->name('contacts.update');
            Route::post('/contacts/{contact}/portal-access', [ContactController::class, 'updatePortalAccess'])->name('contacts.portal-access');
            Route::delete('/contacts/{contact}', [ContactController::class, 'destroy'])->name('contacts.destroy');

            Route::post('/deals', [DealController::class, 'store'])->name('deals.store');
            Route::put('/deals/{deal}', [DealController::class, 'update'])->name('deals.update');
            Route::delete('/deals/{deal}', [DealController::class, 'destroy'])->name('deals.destroy');
            Route::patch('/deals/reorder', [DealController::class, 'reorder'])->name('deals.reorder');
            Route::patch('/deals/{deal}/stage', [DealController::class, 'updateStage'])->name('deals.stage');
            Route::post('/deals/{deal}/convert-project', [DealController::class, 'convertToProject'])->name('deals.convert-project');

            Route::post('/activities', [ActivityController::class, 'store'])->name('activities.store');
            Route::delete('/activities/{activity}', [ActivityController::class, 'destroy'])->name('activities.destroy');
        });

        Route::middleware('org.role:admin')->group(function () {
            Route::patch('/settings/organization', [SettingsController::class, 'updateOrganization'])->name('settings.organization.update');
            Route::post('/settings/members', [SettingsController::class, 'inviteMember'])->name('settings.members.store');
            Route::patch('/settings/members/{user}', [SettingsController::class, 'updateMemberRole'])->name('settings.members.update');
            Route::delete('/settings/members/{user}', [SettingsController::class, 'removeMember'])->name('settings.members.destroy');

            Route::post('/settings/api-keys', [SettingsController::class, 'storeApiKey'])->name('settings.api-keys.store');
            Route::delete('/settings/api-keys/{apiKey}', [SettingsController::class, 'destroyApiKey'])->name('settings.api-keys.destroy');

            Route::post('/settings/webhooks', [SettingsController::class, 'storeWebhook'])->name('settings.webhooks.store');
            Route::patch('/settings/webhooks/{webhook}', [SettingsController::class, 'updateWebhook'])->name('settings.webhooks.update');
            Route::delete('/settings/webhooks/{webhook}', [SettingsController::class, 'destroyWebhook'])->name('settings.webhooks.destroy');
            Route::post('/settings/webhooks/{webhook}/test', [SettingsController::class, 'testWebhook'])->name('settings.webhooks.test');
        });
    });
});

if (file_exists(__DIR__.'/projects.php')) {
    require __DIR__.'/projects.php';
}
if (file_exists(__DIR__.'/ai.php')) {
    require __DIR__.'/ai.php';
}
if (file_exists(__DIR__.'/superadmin.php')) {
    require __DIR__.'/superadmin.php';
}

// Feature modules: each file in routes/features/*.php is auto-loaded.
foreach (glob(__DIR__.'/features/*.php') ?: [] as $featureRoutes) {
    require $featureRoutes;
}

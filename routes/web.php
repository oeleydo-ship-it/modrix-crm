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
use App\Http\Controllers\PropertyController;
use App\Http\Controllers\SettingsController;
use App\Http\Middleware\EnsureEmailVerifiedIfEnabled;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth.page', 'guest'])->group(function () {
    Route::get('/login', [AuthController::class, 'showLogin'])->name('login');
    Route::post('/login', [AuthController::class, 'login'])->name('login.attempt');
    Route::get('/two-factor-challenge', [AuthController::class, 'showTwoFactorChallenge'])->name('two-factor.login');
    Route::post('/two-factor-challenge', [AuthController::class, 'verifyTwoFactorChallenge'])
        ->name('two-factor.verify');
    Route::post('/login/demo', [AuthController::class, 'demoLogin'])->name('login.demo');
    Route::get('/register', [AuthController::class, 'showRegister'])->name('register');
    Route::post('/register', [AuthController::class, 'register'])->name('register.store');
    Route::get('/forgot-password', [AuthController::class, 'showForgotPassword'])->name('password.request');
    Route::post('/forgot-password', [AuthController::class, 'sendResetLink'])->name('password.email');
    Route::get('/reset-password/{token}', [AuthController::class, 'showResetPassword'])->name('password.reset');
    Route::post('/reset-password', [AuthController::class, 'resetPassword'])->name('password.update');
    Route::get('/auth/oauth/{provider}/redirect', [SocialAuthController::class, 'redirect'])
        ->whereIn('provider', ['google', 'outlook'])
        ->name('auth.oauth.redirect');
    Route::get('/auth/oauth/{provider}/callback', [SocialAuthController::class, 'callback'])
        ->whereIn('provider', ['google', 'outlook'])
        ->name('auth.oauth.callback');
});

Route::middleware('auth')->group(function () {
    Route::post('/logout', [AuthController::class, 'logout'])->name('logout');

    Route::get('/verify-email', [AuthController::class, 'showVerifyEmail'])->middleware('auth.page')->name('verification.notice');
    Route::get('/verify-email/{id}/{hash}', [AuthController::class, 'verifyEmail'])
        ->middleware(['auth.page', 'signed', 'throttle:6,1'])
        ->name('verification.verify');
    Route::post('/email/verification-notification', [AuthController::class, 'resendVerificationEmail'])
        ->middleware('throttle:6,1')
        ->name('verification.send');

    Route::get('/no-workspace', [OrganizationController::class, 'none'])
        ->middleware(EnsureEmailVerifiedIfEnabled::class)
        ->name('workspace.none');
    Route::post('/organizations', [OrganizationController::class, 'store'])->name('organizations.store');
    Route::post('/organizations/switch', [OrganizationController::class, 'switch'])->name('organizations.switch');

    Route::middleware(['org', EnsureEmailVerifiedIfEnabled::class])->group(function () {
        Route::get('/', [DashboardController::class, 'index'])->name('dashboard');
        Route::get('/search', [DashboardController::class, 'search'])->name('search');

        Route::get('/companies', [CompanyController::class, 'index'])->name('companies.index');
        Route::get('/companies/{company}', [CompanyController::class, 'show'])->whereNumber('company')->name('companies.show');

        Route::get('/leads', [LeadController::class, 'index'])->name('leads.index');
        Route::get('/leads/export.csv', [LeadController::class, 'exportCsv'])->name('leads.export');
        Route::get('/leads/{contact}', [LeadController::class, 'show'])->whereNumber('contact')->name('leads.show');

        Route::get('/contacts', [ContactController::class, 'index'])->name('contacts.index');
        Route::get('/contacts/{contact}', [ContactController::class, 'show'])->whereNumber('contact')->name('contacts.show');

        Route::get('/deals', [DealController::class, 'index'])->name('deals.index');
        Route::get('/deals/{deal}/workspace', [DealController::class, 'workspace'])->whereNumber('deal')->name('deals.workspace');

        Route::get('/properties', [PropertyController::class, 'index'])->name('properties.index');
        Route::get('/properties/{property}', [PropertyController::class, 'show'])->whereNumber('property')->name('properties.show');

        Route::get('/settings', [SettingsController::class, 'index'])->name('settings.index');

        Route::middleware('org.role:member')->group(function () {
            Route::post('/companies', [CompanyController::class, 'store'])->name('companies.store');
            Route::post('/companies/labels', [CompanyController::class, 'updateLabels'])->name('companies.labels');
            Route::put('/companies/{company}', [CompanyController::class, 'update'])->name('companies.update');
            Route::get('/companies/{company}/available-contacts', [CompanyController::class, 'availableContacts'])->whereNumber('company')->name('companies.available-contacts');
            Route::post('/companies/{company}/contacts', [CompanyController::class, 'addContacts'])->whereNumber('company')->name('companies.contacts.store');
            Route::delete('/companies/{company}', [CompanyController::class, 'destroy'])->name('companies.destroy');

            Route::post('/leads', [LeadController::class, 'store'])->name('leads.store');
            Route::patch('/leads/{contact}/stage', [LeadController::class, 'updateStage'])->whereNumber('contact')->name('leads.stage');
            Route::post('/leads/bulk-action', [LeadController::class, 'bulkAction'])->name('leads.bulk');
            Route::post('/leads/{contact}/quick-activity', [LeadController::class, 'quickActivity'])->whereNumber('contact')->name('leads.quick-activity');
            Route::post('/leads/{contact}/tasks', [LeadController::class, 'storeTask'])->whereNumber('contact')->name('leads.tasks.store');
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
            Route::patch('/deals/{deal}/stage', [DealController::class, 'updateStage'])->whereNumber('deal')->name('deals.stage');
            Route::post('/deals/{deal}/activities', [DealController::class, 'storeActivity'])->whereNumber('deal')->name('deals.activities.store');
            Route::post('/deals/{deal}/comments', [DealController::class, 'storeComment'])->whereNumber('deal')->name('deals.comments.store');
            Route::post('/deals/{deal}/convert-project', [DealController::class, 'convertToProject'])->name('deals.convert-project');

            Route::post('/properties', [PropertyController::class, 'store'])->name('properties.store');
            Route::put('/properties/{property}', [PropertyController::class, 'update'])->whereNumber('property')->name('properties.update');
            Route::patch('/properties/{property}/status', [PropertyController::class, 'updateStatus'])->whereNumber('property')->name('properties.status');
            Route::post('/properties/{property}/duplicate', [PropertyController::class, 'duplicate'])->whereNumber('property')->name('properties.duplicate');
            Route::post('/properties/{property}/archive', [PropertyController::class, 'archive'])->whereNumber('property')->name('properties.archive');
            Route::post('/properties/{property}/photos', [PropertyController::class, 'uploadPhotos'])->whereNumber('property')->name('properties.photos.upload');
            Route::post('/properties/{property}/photos/primary', [PropertyController::class, 'setPrimaryPhoto'])->whereNumber('property')->name('properties.photos.primary');
            Route::delete('/properties/{property}/photos', [PropertyController::class, 'deletePhoto'])->whereNumber('property')->name('properties.photos.destroy');
            Route::post('/properties/{property}/owners', [PropertyController::class, 'storeOwner'])->whereNumber('property')->name('properties.owners.store');
            Route::delete('/properties/{property}/owners/{owner}', [PropertyController::class, 'destroyOwner'])->whereNumber('property')->whereNumber('owner')->name('properties.owners.destroy');
            Route::post('/properties/{property}/agreements', [PropertyController::class, 'storeAgreement'])->whereNumber('property')->name('properties.agreements.store');
            Route::put('/properties/{property}/agreements/{agreement}', [PropertyController::class, 'updateAgreement'])->whereNumber('property')->whereNumber('agreement')->name('properties.agreements.update');
            Route::post('/properties/{property}/agreements/{agreement}/activate', [PropertyController::class, 'activateAgreement'])->whereNumber('property')->whereNumber('agreement')->name('properties.agreements.activate');
            Route::post('/properties/{property}/agreements/{agreement}/renew', [PropertyController::class, 'renewAgreement'])->whereNumber('property')->whereNumber('agreement')->name('properties.agreements.renew');
            Route::post('/properties/{property}/agreements/{agreement}/terminate', [PropertyController::class, 'terminateAgreement'])->whereNumber('property')->whereNumber('agreement')->name('properties.agreements.terminate');
            Route::post('/properties/{property}/payments', [PropertyController::class, 'storePayment'])->whereNumber('property')->name('properties.payments.store');
            Route::patch('/properties/{property}/payments/{payment}', [PropertyController::class, 'updatePayment'])->whereNumber('property')->whereNumber('payment')->name('properties.payments.update');
            Route::put('/properties/{property}/payments/{payment}', [PropertyController::class, 'updatePayment'])->whereNumber('property')->whereNumber('payment');
            Route::post('/properties/{property}/maintenances', [PropertyController::class, 'storeMaintenance'])->whereNumber('property')->name('properties.maintenances.store');
            Route::put('/properties/{property}/maintenances/{maintenance}', [PropertyController::class, 'updateMaintenance'])->whereNumber('property')->whereNumber('maintenance')->name('properties.maintenances.update');
            Route::patch('/properties/{property}/maintenances/{maintenance}', [PropertyController::class, 'updateMaintenance'])->whereNumber('property')->whereNumber('maintenance');
            Route::delete('/properties/{property}/maintenances/{maintenance}', [PropertyController::class, 'destroyMaintenance'])->whereNumber('property')->whereNumber('maintenance')->name('properties.maintenances.destroy');
            Route::post('/properties/{property}/offers', [PropertyController::class, 'storeOffer'])->whereNumber('property')->name('properties.offers.store');
            Route::patch('/properties/{property}/offers/{offer}', [PropertyController::class, 'updateOffer'])->whereNumber('property')->whereNumber('offer')->name('properties.offers.update');
            Route::put('/properties/{property}/offers/{offer}', [PropertyController::class, 'updateOffer'])->whereNumber('property')->whereNumber('offer');
            Route::post('/properties/{property}/mark-sold', [PropertyController::class, 'markSold'])->whereNumber('property')->name('properties.mark-sold');
            Route::post('/properties/{property}/documents', [PropertyController::class, 'storeDocument'])->whereNumber('property')->name('properties.documents.store');
            Route::delete('/properties/{property}/documents/{document}', [PropertyController::class, 'destroyDocument'])->whereNumber('property')->whereNumber('document')->name('properties.documents.destroy');
            Route::post('/properties/{property}/activities', [PropertyController::class, 'storeActivity'])->whereNumber('property')->name('properties.activities.store');
            Route::patch('/properties/{property}/activities/{activity}', [PropertyController::class, 'updateActivity'])->whereNumber('property')->whereNumber('activity')->name('properties.activities.update');
            Route::delete('/properties/{property}/activities/{activity}', [PropertyController::class, 'destroyActivity'])->whereNumber('property')->whereNumber('activity')->name('properties.activities.destroy');
            Route::post('/properties/{property}/create-deal', [PropertyController::class, 'createDeal'])->whereNumber('property')->name('properties.create-deal');
            Route::delete('/properties/{property}', [PropertyController::class, 'destroy'])->whereNumber('property')->name('properties.destroy');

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

if (file_exists(__DIR__.'/installer.php')) {
    require __DIR__.'/installer.php';
}
if (file_exists(__DIR__.'/projects.php')) {
    require __DIR__.'/projects.php';
}
if (file_exists(__DIR__.'/ai.php')) {
    require __DIR__.'/ai.php';
}
if (file_exists(__DIR__.'/superadmin.php')) {
    require __DIR__.'/superadmin.php';
}
Route::post('/stop-impersonating', [\App\Http\Controllers\SuperAdmin\UserController::class, 'stopImpersonating'])
    ->middleware('auth')
    ->name('superadmin.stop-impersonating');

// Feature modules: each file in routes/features/*.php is auto-loaded.
foreach (glob(__DIR__.'/features/*.php') ?: [] as $featureRoutes) {
    require $featureRoutes;
}

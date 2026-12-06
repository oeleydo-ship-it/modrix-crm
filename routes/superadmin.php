<?php

use App\Http\Controllers\SuperAdmin\AuditController as SuperAdminAuditController;
use App\Http\Controllers\SuperAdmin\DashboardController as SuperAdminDashboardController;
use App\Http\Controllers\SuperAdmin\LandingPageController as SuperAdminLandingPageController;
use App\Http\Controllers\SuperAdmin\SettingsController as SuperAdminSettingsController;
use App\Http\Controllers\SuperAdmin\SystemController as SuperAdminSystemController;
use App\Http\Controllers\SuperAdmin\UserController as SuperAdminUserController;
use App\Http\Controllers\SuperAdmin\WorkspaceController as SuperAdminWorkspaceController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth', 'superadmin'])
    ->prefix('superadmin')
    ->name('superadmin.')
    ->group(function () {
        Route::get('/', [SuperAdminDashboardController::class, 'index'])->name('dashboard');

        // Workspaces
        Route::get('/workspaces', [SuperAdminWorkspaceController::class, 'index'])->name('workspaces.index');
        Route::post('/workspaces', [SuperAdminWorkspaceController::class, 'store'])->name('workspaces.store');
        Route::post('/workspaces/bulk-action', [SuperAdminWorkspaceController::class, 'bulkAction'])->name('workspaces.bulk-action');
        Route::patch('/workspaces/{organization}', [SuperAdminWorkspaceController::class, 'update'])->name('workspaces.update');
        Route::post('/workspaces/{organization}/toggle-status', [SuperAdminWorkspaceController::class, 'toggleStatus'])->name('workspaces.toggle-status');
        Route::post('/workspaces/{organization}/reset-ai-credits', [SuperAdminWorkspaceController::class, 'resetAiCredits'])->name('workspaces.reset-ai-credits');
        Route::post('/workspaces/{organization}/seed-templates', [SuperAdminWorkspaceController::class, 'seedStarterTemplates'])->name('workspaces.seed-templates');
        Route::post('/workspaces/{organization}/switch', [SuperAdminWorkspaceController::class, 'switchInto'])->name('workspaces.switch');
        Route::delete('/workspaces/{organization}', [SuperAdminWorkspaceController::class, 'destroy'])->name('workspaces.destroy');

        // Users
        Route::get('/users', [SuperAdminUserController::class, 'index'])->name('users.index');
        Route::post('/users', [SuperAdminUserController::class, 'store'])->name('users.store');
        Route::patch('/users/{user}', [SuperAdminUserController::class, 'update'])->name('users.update');
        Route::post('/users/{user}/toggle-superadmin', [SuperAdminUserController::class, 'toggleSuperAdmin'])->name('users.toggle-superadmin');
        Route::post('/users/{user}/toggle-status', [SuperAdminUserController::class, 'toggleStatus'])->name('users.toggle-status');
        Route::post('/users/{user}/workspaces', [SuperAdminUserController::class, 'syncWorkspaces'])->name('users.sync-workspaces');
        Route::post('/users/{user}/impersonate', [SuperAdminUserController::class, 'impersonate'])->name('users.impersonate');
        Route::post('/users/{user}/verify-email', [SuperAdminUserController::class, 'verifyEmail'])->name('users.verify-email');
        Route::post('/users/{user}/send-reset-link', [SuperAdminUserController::class, 'sendPasswordReset'])->name('users.send-reset-link');
        Route::delete('/users/{user}', [SuperAdminUserController::class, 'destroy'])->name('users.destroy');

        // Platform Website Landing Page & Page Builder Controls
        Route::get('/landing-page', [SuperAdminLandingPageController::class, 'index'])->name('landing-page.index');
        Route::put('/landing-page', [SuperAdminLandingPageController::class, 'update'])->name('landing-page.update');

        // Platform Audit & System Health
        Route::get('/audit', [SuperAdminAuditController::class, 'index'])->name('audit.index');
        Route::post('/audit/retry-failed', [SuperAdminAuditController::class, 'retryFailedJobs'])->name('audit.retry-failed');
        Route::post('/audit/clear-failed', [SuperAdminAuditController::class, 'clearFailedJobs'])->name('audit.clear-failed');

        // Platform Settings
        // System & updates (version tracking)
        Route::get('/system', [SuperAdminSystemController::class, 'index'])->name('system.index');
        Route::post('/system/update', [SuperAdminSystemController::class, 'update'])->name('system.update');
        Route::post('/system/check', [SuperAdminSystemController::class, 'check'])->middleware('throttle:10,1')->name('system.check');

        Route::get('/settings', [SuperAdminSettingsController::class, 'index'])->name('settings.index');
        Route::patch('/settings/general', [SuperAdminSettingsController::class, 'updateGeneral'])->name('settings.general');
        Route::post('/settings/branding/logo', [SuperAdminSettingsController::class, 'uploadLogo'])->name('settings.branding.upload');
        Route::delete('/settings/branding/logo', [SuperAdminSettingsController::class, 'deleteLogo'])->name('settings.branding.delete');
        Route::patch('/settings/smtp', [SuperAdminSettingsController::class, 'updateSmtp'])->name('settings.smtp');
        Route::post('/settings/smtp/test', [SuperAdminSettingsController::class, 'sendTestEmail'])->name('settings.smtp.test');
        Route::patch('/settings/payment', [SuperAdminSettingsController::class, 'updatePayment'])->name('settings.payment');
        Route::patch('/settings/plans', [SuperAdminSettingsController::class, 'updatePlans'])->name('settings.plans');
        Route::patch('/settings/modules', [SuperAdminSettingsController::class, 'updateModules'])->name('settings.modules');
        Route::patch('/settings/cloudflare', [SuperAdminSettingsController::class, 'updateCloudflare'])->name('settings.cloudflare');
        Route::post('/settings/cloudflare/test', [SuperAdminSettingsController::class, 'testCloudflare'])->name('settings.cloudflare.test');
        Route::patch('/settings/ai', [SuperAdminSettingsController::class, 'updateAi'])->name('settings.ai');
        Route::post('/settings/ai/test', [SuperAdminSettingsController::class, 'testAiConnection'])->name('settings.ai.test');
        Route::patch('/settings/ads', [SuperAdminSettingsController::class, 'updateAds'])->name('settings.ads');
        Route::post('/settings/ads/test', [SuperAdminSettingsController::class, 'testAdsConnection'])->name('settings.ads.test');
        Route::patch('/settings/oauth', [SuperAdminSettingsController::class, 'updateOauth'])->name('settings.oauth');
        Route::patch('/settings/whatsapp', [SuperAdminSettingsController::class, 'updateWhatsapp'])->name('settings.whatsapp');
        Route::patch('/settings/sms', [SuperAdminSettingsController::class, 'updateSms'])->name('settings.sms');
        Route::post('/settings/sms/test', [SuperAdminSettingsController::class, 'sendTestSms'])->name('settings.sms.test');
        Route::patch('/settings/broadcast', [SuperAdminSettingsController::class, 'updateBroadcast'])->name('settings.broadcast');
    });

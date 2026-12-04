<?php

use App\Http\Controllers\SuperAdmin\DashboardController as SuperAdminDashboardController;
use App\Http\Controllers\SuperAdmin\SettingsController as SuperAdminSettingsController;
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
        Route::patch('/workspaces/{organization}', [SuperAdminWorkspaceController::class, 'update'])->name('workspaces.update');
        Route::post('/workspaces/{organization}/toggle-status', [SuperAdminWorkspaceController::class, 'toggleStatus'])->name('workspaces.toggle-status');
        Route::post('/workspaces/{organization}/reset-ai-credits', [SuperAdminWorkspaceController::class, 'resetAiCredits'])->name('workspaces.reset-ai-credits');
        Route::post('/workspaces/{organization}/switch', [SuperAdminWorkspaceController::class, 'switchInto'])->name('workspaces.switch');
        Route::delete('/workspaces/{organization}', [SuperAdminWorkspaceController::class, 'destroy'])->name('workspaces.destroy');

        // Users
        Route::get('/users', [SuperAdminUserController::class, 'index'])->name('users.index');
        Route::post('/users', [SuperAdminUserController::class, 'store'])->name('users.store');
        Route::patch('/users/{user}', [SuperAdminUserController::class, 'update'])->name('users.update');
        Route::post('/users/{user}/toggle-superadmin', [SuperAdminUserController::class, 'toggleSuperAdmin'])->name('users.toggle-superadmin');
        Route::post('/users/{user}/toggle-status', [SuperAdminUserController::class, 'toggleStatus'])->name('users.toggle-status');
        Route::post('/users/{user}/workspaces', [SuperAdminUserController::class, 'syncWorkspaces'])->name('users.sync-workspaces');
        Route::delete('/users/{user}', [SuperAdminUserController::class, 'destroy'])->name('users.destroy');

        // Platform Settings
        Route::get('/settings', [SuperAdminSettingsController::class, 'index'])->name('settings.index');
        Route::patch('/settings/general', [SuperAdminSettingsController::class, 'updateGeneral'])->name('settings.general');
        Route::post('/settings/branding/logo', [SuperAdminSettingsController::class, 'uploadLogo'])->name('settings.branding.upload');
        Route::delete('/settings/branding/logo', [SuperAdminSettingsController::class, 'deleteLogo'])->name('settings.branding.delete');
        Route::patch('/settings/smtp', [SuperAdminSettingsController::class, 'updateSmtp'])->name('settings.smtp');
        Route::post('/settings/smtp/test', [SuperAdminSettingsController::class, 'sendTestEmail'])->name('settings.smtp.test');
        Route::patch('/settings/payment', [SuperAdminSettingsController::class, 'updatePayment'])->name('settings.payment');
        Route::patch('/settings/plans', [SuperAdminSettingsController::class, 'updatePlans'])->name('settings.plans');
        Route::patch('/settings/cloudflare', [SuperAdminSettingsController::class, 'updateCloudflare'])->name('settings.cloudflare');
        Route::post('/settings/cloudflare/test', [SuperAdminSettingsController::class, 'testCloudflare'])->name('settings.cloudflare.test');
        Route::patch('/settings/ai', [SuperAdminSettingsController::class, 'updateAi'])->name('settings.ai');
        Route::post('/settings/ai/test', [SuperAdminSettingsController::class, 'testAiConnection'])->name('settings.ai.test');
        Route::patch('/settings/ads', [SuperAdminSettingsController::class, 'updateAds'])->name('settings.ads');
        Route::post('/settings/ads/test', [SuperAdminSettingsController::class, 'testAdsConnection'])->name('settings.ads.test');
        Route::patch('/settings/oauth', [SuperAdminSettingsController::class, 'updateOauth'])->name('settings.oauth');
    });

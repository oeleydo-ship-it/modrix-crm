<?php

use App\Http\Controllers\SettingsController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth', 'org'])->group(function () {
    Route::patch('/settings/profile', [SettingsController::class, 'updateProfile'])->name('settings.profile.update');
    Route::post('/settings/profile/avatar', [SettingsController::class, 'uploadAvatar'])->name('settings.profile.avatar.upload');
    Route::delete('/settings/profile/avatar', [SettingsController::class, 'destroyAvatar'])->name('settings.profile.avatar.destroy');
    Route::patch('/settings/password', [SettingsController::class, 'updatePassword'])->name('settings.password.update');
    Route::post('/settings/security/2fa/prepare', [SettingsController::class, 'prepareTwoFactor'])->name('settings.2fa.prepare');
    Route::post('/settings/security/2fa/confirm', [SettingsController::class, 'confirmTwoFactor'])->name('settings.2fa.confirm');
    Route::delete('/settings/security/2fa', [SettingsController::class, 'disableTwoFactor'])->name('settings.2fa.disable');
    Route::patch('/settings/notifications', [SettingsController::class, 'updateNotifications'])->name('settings.notifications.update');

    Route::middleware('org.role:admin')->group(function () {
        Route::patch('/settings/preferences', [SettingsController::class, 'updatePreferences'])->name('settings.preferences.update');
        Route::patch('/settings/ai-connection', [SettingsController::class, 'updateAiConnection'])->name('settings.ai-connection.update');
        Route::post('/settings/ai-connection/test', [SettingsController::class, 'testWorkspaceAiConnection'])->name('settings.ai-connection.test');
        Route::get('/settings/audit/export.csv', [SettingsController::class, 'exportAuditCsv'])->name('settings.audit.export');
    });

    Route::middleware('org.role:owner')->group(function () {
        Route::delete('/settings/organization', [SettingsController::class, 'destroyOrganization'])->name('settings.organization.destroy');
    });
});

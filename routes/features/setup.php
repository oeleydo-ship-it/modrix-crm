<?php

use App\Http\Controllers\ModuleSetupController;
use App\Http\Controllers\SyncIntegrationsController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth', 'org'])->group(function () {
    Route::get('/setup', [ModuleSetupController::class, 'index'])
        ->name('setup.index');

    Route::get('/integrations/oauth/{provider}/redirect', [SyncIntegrationsController::class, 'oauthRedirect'])
        ->name('integrations.oauth.redirect');
    Route::get('/integrations/oauth/{provider}/callback', [SyncIntegrationsController::class, 'oauthCallback'])
        ->name('integrations.oauth.callback');

    Route::middleware('org.role:admin')->group(function () {
        Route::patch('/setup/{section}', [ModuleSetupController::class, 'updateSection'])
            ->name('setup.section.update');
        Route::post('/setup/reset', [ModuleSetupController::class, 'resetSection'])
            ->name('setup.reset');

        // Calendar sync connections
        Route::post('/setup/calendar-connections', [SyncIntegrationsController::class, 'storeCalendar'])
            ->name('setup.calendar-connections.store');
        Route::patch('/setup/calendar-connections/{connection}', [SyncIntegrationsController::class, 'updateCalendar'])
            ->name('setup.calendar-connections.update');
        Route::patch('/setup/calendar-connections/{connection}/toggle', [SyncIntegrationsController::class, 'toggleCalendar'])
            ->name('setup.calendar-connections.toggle');
        Route::post('/setup/calendar-connections/{connection}/test', [SyncIntegrationsController::class, 'testCalendar'])
            ->name('setup.calendar-connections.test');
        Route::post('/setup/calendar-connections/{connection}/sync', [SyncIntegrationsController::class, 'syncCalendar'])
            ->name('setup.calendar-connections.sync');
        Route::delete('/setup/calendar-connections/{connection}', [SyncIntegrationsController::class, 'destroyCalendar'])
            ->name('setup.calendar-connections.destroy');

        // Email sync connections
        Route::post('/setup/email-connections', [SyncIntegrationsController::class, 'storeEmail'])
            ->name('setup.email-connections.store');
        Route::patch('/setup/email-connections/{connection}', [SyncIntegrationsController::class, 'updateEmail'])
            ->name('setup.email-connections.update');
        Route::patch('/setup/email-connections/{connection}/toggle', [SyncIntegrationsController::class, 'toggleEmail'])
            ->name('setup.email-connections.toggle');
        Route::post('/setup/email-connections/{connection}/test', [SyncIntegrationsController::class, 'testEmail'])
            ->name('setup.email-connections.test');
        Route::post('/setup/email-connections/{connection}/sync', [SyncIntegrationsController::class, 'syncEmail'])
            ->name('setup.email-connections.sync');
        Route::get('/setup/email-connections/{connection}/messages', [SyncIntegrationsController::class, 'emailMessages'])
            ->name('setup.email-connections.messages');
        Route::delete('/setup/email-connections/{connection}', [SyncIntegrationsController::class, 'destroyEmail'])
            ->name('setup.email-connections.destroy');
    });
});

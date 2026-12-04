<?php

use App\Http\Controllers\CalendarController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\SyncIntegrationsController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth', 'org'])->group(function () {
    Route::get('/calendar', [CalendarController::class, 'index'])->name('calendar.index');
    Route::post('/calendar/sync', [SyncIntegrationsController::class, 'syncAllCalendars'])->name('calendar.sync');

    Route::get('/notifications', [NotificationController::class, 'index'])->name('notifications.index');
    Route::patch('/notifications/{id}/read', [NotificationController::class, 'markRead'])->name('notifications.read');
    Route::post('/notifications/read-all', [NotificationController::class, 'markAllRead'])->name('notifications.read-all');

    Route::middleware('org.role:member')->group(function () {
        Route::post('/calendar/online-meetings', [CalendarController::class, 'scheduleOnlineMeeting'])->name('calendar.online-meetings.store');
        Route::post('/events', [CalendarController::class, 'store'])->name('events.store');
        Route::match(['put', 'patch'], '/events/{event}', [CalendarController::class, 'update'])->name('events.update');
        Route::patch('/events/{event}/move', [CalendarController::class, 'move'])->name('events.move');
        Route::delete('/events/{event}', [CalendarController::class, 'destroy'])->name('events.destroy');
    });
});

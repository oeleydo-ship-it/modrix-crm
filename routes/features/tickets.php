<?php

use App\Http\Controllers\TicketController;
use Illuminate\Support\Facades\Route;

// Public Customer CSAT Satisfaction Survey Routes (no auth or org middleware)
Route::get('/csat/{token}', [TicketController::class, 'publicCsatShow'])->name('tickets.public.csat.show');
Route::post('/csat/{token}', [TicketController::class, 'publicCsatSubmit'])
    ->middleware('throttle:15,1')
    ->name('tickets.public.csat.submit');

Route::middleware(['auth', 'org'])->group(function () {
    Route::get('/tickets', [TicketController::class, 'index'])->name('tickets.index');
    Route::get('/tickets/{ticket}', [TicketController::class, 'show'])
        ->whereNumber('ticket')
        ->name('tickets.show');

    Route::middleware('org.role:member')->group(function () {
        Route::post('/tickets', [TicketController::class, 'store'])->name('tickets.store');
        Route::put('/tickets/{ticket}', [TicketController::class, 'update'])
            ->whereNumber('ticket')
            ->name('tickets.update');
        Route::patch('/tickets/{ticket}/status', [TicketController::class, 'updateStatus'])
            ->whereNumber('ticket')
            ->name('tickets.status');
        Route::delete('/tickets/{ticket}', [TicketController::class, 'destroy'])
            ->whereNumber('ticket')
            ->name('tickets.destroy');

        Route::post('/tickets/{ticket}/replies', [TicketController::class, 'storeReply'])
            ->whereNumber('ticket')
            ->name('tickets.replies.store');
        Route::post('/tickets/{ticket}/convert-task', [TicketController::class, 'convertToTask'])
            ->whereNumber('ticket')
            ->name('tickets.convert-task');
        Route::post('/tickets/{ticket}/ai-draft', [TicketController::class, 'aiDraft'])
            ->whereNumber('ticket')
            ->name('tickets.ai-draft');

        Route::post('/tickets/{ticket}/time-entries', [TicketController::class, 'storeTimeEntry'])
            ->whereNumber('ticket')
            ->name('tickets.time-entries.store');
        Route::delete('/tickets/{ticket}/time-entries/{entry}', [TicketController::class, 'destroyTimeEntry'])
            ->whereNumber('ticket')
            ->whereNumber('entry')
            ->name('tickets.time-entries.destroy');

        Route::post('/tickets/{ticket}/watchers', [TicketController::class, 'storeWatcher'])
            ->whereNumber('ticket')
            ->name('tickets.watchers.store');
        Route::delete('/tickets/{ticket}/watchers/{user}', [TicketController::class, 'destroyWatcher'])
            ->whereNumber('ticket')
            ->whereNumber('user')
            ->name('tickets.watchers.destroy');

        Route::post('/tickets/{ticket}/csat', [TicketController::class, 'rateCsat'])
            ->whereNumber('ticket')
            ->name('tickets.csat');
        Route::post('/tickets/{ticket}/escalate', [TicketController::class, 'escalate'])
            ->whereNumber('ticket')
            ->name('tickets.escalate');
        Route::post('/tickets/{ticket}/sla-toggle', [TicketController::class, 'toggleSlaPause'])
            ->whereNumber('ticket')
            ->name('tickets.sla-toggle');
    });
});

<?php

use App\Http\Controllers\TicketController;
use Illuminate\Support\Facades\Route;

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
    });
});

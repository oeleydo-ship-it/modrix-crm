<?php

use App\Http\Controllers\ExpenseController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth', 'org'])->group(function () {
    Route::get('/expenses', [ExpenseController::class, 'index'])->name('expenses.index');

    Route::middleware('org.role:member')->group(function () {
        Route::post('/expenses', [ExpenseController::class, 'store'])->name('expenses.store');
        Route::put('/expenses/{expense}', [ExpenseController::class, 'update'])
            ->whereNumber('expense')
            ->name('expenses.update');
        Route::delete('/expenses/{expense}', [ExpenseController::class, 'destroy'])
            ->whereNumber('expense')
            ->name('expenses.destroy');
        Route::post('/expenses/invoice-billable', [ExpenseController::class, 'invoiceBillable'])
            ->name('expenses.invoice-billable');
    });

    Route::middleware('org.role:admin')->group(function () {
        Route::patch('/expenses/{expense}/decision', [ExpenseController::class, 'decision'])
            ->whereNumber('expense')
            ->name('expenses.decision');
    });
});

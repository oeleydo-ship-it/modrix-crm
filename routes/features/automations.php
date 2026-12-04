<?php

use App\Http\Controllers\AutomationController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth', 'org'])->group(function () {
    Route::get('/automations', [AutomationController::class, 'index'])->name('automations.index');

    Route::middleware('org.role:member')->group(function () {
        Route::post('/automations', [AutomationController::class, 'store'])->name('automations.store');
        Route::put('/automations/{automation}', [AutomationController::class, 'update'])->name('automations.update');
        Route::patch('/automations/{automation}/toggle', [AutomationController::class, 'toggle'])->name('automations.toggle');
        Route::delete('/automations/{automation}', [AutomationController::class, 'destroy'])->name('automations.destroy');
        Route::post('/automations/{automation}/test', [AutomationController::class, 'test'])->name('automations.test');
    });
});

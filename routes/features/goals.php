<?php

use App\Http\Controllers\GoalController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth', 'org'])->group(function () {
    Route::get('/goals', [GoalController::class, 'index'])->name('goals.index');

    Route::middleware('org.role:member')->group(function () {
        Route::post('/goals', [GoalController::class, 'store'])->name('goals.store');
        Route::put('/goals/{goal}', [GoalController::class, 'update'])
            ->whereNumber('goal')
            ->name('goals.update');
        Route::delete('/goals/{goal}', [GoalController::class, 'destroy'])
            ->whereNumber('goal')
            ->name('goals.destroy');
        Route::post('/goals/{goal}/ai-coach', [GoalController::class, 'aiCoach'])
            ->whereNumber('goal')
            ->name('goals.ai-coach');
    });
});

<?php

use App\Http\Controllers\SequenceController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth', 'org'])->group(function () {
    Route::get('/sequences', [SequenceController::class, 'index'])->name('sequences.index');
    Route::get('/sequences/{sequence}', [SequenceController::class, 'show'])->whereNumber('sequence')->name('sequences.show');

    Route::middleware('org.role:member')->group(function () {
        Route::post('/sequences', [SequenceController::class, 'store'])->name('sequences.store');
        Route::put('/sequences/{sequence}', [SequenceController::class, 'update'])->whereNumber('sequence')->name('sequences.update');
        Route::patch('/sequences/{sequence}/toggle', [SequenceController::class, 'toggle'])->whereNumber('sequence')->name('sequences.toggle');
        Route::delete('/sequences/{sequence}', [SequenceController::class, 'destroy'])->whereNumber('sequence')->name('sequences.destroy');

        Route::post('/sequences/{sequence}/steps', [SequenceController::class, 'storeStep'])->whereNumber('sequence')->name('sequences.steps.store');
        Route::put('/sequence-steps/{step}', [SequenceController::class, 'updateStep'])->whereNumber('step')->name('sequence-steps.update');
        Route::delete('/sequence-steps/{step}', [SequenceController::class, 'destroyStep'])->whereNumber('step')->name('sequence-steps.destroy');

        Route::post('/sequences/{sequence}/enroll', [SequenceController::class, 'enroll'])->whereNumber('sequence')->name('sequences.enroll');
        Route::patch('/sequence-enrollments/{enrollment}', [SequenceController::class, 'updateEnrollment'])->whereNumber('enrollment')->name('sequence-enrollments.update');
        Route::post('/sequences/{sequence}/run-due', [SequenceController::class, 'runDue'])->whereNumber('sequence')->name('sequences.run-due');
    });
});

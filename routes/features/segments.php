<?php

use App\Http\Controllers\SegmentController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth', 'org'])->group(function () {
    Route::get('/segments', [SegmentController::class, 'index'])->name('segments.index');
    Route::get('/segments/{segment}', [SegmentController::class, 'show'])->whereNumber('segment')->name('segments.show');
    Route::post('/segments/preview', [SegmentController::class, 'preview'])->name('segments.preview');
    Route::get('/segments/{segment}/export.csv', [SegmentController::class, 'exportCsv'])->whereNumber('segment')->name('segments.export');

    Route::middleware('org.role:member')->group(function () {
        Route::post('/segments', [SegmentController::class, 'store'])->name('segments.store');
        Route::put('/segments/{segment}', [SegmentController::class, 'update'])->whereNumber('segment')->name('segments.update');
        Route::delete('/segments/{segment}', [SegmentController::class, 'destroy'])->whereNumber('segment')->name('segments.destroy');
        Route::post('/segments/{segment}/enroll-sequence', [SegmentController::class, 'enrollSequence'])->whereNumber('segment')->name('segments.enroll-sequence');
    });
});

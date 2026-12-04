<?php

use App\Http\Controllers\ThemeController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth', 'org'])->group(function () {
    Route::middleware('org.role:admin')->group(function () {
        Route::patch('/settings/theme', [ThemeController::class, 'update'])->name('settings.theme.update');
    });
});

<?php

use App\Http\Controllers\InstallerController;
use Illuminate\Support\Facades\Route;

Route::prefix('install')
    ->name('installer.')
    ->group(function () {
        Route::get('/', [InstallerController::class, 'index'])->name('index');
        Route::get('/database', [InstallerController::class, 'database'])->name('database');
        Route::post('/test-database', [InstallerController::class, 'testDatabase'])->name('test-database');
        Route::post('/database', [InstallerController::class, 'saveDatabase'])->name('database.save');
        Route::get('/migrate', [InstallerController::class, 'showMigrate'])->name('migrate');
        Route::post('/migrate', [InstallerController::class, 'runMigrate'])->name('migrate.run');
        Route::get('/superadmin', [InstallerController::class, 'showSuperAdmin'])->name('superadmin');
        Route::post('/superadmin', [InstallerController::class, 'storeSuperAdmin'])->name('superadmin.store');
    });

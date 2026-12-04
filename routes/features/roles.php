<?php

use App\Http\Controllers\RoleController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth', 'org'])->group(function () {
    Route::get('/roles', [RoleController::class, 'index'])->name('roles.index');

    Route::middleware('org.role:admin')->group(function () {
        Route::post('/roles', [RoleController::class, 'store'])->name('roles.store');
        Route::put('/roles/{role}', [RoleController::class, 'update'])
            ->whereNumber('role')
            ->name('roles.update');
        Route::delete('/roles/{role}', [RoleController::class, 'destroy'])
            ->whereNumber('role')
            ->name('roles.destroy');
        Route::patch('/roles/members/{user}', [RoleController::class, 'updateMemberAccess'])
            ->whereNumber('user')
            ->name('roles.members.update');
    });
});

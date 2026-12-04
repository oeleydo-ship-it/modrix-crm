<?php

use App\Http\Controllers\Api\V1\CrmApiController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    Route::get('/contacts', [CrmApiController::class, 'contacts'])
        ->middleware('api.key:contacts:read')
        ->name('api.v1.contacts.index');

    Route::post('/contacts', [CrmApiController::class, 'storeContact'])
        ->middleware('api.key:contacts:write')
        ->name('api.v1.contacts.store');

    Route::get('/deals', [CrmApiController::class, 'deals'])
        ->middleware('api.key:deals:read')
        ->name('api.v1.deals.index');

    Route::get('/projects', [CrmApiController::class, 'projects'])
        ->middleware('api.key:projects:read')
        ->name('api.v1.projects.index');

    Route::get('/tasks', [CrmApiController::class, 'tasks'])
        ->middleware('api.key:tasks:read')
        ->name('api.v1.tasks.index');
});

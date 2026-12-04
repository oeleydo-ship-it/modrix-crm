<?php

use App\Http\Controllers\Api\V1\CrmApiController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    Route::get('/companies', [CrmApiController::class, 'companies'])
        ->middleware('api.key:companies:read')
        ->name('api.v1.companies.index');

    Route::post('/companies', [CrmApiController::class, 'storeCompany'])
        ->middleware('api.key:companies:write')
        ->name('api.v1.companies.store');

    Route::get('/contacts', [CrmApiController::class, 'contacts'])
        ->middleware('api.key:contacts:read')
        ->name('api.v1.contacts.index');

    Route::post('/contacts', [CrmApiController::class, 'storeContact'])
        ->middleware('api.key:contacts:write')
        ->name('api.v1.contacts.store');

    Route::get('/deals', [CrmApiController::class, 'deals'])
        ->middleware('api.key:deals:read')
        ->name('api.v1.deals.index');

    Route::post('/deals', [CrmApiController::class, 'storeDeal'])
        ->middleware('api.key:deals:write')
        ->name('api.v1.deals.store');

    Route::patch('/deals/{deal}/stage', [CrmApiController::class, 'updateDealStage'])
        ->whereNumber('deal')
        ->middleware('api.key:deals:write')
        ->name('api.v1.deals.stage');

    Route::get('/quotes', [CrmApiController::class, 'quotes'])
        ->middleware('api.key:invoices:read')
        ->name('api.v1.quotes.index');

    Route::get('/invoices', [CrmApiController::class, 'invoices'])
        ->middleware('api.key:invoices:read')
        ->name('api.v1.invoices.index');

    Route::get('/projects', [CrmApiController::class, 'projects'])
        ->middleware('api.key:projects:read')
        ->name('api.v1.projects.index');

    Route::get('/tasks', [CrmApiController::class, 'tasks'])
        ->middleware('api.key:tasks:read')
        ->name('api.v1.tasks.index');

    Route::get('/tickets', [CrmApiController::class, 'tickets'])
        ->middleware('api.key:tickets:read')
        ->name('api.v1.tickets.index');

    Route::post('/tickets', [CrmApiController::class, 'storeTicket'])
        ->middleware('api.key:tickets:write')
        ->name('api.v1.tickets.store');
});

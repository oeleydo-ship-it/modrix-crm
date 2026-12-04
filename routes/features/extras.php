<?php

use App\Http\Controllers\ContractController;
use App\Http\Controllers\PlaybookController;
use Illuminate\Support\Facades\Route;

// Public E-Signature Routes (no auth or org middleware)
Route::get('/sign/{token}', [ContractController::class, 'publicShow'])->name('contracts.public.show');
Route::get('/sign/{token}/pdf', [ContractController::class, 'publicPdf'])->name('contracts.public.pdf');
Route::post('/sign/{token}', [ContractController::class, 'publicSign'])->name('contracts.public.sign');

// Authenticated Organization Routes
Route::middleware(['auth', 'org'])->group(function () {
    Route::get('/contracts', [ContractController::class, 'index'])->name('contracts.index');
    Route::get('/contracts/{contract}', [ContractController::class, 'show'])->whereNumber('contract')->name('contracts.show');
    Route::get('/contracts/{contract}/pdf', [ContractController::class, 'downloadPdf'])->whereNumber('contract')->name('contracts.pdf');
    Route::get('/contracts/{contract}/print', [ContractController::class, 'print'])->whereNumber('contract')->name('contracts.print');

    Route::get('/playbooks', [PlaybookController::class, 'index'])->name('playbooks.index');
    Route::post('/playbooks/{playbook}/view', [PlaybookController::class, 'view'])->name('playbooks.view');

    Route::middleware('org.role:member')->group(function () {
        Route::post('/contracts', [ContractController::class, 'store'])->name('contracts.store');
        Route::post('/contracts/ai-construct', [ContractController::class, 'aiConstruct'])->name('contracts.ai-construct');
        Route::put('/contracts/{contract}', [ContractController::class, 'update'])->name('contracts.update');
        Route::delete('/contracts/{contract}', [ContractController::class, 'destroy'])->name('contracts.destroy');
        Route::post('/contracts/{contract}/send', [ContractController::class, 'send'])->name('contracts.send');
        Route::post('/contracts/{contract}/duplicate', [ContractController::class, 'duplicate'])->name('contracts.duplicate');
        Route::post('/contracts/{contract}/renew', [ContractController::class, 'renew'])->name('contracts.renew');
        Route::post('/contracts/{contract}/ai-draft', [ContractController::class, 'aiDraft'])->name('contracts.ai-draft');

        Route::post('/contract-templates', [ContractController::class, 'storeTemplate'])->name('contract-templates.store');
        Route::put('/contract-templates/{contractTemplate}', [ContractController::class, 'updateTemplate'])->name('contract-templates.update');
        Route::delete('/contract-templates/{contractTemplate}', [ContractController::class, 'destroyTemplate'])->name('contract-templates.destroy');

        Route::post('/playbooks', [PlaybookController::class, 'store'])->name('playbooks.store');
        Route::put('/playbooks/{playbook}', [PlaybookController::class, 'update'])->name('playbooks.update');
        Route::patch('/playbooks/{playbook}/pin', [PlaybookController::class, 'pin'])->name('playbooks.pin');
        Route::delete('/playbooks/{playbook}', [PlaybookController::class, 'destroy'])->name('playbooks.destroy');
        Route::post('/playbooks/ai-generate', [PlaybookController::class, 'aiGenerate'])->name('playbooks.ai-generate');
    });
});

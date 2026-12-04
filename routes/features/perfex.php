<?php

use App\Http\Controllers\CompanyVaultController;
use App\Http\Controllers\CreditNoteController;
use App\Http\Controllers\FileAttachmentController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth', 'org'])->group(function () {
    Route::get('/media', [FileAttachmentController::class, 'index'])
        ->name('media.index');
    Route::get('/files/{file}/preview', [FileAttachmentController::class, 'preview'])
        ->whereNumber('file')
        ->name('files.preview');
    Route::get('/files/{file}/download', [FileAttachmentController::class, 'download'])
        ->whereNumber('file')
        ->name('files.download');

    Route::get('/credit-notes', [CreditNoteController::class, 'index'])
        ->name('credit-notes.index');

    Route::middleware('org.role:member')->group(function () {
        Route::post('/files', [FileAttachmentController::class, 'store'])
            ->name('files.store');
        Route::put('/files/{file}', [FileAttachmentController::class, 'update'])
            ->whereNumber('file')
            ->name('files.update');
        Route::patch('/files/{file}/toggle-client', [FileAttachmentController::class, 'toggleClient'])
            ->whereNumber('file')
            ->name('files.toggle-client');
        Route::delete('/files/{file}', [FileAttachmentController::class, 'destroy'])
            ->whereNumber('file')
            ->name('files.destroy');

        Route::post('/credit-notes', [CreditNoteController::class, 'store'])
            ->name('credit-notes.store');
        Route::post('/credit-notes/{creditNote}/apply', [CreditNoteController::class, 'apply'])
            ->whereNumber('creditNote')
            ->name('credit-notes.apply');
        Route::delete('/credit-notes/{creditNote}', [CreditNoteController::class, 'destroy'])
            ->whereNumber('creditNote')
            ->name('credit-notes.destroy');

        Route::post('/companies/{company}/vault', [CompanyVaultController::class, 'store'])
            ->whereNumber('company')
            ->name('companies.vault.store');
        Route::get('/vault/{vaultItem}/reveal', [CompanyVaultController::class, 'reveal'])
            ->whereNumber('vaultItem')
            ->name('vault.reveal');
        Route::delete('/vault/{vaultItem}', [CompanyVaultController::class, 'destroy'])
            ->whereNumber('vaultItem')
            ->name('vault.destroy');
    });
});

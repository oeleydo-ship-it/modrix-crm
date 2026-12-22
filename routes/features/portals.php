<?php

use App\Http\Controllers\ClientPortalController;
use Illuminate\Support\Facades\Route;

// Public Customer Client Portal Routes (no auth or org middleware)
Route::get('/portal/login', [ClientPortalController::class, 'showLogin'])
    ->middleware('auth.page')
    ->name('portals.public.login');
Route::post('/portal/login', [ClientPortalController::class, 'login'])
    ->name('portals.public.login.attempt');
Route::post('/portal/logout', [ClientPortalController::class, 'logout'])
    ->name('portals.public.logout');

Route::get('/portal/{token}', [ClientPortalController::class, 'publicShow'])
    ->name('portals.public.show');
Route::post('/portal/{token}/quotes/{quote}/respond', [ClientPortalController::class, 'publicRespondQuote'])
    ->whereNumber('quote')
    ->name('portals.public.quotes.respond');
Route::post('/portal/{token}/quotes/{quote}/comments', [ClientPortalController::class, 'publicCommentQuote'])
    ->whereNumber('quote')
    ->name('portals.public.quotes.comment');
Route::get('/portal/{token}/quotes/{quote}/download', [ClientPortalController::class, 'publicDownloadQuote'])
    ->whereNumber('quote')
    ->name('portals.public.quotes.download');
Route::post('/portal/{token}/invoices/{invoice}/respond', [ClientPortalController::class, 'publicRespondInvoice'])
    ->whereNumber('invoice')
    ->name('portals.public.invoices.respond');
Route::post('/portal/{token}/invoices/{invoice}/comments', [ClientPortalController::class, 'publicCommentInvoice'])
    ->whereNumber('invoice')
    ->name('portals.public.invoices.comment');
Route::get('/portal/{token}/invoices/{invoice}/download', [ClientPortalController::class, 'publicDownloadInvoice'])
    ->whereNumber('invoice')
    ->name('portals.public.invoices.download');
Route::get('/portal/{token}/invoices/{invoice}/receipt/download', [ClientPortalController::class, 'publicDownloadReceipt'])
    ->whereNumber('invoice')
    ->name('portals.public.invoices.receipt.download');
Route::get('/portal/{token}/invoices/{invoice}/receipt/{payment}/download', [ClientPortalController::class, 'publicDownloadReceipt'])
    ->whereNumber(['invoice', 'payment'])
    ->name('portals.public.invoices.receipt.payment.download');
Route::post('/portal/{token}/invoices/{invoice}/pay', [ClientPortalController::class, 'publicPayInvoice'])
    ->whereNumber('invoice')
    ->name('portals.public.invoices.pay');
Route::get('/portal/{token}/contracts/{contract}/download', [ClientPortalController::class, 'publicDownloadContract'])
    ->whereNumber('contract')
    ->name('portals.public.contracts.download');
Route::post('/portal/{token}/contracts/{contract}/comments', [ClientPortalController::class, 'publicCommentContract'])
    ->whereNumber('contract')
    ->name('portals.public.contracts.comment');
Route::post('/portal/{token}/tickets', [ClientPortalController::class, 'publicCreateTicket'])
    ->name('portals.public.tickets.store');
Route::get('/portal/{token}/files/{file}/download', [ClientPortalController::class, 'publicDownloadFile'])
    ->whereNumber('file')
    ->name('portals.public.files.download');

// Authenticated Organization Routes
Route::middleware(['auth', 'org'])->group(function () {
    Route::get('/client-portals', [ClientPortalController::class, 'index'])
        ->name('portals.index');

    Route::middleware('org.role:member')->group(function () {
        Route::post('/client-portals', [ClientPortalController::class, 'store'])
            ->name('portals.store');
        Route::put('/client-portals/{portal}', [ClientPortalController::class, 'update'])
            ->whereNumber('portal')
            ->name('portals.update');
        Route::patch('/client-portals/{portal}/toggle', [ClientPortalController::class, 'toggle'])
            ->whereNumber('portal')
            ->name('portals.toggle');
        Route::post('/client-portals/{portal}/regenerate-token', [ClientPortalController::class, 'regenerateToken'])
            ->whereNumber('portal')
            ->name('portals.regenerate-token');
        Route::delete('/client-portals/{portal}', [ClientPortalController::class, 'destroy'])
            ->whereNumber('portal')
            ->name('portals.destroy');
    });
});

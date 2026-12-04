<?php

use App\Http\Controllers\InvoiceController;
use App\Http\Controllers\QuoteController;
use Illuminate\Support\Facades\Route;

// Public Quote E-Signature Routes (no auth or org middleware)
Route::get('/quote-sign/{role}/{token}', [QuoteController::class, 'publicSignShowRole'])
    ->whereIn('role', ['prepared', 'finance', 'customer'])
    ->name('quotes.public.role.show');
Route::post('/quote-sign/{role}/{token}', [QuoteController::class, 'publicSignSubmitRole'])
    ->whereIn('role', ['prepared', 'finance', 'customer'])
    ->middleware('throttle:15,1')
    ->name('quotes.public.role.sign');
Route::get('/quote-sign/{token}', [QuoteController::class, 'publicSignShow'])->name('quotes.public.show');
Route::post('/quote-sign/{token}', [QuoteController::class, 'publicSignSubmit'])
    ->middleware('throttle:15,1')
    ->name('quotes.public.sign');

Route::middleware(['auth', 'org'])->group(function () {
    Route::get('/quotes', [QuoteController::class, 'index'])->name('quotes.index');
    Route::get('/quotes/{quote}', [QuoteController::class, 'show'])->name('quotes.show');
    Route::get('/quotes/{quote}/print', [QuoteController::class, 'print'])->name('quotes.print');
    Route::get('/quotes/{quote}/pdf', [QuoteController::class, 'downloadPdf'])->name('quotes.pdf');

    Route::get('/invoices', [InvoiceController::class, 'index'])->name('invoices.index');
    Route::get('/invoices/{invoice}', [InvoiceController::class, 'show'])->name('invoices.show');
    Route::get('/invoices/{invoice}/print', [InvoiceController::class, 'print'])->name('invoices.print');
    Route::get('/invoices/{invoice}/pdf', [InvoiceController::class, 'downloadPdf'])->name('invoices.pdf');
    Route::get('/invoices/{invoice}/receipt/pdf', [InvoiceController::class, 'downloadReceiptPdf'])->name('invoices.receipt.pdf');
    Route::get('/invoices/{invoice}/receipt/{payment}/pdf', [InvoiceController::class, 'downloadReceiptPdf'])
        ->whereNumber('payment')
        ->name('invoices.receipt.payment.pdf');

    Route::middleware('org.role:member')->group(function () {
        Route::post('/quotes', [QuoteController::class, 'store'])->name('quotes.store');
        Route::put('/quotes/{quote}', [QuoteController::class, 'update'])->name('quotes.update');
        Route::delete('/quotes/{quote}', [QuoteController::class, 'destroy'])->name('quotes.destroy');
        Route::post('/quotes/{quote}/send', [QuoteController::class, 'markSent'])->name('quotes.send');
        Route::post('/quotes/{quote}/accept', [QuoteController::class, 'accept'])->name('quotes.accept');
        Route::post('/quotes/{quote}/decline', [QuoteController::class, 'decline'])->name('quotes.decline');
        Route::post('/quotes/{quote}/convert-contract', [QuoteController::class, 'convertToContract'])->name('quotes.convert-contract');
        Route::post('/quotes/{quote}/duplicate', [QuoteController::class, 'duplicate'])->name('quotes.duplicate');
        Route::post('/quotes/{quote}/comments', [QuoteController::class, 'addComment'])->name('quotes.comments.store');

        Route::post('/deals/{deal}/quote', [QuoteController::class, 'createFromDeal'])->name('deals.quote');

        Route::post('/invoices', [InvoiceController::class, 'store'])->name('invoices.store');
        Route::put('/invoices/{invoice}', [InvoiceController::class, 'update'])->name('invoices.update');
        Route::delete('/invoices/{invoice}', [InvoiceController::class, 'destroy'])->name('invoices.destroy');
        Route::post('/invoices/{invoice}/send', [InvoiceController::class, 'markSent'])->name('invoices.send');
        Route::post('/invoices/{invoice}/void', [InvoiceController::class, 'markVoid'])->name('invoices.void');
        Route::post('/invoices/{invoice}/duplicate', [InvoiceController::class, 'duplicate'])->name('invoices.duplicate');
        Route::post('/invoices/{invoice}/remind', [InvoiceController::class, 'sendReminder'])->name('invoices.remind');
        Route::post('/invoices/{invoice}/payments', [InvoiceController::class, 'recordPayment'])->name('invoices.payments.store');
        Route::post('/invoices/{invoice}/payments/{payment}/send-receipt', [InvoiceController::class, 'sendReceipt'])->name('invoices.payments.send-receipt');
        Route::post('/invoices/{invoice}/comments', [InvoiceController::class, 'addComment'])->name('invoices.comments.store');

        Route::post('/projects/{project}/invoice', [InvoiceController::class, 'invoiceProjectTime'])->name('projects.invoice');
    });
});

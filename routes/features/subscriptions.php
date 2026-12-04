<?php

use App\Http\Controllers\SubscriptionController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth', 'org'])->group(function () {
    Route::get('/subscriptions', [SubscriptionController::class, 'index'])->name('subscriptions.index');

    Route::middleware('org.role:member')->group(function () {
        Route::post('/subscriptions', [SubscriptionController::class, 'store'])->name('subscriptions.store');
        Route::put('/subscriptions/{subscription}', [SubscriptionController::class, 'update'])->whereNumber('subscription')->name('subscriptions.update');
        Route::patch('/subscriptions/{subscription}/status', [SubscriptionController::class, 'updateStatus'])->whereNumber('subscription')->name('subscriptions.status');
        Route::delete('/subscriptions/{subscription}', [SubscriptionController::class, 'destroy'])->whereNumber('subscription')->name('subscriptions.destroy');
        Route::post('/subscriptions/{subscription}/invoice', [SubscriptionController::class, 'generateInvoice'])->whereNumber('subscription')->name('subscriptions.invoice');
    });
});

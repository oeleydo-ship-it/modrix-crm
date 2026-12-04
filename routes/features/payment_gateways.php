<?php

use App\Http\Controllers\InvoicePaymentController;
use App\Http\Controllers\WorkspacePaymentGatewayController;
use Illuminate\Support\Facades\Route;

// Public invoice payment & gateway callback routes
Route::get('/pay/invoice/{token}', [InvoicePaymentController::class, 'publicShow'])
    ->name('invoices.public-pay.show');
Route::post('/pay/invoice/{token}/checkout', [InvoicePaymentController::class, 'publicCheckout'])
    ->name('invoices.public-pay.checkout');
Route::get('/pay/invoice/{token}/sandbox-checkout/{sessionReference}', [InvoicePaymentController::class, 'sandboxCheckoutPage'])
    ->name('invoices.public-pay.sandbox');
Route::post('/pay/invoice/{token}/sandbox-checkout/{sessionReference}', [InvoicePaymentController::class, 'sandboxComplete'])
    ->name('invoices.public-pay.sandbox.complete');
Route::get('/pay/invoice/{token}/callback', [InvoicePaymentController::class, 'publicCallback'])
    ->name('invoices.public-pay.callback');
Route::get('/pay/invoice/{token}/receipt/pdf', [InvoicePaymentController::class, 'publicReceiptPdf'])
    ->name('invoices.public-pay.receipt.pdf');
Route::get('/pay/invoice/{token}/receipt/{payment}/pdf', [InvoicePaymentController::class, 'publicReceiptPdf'])
    ->whereNumber('payment')
    ->name('invoices.public-pay.receipt.payment.pdf');
Route::get('/pay/invoice/{token}/receipt/{payment?}', [InvoicePaymentController::class, 'publicReceipt'])
    ->whereNumber('payment')
    ->name('invoices.public-pay.receipt');

Route::post('/webhooks/workspace-payments/{gatewayId}', [InvoicePaymentController::class, 'webhook'])
    ->whereNumber('gatewayId')
    ->name('workspace-gateways.webhook');

// Workspace Settings -> Payment Gateways (Admin/Owner)
Route::middleware(['auth', 'org', 'org.role:admin'])->group(function () {
    Route::post('/settings/payment-gateways', [WorkspacePaymentGatewayController::class, 'store'])
        ->name('settings.payment-gateways.store');
    Route::patch('/settings/payment-gateways/{gateway}', [WorkspacePaymentGatewayController::class, 'update'])
        ->whereNumber('gateway')
        ->name('settings.payment-gateways.update');
    Route::post('/settings/payment-gateways/{gateway}/test', [WorkspacePaymentGatewayController::class, 'test'])
        ->whereNumber('gateway')
        ->name('settings.payment-gateways.test');
    Route::post('/settings/payment-gateways/{gateway}/default', [WorkspacePaymentGatewayController::class, 'setDefault'])
        ->whereNumber('gateway')
        ->name('settings.payment-gateways.default');
    Route::patch('/settings/payment-gateways/{gateway}/toggle', [WorkspacePaymentGatewayController::class, 'toggle'])
        ->whereNumber('gateway')
        ->name('settings.payment-gateways.toggle');
    Route::delete('/settings/payment-gateways/{gateway}', [WorkspacePaymentGatewayController::class, 'destroy'])
        ->whereNumber('gateway')
        ->name('settings.payment-gateways.destroy');
});

// Workspace Invoice Payment Collection (Member+)
Route::middleware(['auth', 'org', 'org.role:member'])->group(function () {
    Route::post('/invoices/{invoice}/collect-payment', [InvoicePaymentController::class, 'collect'])
        ->whereNumber('invoice')
        ->name('invoices.collect-payment');
    Route::post('/invoices/{invoice}/regenerate-payment-link', [InvoicePaymentController::class, 'regenerateToken'])
        ->whereNumber('invoice')
        ->name('invoices.regenerate-payment-link');
});

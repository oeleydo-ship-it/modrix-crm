<?php

use App\Http\Controllers\BookingController;
use Illuminate\Support\Facades\Route;

// Public Guest Booking Routes (no auth or org middleware)
Route::get('/book/{slug}', [BookingController::class, 'publicShow'])->name('bookings.public.show');
Route::get('/book/{slug}/slots', [BookingController::class, 'publicSlots'])->name('bookings.public.slots');
Route::post('/book/{slug}', [BookingController::class, 'publicBook'])
    ->middleware('throttle:20,1')
    ->name('bookings.public.store');
Route::post('/book/cancel/{token}', [BookingController::class, 'publicCancel'])
    ->middleware('throttle:10,1')
    ->name('bookings.public.cancel');

// Authenticated Workspace Booking Page Management
Route::middleware(['auth', 'org'])->group(function () {
    Route::get('/booking-pages', [BookingController::class, 'index'])->name('booking-pages.index');

    Route::middleware('org.role:member')->group(function () {
        Route::post('/booking-pages', [BookingController::class, 'store'])->name('booking-pages.store');
        Route::put('/booking-pages/{bookingPage}', [BookingController::class, 'update'])
            ->whereNumber('bookingPage')
            ->name('booking-pages.update');
        Route::patch('/booking-pages/{bookingPage}/toggle', [BookingController::class, 'toggle'])
            ->whereNumber('bookingPage')
            ->name('booking-pages.toggle');
        Route::delete('/booking-pages/{bookingPage}', [BookingController::class, 'destroy'])
            ->whereNumber('bookingPage')
            ->name('booking-pages.destroy');
        Route::post('/bookings/{booking}/cancel', [BookingController::class, 'cancelBooking'])
            ->whereNumber('booking')
            ->name('bookings.cancel');
    });
});

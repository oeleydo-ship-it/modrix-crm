<?php

use App\Http\Controllers\CustomFieldController;
use App\Http\Controllers\LeadFormController;
use Illuminate\Support\Facades\Route;

// Public Lead Capture Form Routes (no auth or org middleware)
Route::get('/f/{slug}', [LeadFormController::class, 'publicShow'])->name('forms.public.show');
Route::post('/f/{slug}', [LeadFormController::class, 'publicSubmit'])->name('forms.public.submit');

// Authenticated Organization Routes
Route::middleware(['auth', 'org'])->group(function () {
    Route::get('/lead-forms', [LeadFormController::class, 'index'])->name('lead-forms.index');
    Route::get('/lead-forms/export', [LeadFormController::class, 'export'])->name('lead-forms.export');
    Route::middleware('org.role:member')->group(function () {
        Route::get('/lead-forms/create', [LeadFormController::class, 'create'])->name('lead-forms.create');
        Route::get('/lead-forms/{leadForm}/edit', [LeadFormController::class, 'edit'])->name('lead-forms.edit');
    });
    Route::get('/lead-forms/{leadForm}', [LeadFormController::class, 'show'])->name('lead-forms.show');
    Route::get('/custom-fields', [CustomFieldController::class, 'index'])->name('custom-fields.index');
    Route::get('/custom-fields/values', [CustomFieldController::class, 'values'])->name('custom-fields.values');

    Route::middleware('org.role:member')->group(function () {
        Route::post('/lead-forms', [LeadFormController::class, 'store'])->name('lead-forms.store');
        Route::post('/lead-forms/import', [LeadFormController::class, 'import'])->name('lead-forms.import');
        Route::put('/lead-forms/{leadForm}', [LeadFormController::class, 'update'])->name('lead-forms.update');
        Route::patch('/lead-forms/{leadForm}/toggle', [LeadFormController::class, 'toggle'])->name('lead-forms.toggle');
        Route::delete('/lead-forms/{leadForm}', [LeadFormController::class, 'destroy'])->name('lead-forms.destroy');

        Route::post('/custom-fields/values', [CustomFieldController::class, 'saveValues'])->name('custom-fields.values.save');
    });

    Route::middleware('org.role:admin')->group(function () {
        Route::post('/custom-fields', [CustomFieldController::class, 'store'])->name('custom-fields.store');
        Route::put('/custom-fields/{customField}', [CustomFieldController::class, 'update'])->name('custom-fields.update');
        Route::patch('/custom-fields/{customField}/toggle', [CustomFieldController::class, 'toggle'])->name('custom-fields.toggle');
        Route::post('/custom-fields/reorder', [CustomFieldController::class, 'reorder'])->name('custom-fields.reorder');
        Route::delete('/custom-fields/{customField}', [CustomFieldController::class, 'destroy'])->name('custom-fields.destroy');
    });
});

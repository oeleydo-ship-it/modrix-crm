<?php

use App\Http\Controllers\EmailTemplateController;
use App\Http\Controllers\ImportExportController;
use App\Http\Controllers\ReportController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth', 'org'])->group(function () {
    // Reports & Analytics
    Route::get('/reports', [ReportController::class, 'index'])->name('reports.index');
    Route::get('/reports/export', [ReportController::class, 'export'])->name('reports.export');

    // CSV Export & Import Page (read routes)
    Route::get('/contacts/export.csv', [ImportExportController::class, 'exportContacts'])->name('contacts.export');
    Route::get('/deals/export.csv', [ImportExportController::class, 'exportDeals'])->name('deals.export');
    Route::get('/companies/export.csv', [ImportExportController::class, 'exportCompanies'])->name('companies.export');
    Route::get('/import', [ImportExportController::class, 'index'])->name('import.index');

    // Email Templates (read routes)
    Route::get('/email-templates', [EmailTemplateController::class, 'index'])->name('email-templates.index');

    // Mutations require member+ role
    Route::middleware('org.role:member')->group(function () {
        Route::post('/import/leads', [ImportExportController::class, 'importLeads'])->name('import.leads');
        Route::post('/import/contacts', [ImportExportController::class, 'importContacts'])->name('import.contacts');
        Route::post('/import/companies', [ImportExportController::class, 'importCompanies'])->name('import.companies');

        Route::post('/email-templates', [EmailTemplateController::class, 'store'])->name('email-templates.store');
        Route::put('/email-templates/{emailTemplate}', [EmailTemplateController::class, 'update'])->name('email-templates.update');
        Route::delete('/email-templates/{emailTemplate}', [EmailTemplateController::class, 'destroy'])->name('email-templates.destroy');
        Route::post('/email-templates/ai-improve', [EmailTemplateController::class, 'aiImprove'])->name('email-templates.ai-improve');

        Route::post('/contacts/{contact}/send-email', [EmailTemplateController::class, 'sendEmail'])->name('contacts.send-email');
    });
});

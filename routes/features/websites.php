<?php

use App\Http\Controllers\WebsitePageController;
use Illuminate\Support\Facades\Route;

// Public Landing / Website Page Routes (no auth required)
Route::get('/p/{slug}', [WebsitePageController::class, 'publicShow'])->name('website-pages.public.show');
Route::post('/p/{slug}/submit', [WebsitePageController::class, 'publicSubmit'])->name('website-pages.public.submit');

// Media upload, Media Library & AI Assistant for both Workspace & SuperAdmin Page Builders
Route::middleware(['auth', 'org:platform'])->group(function () {
    Route::post('/website-pages/upload-media', [WebsitePageController::class, 'uploadMedia'])
        ->name('website-pages.upload-media');
    Route::get('/website-pages/media-library', [WebsitePageController::class, 'mediaLibrary'])
        ->name('website-pages.media-library');
    Route::post('/website-pages/import-media/{fileAttachment}', [WebsitePageController::class, 'importWorkspaceMedia'])
        ->whereNumber('fileAttachment')
        ->name('website-pages.import-media');
    Route::post('/website-pages/ai-generate', [WebsitePageController::class, 'aiGenerate'])
        ->name('website-pages.ai-generate');
});

// Authenticated Workspace Routes
Route::middleware(['auth', 'org'])->group(function () {
    Route::middleware(['module:landing_pages', 'plan.feature:landing_pages'])->group(function () {
        Route::get('/landing-pages', [WebsitePageController::class, 'landingPagesIndex'])
            ->name('landing-pages.index');
    });

    Route::middleware(['module:page_builder', 'plan.feature:page_builder'])->group(function () {
        Route::get('/page-builder', [WebsitePageController::class, 'pageBuilderIndex'])
            ->name('page-builder.index');
        Route::get('/page-builder/{websitePage}', [WebsitePageController::class, 'editor'])
            ->whereNumber('websitePage')
            ->name('page-builder.editor');
    });

    Route::middleware('org.role:member')->group(function () {
        Route::post('/website-pages', [WebsitePageController::class, 'store'])
            ->name('website-pages.store');
        Route::put('/website-pages/{websitePage}', [WebsitePageController::class, 'update'])
            ->whereNumber('websitePage')
            ->name('website-pages.update');
        Route::patch('/website-pages/{websitePage}/toggle', [WebsitePageController::class, 'togglePublish'])
            ->whereNumber('websitePage')
            ->name('website-pages.toggle');
        Route::post('/website-pages/{websitePage}/duplicate', [WebsitePageController::class, 'duplicate'])
            ->whereNumber('websitePage')
            ->name('website-pages.duplicate');
        Route::post('/website-pages/{websitePage}/domain', [WebsitePageController::class, 'connectCustomDomain'])
            ->whereNumber('websitePage')
            ->name('website-pages.domain.connect');
        Route::post('/website-pages/{websitePage}/domain/verify', [WebsitePageController::class, 'verifyCustomDomain'])
            ->whereNumber('websitePage')
            ->name('website-pages.domain.verify');
        Route::delete('/website-pages/{websitePage}/domain', [WebsitePageController::class, 'disconnectCustomDomain'])
            ->whereNumber('websitePage')
            ->name('website-pages.domain.disconnect');
        Route::delete('/website-pages/{websitePage}', [WebsitePageController::class, 'destroy'])
            ->whereNumber('websitePage')
            ->name('website-pages.destroy');
    });
});

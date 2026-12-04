<?php

use App\Http\Controllers\AdsManagementController;
use Illuminate\Support\Facades\Route;

// Public website pixel loader, conversion ingestion & ad lead webhooks (no auth)
Route::get('/ads/pixel/{trackingKey}.js', [AdsManagementController::class, 'pixelScript'])
    ->name('ads.pixel');
Route::post('/ads/track/{trackingKey}', [AdsManagementController::class, 'trackEvent'])
    ->name('ads.track');
Route::match(['get', 'post'], '/ads/webhooks/meta', [AdsManagementController::class, 'metaWebhook'])
    ->name('ads.webhooks.meta');
Route::post('/ads/webhooks/google/{trackingKey}', [AdsManagementController::class, 'googleLeadWebhook'])
    ->name('ads.webhooks.google');
Route::get('/ads/creatives/{filename}', [AdsManagementController::class, 'serveCreativeMedia'])
    ->name('ads.creatives.show');

// Authenticated Workspace Ads Management
Route::middleware(['auth', 'org'])->group(function () {
    Route::get('/ads', [AdsManagementController::class, 'index'])->name('ads.index');
    Route::get('/ads/export.csv', [AdsManagementController::class, 'exportCsv'])->name('ads.export');

    Route::middleware('org.role:member')->group(function () {
        // Connected Websites & Pixels
        Route::post('/ads/websites', [AdsManagementController::class, 'storeWebsite'])->name('ads.websites.store');
        Route::put('/ads/websites/{adWebsite}', [AdsManagementController::class, 'updateWebsite'])->name('ads.websites.update');
        Route::delete('/ads/websites/{adWebsite}', [AdsManagementController::class, 'destroyWebsite'])->name('ads.websites.destroy');
        Route::post('/ads/websites/{adWebsite}/verify', [AdsManagementController::class, 'verifyWebsite'])->name('ads.websites.verify');
        Route::post('/ads/websites/{adWebsite}/simulate-event', [AdsManagementController::class, 'simulateWebsiteEvent'])->name('ads.websites.simulate');

        // Ad Accounts (Meta & Google OAuth + Management)
        Route::get('/ads/oauth/{platform}/redirect', [AdsManagementController::class, 'oauthRedirect'])
            ->whereIn('platform', ['meta', 'google'])
            ->name('ads.oauth.redirect');
        Route::get('/ads/oauth/{platform}/callback', [AdsManagementController::class, 'oauthCallback'])
            ->whereIn('platform', ['meta', 'google'])
            ->name('ads.oauth.callback');

        Route::post('/ads/accounts', [AdsManagementController::class, 'storeAccount'])->name('ads.accounts.store');
        Route::put('/ads/accounts/{adAccount}', [AdsManagementController::class, 'updateAccount'])->name('ads.accounts.update');
        Route::delete('/ads/accounts/{adAccount}', [AdsManagementController::class, 'destroyAccount'])->name('ads.accounts.destroy');
        Route::post('/ads/accounts/{adAccount}/sync', [AdsManagementController::class, 'syncAccount'])->name('ads.accounts.sync');

        // Ad Campaigns & AI Ad Copy
        Route::get('/ads/campaigns/create', [AdsManagementController::class, 'createCampaign'])->name('ads.campaigns.create');
        Route::get('/ads/campaigns/{adCampaign}/edit', [AdsManagementController::class, 'editCampaign'])->name('ads.campaigns.edit');
        Route::post('/ads/campaigns', [AdsManagementController::class, 'storeCampaign'])->name('ads.campaigns.store');
        Route::put('/ads/campaigns/{adCampaign}', [AdsManagementController::class, 'updateCampaign'])->name('ads.campaigns.update');
        Route::patch('/ads/campaigns/{adCampaign}/status', [AdsManagementController::class, 'updateCampaignStatus'])->name('ads.campaigns.status');
        Route::post('/ads/campaigns/{adCampaign}/publish', [AdsManagementController::class, 'publishCampaign'])->name('ads.campaigns.publish');
        Route::post('/ads/campaigns/{adCampaign}/duplicate', [AdsManagementController::class, 'duplicateCampaign'])->name('ads.campaigns.duplicate');
        Route::delete('/ads/campaigns/{adCampaign}', [AdsManagementController::class, 'destroyCampaign'])->name('ads.campaigns.destroy');
        Route::post('/ads/generate-copy', [AdsManagementController::class, 'generateCopy'])->name('ads.generate-copy');
        Route::post('/ads/creatives/upload', [AdsManagementController::class, 'uploadCreativeMedia'])->name('ads.creatives.upload');
        Route::post('/ads/audiences/sync', [AdsManagementController::class, 'syncAudience'])->name('ads.audiences.sync');
        Route::post('/ads/events/{adConversionEvent}/replay-capi', [AdsManagementController::class, 'replayCapi'])->name('ads.events.replay-capi');
    });
});

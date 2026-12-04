<?php

use App\Http\Controllers\SmsMarketingController;
use App\Http\Middleware\EnsureEmailVerifiedIfEnabled;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth', 'org', EnsureEmailVerifiedIfEnabled::class, 'plan.feature:sms_marketing'])->group(function () {
    Route::middleware('module:sms_marketing')->group(function () {
        Route::get('/sms-marketing', [SmsMarketingController::class, 'index'])
            ->name('sms-marketing.index');

        Route::middleware('org.role:member')->group(function () {
            Route::post('/sms-marketing/campaigns', [SmsMarketingController::class, 'storeCampaign'])
                ->name('sms-marketing.campaigns.store');
            Route::put('/sms-marketing/campaigns/{campaign}', [SmsMarketingController::class, 'updateCampaign'])
                ->whereNumber('campaign')
                ->name('sms-marketing.campaigns.update');
            Route::post('/sms-marketing/campaigns/{campaign}/send', [SmsMarketingController::class, 'sendCampaign'])
                ->whereNumber('campaign')
                ->name('sms-marketing.campaigns.send');
            Route::delete('/sms-marketing/campaigns/{campaign}', [SmsMarketingController::class, 'destroyCampaign'])
                ->whereNumber('campaign')
                ->name('sms-marketing.campaigns.destroy');
        });
    });

    Route::middleware('org.role:member')->group(function () {
        Route::post('/sms-marketing/quick-send', [SmsMarketingController::class, 'quickSend'])
            ->name('sms-marketing.quick-send');
    });
});

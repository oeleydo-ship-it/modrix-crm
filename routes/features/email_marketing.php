<?php

use App\Http\Controllers\ContactListController;
use App\Http\Controllers\EmailMarketingController;
use Illuminate\Support\Facades\Route;

// Public Email Marketing tracking & unsubscribe endpoints
Route::get('/email-marketing/track/open/{trackingToken}', [EmailMarketingController::class, 'trackOpen'])
    ->name('email-marketing.track.open');
Route::get('/email-marketing/track/click/{trackingToken}', [EmailMarketingController::class, 'trackClick'])
    ->name('email-marketing.track.click');
Route::get('/email-marketing/unsubscribe/{trackingToken}', [EmailMarketingController::class, 'unsubscribe'])
    ->name('email-marketing.unsubscribe');

Route::middleware(['auth', 'org'])->group(function () {
    Route::get('/email-marketing', [EmailMarketingController::class, 'index'])
        ->name('email-marketing.index');
    Route::get('/contact-lists', [EmailMarketingController::class, 'index'])
        ->name('contact-lists.index');
    Route::get('/email-marketing/campaigns/{campaign}', [EmailMarketingController::class, 'showCampaign'])
        ->whereNumber('campaign')
        ->name('email-marketing.campaigns.show');

    Route::middleware('org.role:member')->group(function () {
        // Campaigns
        Route::get('/email-marketing/campaigns/create', [EmailMarketingController::class, 'createCampaign'])
            ->name('email-marketing.campaigns.create');
        Route::get('/email-marketing/campaigns/{campaign}/edit', [EmailMarketingController::class, 'editCampaign'])
            ->whereNumber('campaign')
            ->name('email-marketing.campaigns.edit');
        Route::post('/email-marketing/campaigns', [EmailMarketingController::class, 'storeCampaign'])
            ->name('email-marketing.campaigns.store');
        Route::put('/email-marketing/campaigns/{campaign}', [EmailMarketingController::class, 'updateCampaign'])
            ->whereNumber('campaign')
            ->name('email-marketing.campaigns.update');
        Route::post('/email-marketing/campaigns/{campaign}/send', [EmailMarketingController::class, 'sendCampaign'])
            ->whereNumber('campaign')
            ->name('email-marketing.campaigns.send');
        Route::post('/email-marketing/campaigns/{campaign}/duplicate', [EmailMarketingController::class, 'duplicateCampaign'])
            ->whereNumber('campaign')
            ->name('email-marketing.campaigns.duplicate');
        Route::delete('/email-marketing/campaigns/{campaign}', [EmailMarketingController::class, 'destroyCampaign'])
            ->whereNumber('campaign')
            ->name('email-marketing.campaigns.destroy');
        Route::post('/email-marketing/quick-send', [EmailMarketingController::class, 'quickSend'])
            ->name('email-marketing.quick-send');
        Route::post('/email-marketing/ai-generate', [EmailMarketingController::class, 'aiGenerate'])
            ->name('email-marketing.ai-generate');
        Route::post('/email-marketing/campaigns/test-send', [EmailMarketingController::class, 'testSend'])
            ->name('email-marketing.campaigns.test-send');

        // Contact Groups & Lists
        Route::post('/contact-lists', [ContactListController::class, 'store'])
            ->name('contact-lists.store');
        Route::put('/contact-lists/{contactList}', [ContactListController::class, 'update'])
            ->whereNumber('contactList')
            ->name('contact-lists.update');
        Route::delete('/contact-lists/{contactList}', [ContactListController::class, 'destroy'])
            ->whereNumber('contactList')
            ->name('contact-lists.destroy');
        Route::post('/contact-lists/{contactList}/members', [ContactListController::class, 'addMembers'])
            ->whereNumber('contactList')
            ->name('contact-lists.members.add');
        Route::delete('/contact-lists/{contactList}/members/{contact}', [ContactListController::class, 'removeMember'])
            ->whereNumber('contactList')
            ->whereNumber('contact')
            ->name('contact-lists.members.remove');
        Route::patch('/contact-lists/{contactList}/members/{contact}/toggle', [ContactListController::class, 'toggleSubscription'])
            ->whereNumber('contactList')
            ->whereNumber('contact')
            ->name('contact-lists.members.toggle');
    });
});

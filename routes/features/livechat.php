<?php

use App\Http\Controllers\LiveChatController;
use App\Http\Controllers\LiveChatPublicWidgetController;
use Illuminate\Support\Facades\Route;

// Public Embeddable Website Chat Widget Script & CORS API
Route::get('/chat-widget.js', [LiveChatPublicWidgetController::class, 'widgetScript'])
    ->name('livechat.widget.script');
Route::get('/livechat/demo', [LiveChatPublicWidgetController::class, 'demoPage'])
    ->name('livechat.widget.demo');

Route::prefix('livechat/widget')->name('livechat.widget.')->group(function () {
    Route::options('/{any}', [LiveChatPublicWidgetController::class, 'options'])->where('any', '.*');
    Route::post('/init', [LiveChatPublicWidgetController::class, 'init'])->name('init');
    Route::get('/poll', [LiveChatPublicWidgetController::class, 'poll'])->name('poll');
    Route::post('/identify', [LiveChatPublicWidgetController::class, 'identify'])->name('identify');
    Route::post('/messages', [LiveChatPublicWidgetController::class, 'sendMessage'])->name('messages.store');
    Route::post('/typing', [LiveChatPublicWidgetController::class, 'typing'])->name('typing');
    Route::post('/read', [LiveChatPublicWidgetController::class, 'markRead'])->name('read');
    Route::post('/offline', [LiveChatPublicWidgetController::class, 'submitOffline'])->name('offline');
    Route::post('/handover', [LiveChatPublicWidgetController::class, 'requestHandover'])->name('handover');
    Route::post('/csat', [LiveChatPublicWidgetController::class, 'submitCsat'])->name('csat');
});

// Authenticated CRM Live Chat Workspace, Management & Analytics
Route::middleware(['auth', 'org'])->prefix('livechat')->name('livechat.')->group(function () {
    Route::get('/', [LiveChatController::class, 'dashboard'])->name('dashboard');
    Route::get('/conversations', [LiveChatController::class, 'conversations'])->name('conversations');
    Route::get('/conversations/{conversation}/detail', [LiveChatController::class, 'conversationDetailJson'])
        ->whereNumber('conversation')
        ->name('conversations.detail');
    Route::post('/conversations/{conversation}/messages', [LiveChatController::class, 'sendAgentMessage'])
        ->whereNumber('conversation')
        ->name('conversations.messages.store');
    Route::post('/conversations/{conversation}/typing', [LiveChatController::class, 'agentTyping'])
        ->whereNumber('conversation')
        ->name('conversations.typing');
    Route::post('/conversations/{conversation}/assign', [LiveChatController::class, 'assignConversation'])
        ->whereNumber('conversation')
        ->name('conversations.assign');
    Route::post('/conversations/{conversation}/lifecycle', [LiveChatController::class, 'updateConversationLifecycle'])
        ->whereNumber('conversation')
        ->name('conversations.lifecycle');
    Route::post('/conversations/{conversation}/ai', [LiveChatController::class, 'aiAssistAction'])
        ->whereNumber('conversation')
        ->name('conversations.ai');
    Route::post('/conversations/{conversation}/crm', [LiveChatController::class, 'crmAction'])
        ->whereNumber('conversation')
        ->name('conversations.crm');

    Route::get('/visitors', [LiveChatController::class, 'visitors'])->name('visitors');
    Route::post('/visitors/{visitor}/merge', [LiveChatController::class, 'mergeVisitors'])
        ->whereNumber('visitor')
        ->name('visitors.merge');
    Route::delete('/visitors/{visitor}', [LiveChatController::class, 'destroyVisitorData'])
        ->whereNumber('visitor')
        ->name('visitors.destroy');

    Route::post('/presence', [LiveChatController::class, 'updatePresence'])->name('presence.update');

    Route::get('/canned-responses', [LiveChatController::class, 'cannedResponses'])->name('canned-responses');
    Route::post('/canned-responses', [LiveChatController::class, 'storeCannedResponse'])->name('canned-responses.store');
    Route::put('/canned-responses/{cannedResponse}', [LiveChatController::class, 'updateCannedResponse'])
        ->whereNumber('cannedResponse')
        ->name('canned-responses.update');
    Route::delete('/canned-responses/{cannedResponse}', [LiveChatController::class, 'destroyCannedResponse'])
        ->whereNumber('cannedResponse')
        ->name('canned-responses.destroy');

    Route::get('/knowledge-base', [LiveChatController::class, 'knowledgeBase'])->name('knowledge-base');
    Route::post('/knowledge-base', [LiveChatController::class, 'storeKbArticle'])->name('knowledge-base.store');
    Route::post('/knowledge-base/scan', [LiveChatController::class, 'scanWebsiteForKb'])->name('knowledge-base.scan');
    Route::post('/knowledge-base/{article}/resync', [LiveChatController::class, 'resyncKbArticle'])
        ->whereNumber('article')
        ->name('knowledge-base.resync');
    Route::delete('/knowledge-base/scans/{scan}', [LiveChatController::class, 'destroyKbScan'])
        ->whereNumber('scan')
        ->name('knowledge-base.scans.destroy');
    Route::put('/knowledge-base/{article}', [LiveChatController::class, 'updateKbArticle'])
        ->whereNumber('article')
        ->name('knowledge-base.update');
    Route::delete('/knowledge-base/{article}', [LiveChatController::class, 'destroyKbArticle'])
        ->whereNumber('article')
        ->name('knowledge-base.destroy');

    Route::get('/automations', [LiveChatController::class, 'automations'])->name('automations');
    Route::post('/automations', [LiveChatController::class, 'storeAutomation'])->name('automations.store');
    Route::put('/automations/{automation}', [LiveChatController::class, 'updateAutomation'])
        ->whereNumber('automation')
        ->name('automations.update');
    Route::delete('/automations/{automation}', [LiveChatController::class, 'destroyAutomation'])
        ->whereNumber('automation')
        ->name('automations.destroy');

    Route::get('/reports', [LiveChatController::class, 'reports'])->name('reports');

    Route::get('/settings', [LiveChatController::class, 'settings'])->name('settings');
    Route::post('/settings/websites', [LiveChatController::class, 'storeWebsite'])->name('settings.websites.store');
    Route::put('/settings/websites/{website}', [LiveChatController::class, 'updateWebsite'])
        ->whereNumber('website')
        ->name('settings.websites.update');
    Route::put('/settings/websites/{website}/widget', [LiveChatController::class, 'updateWidgetSettings'])
        ->whereNumber('website')
        ->name('settings.websites.widget');
    Route::put('/settings/websites/{website}/hours', [LiveChatController::class, 'updateBusinessHours'])
        ->whereNumber('website')
        ->name('settings.websites.hours');
    Route::post('/settings/websites/{website}/verify', [LiveChatController::class, 'verifyWebsiteConnection'])
        ->whereNumber('website')
        ->name('settings.websites.verify');
    Route::delete('/settings/websites/{website}', [LiveChatController::class, 'destroyWebsite'])
        ->whereNumber('website')
        ->name('settings.websites.destroy');

    Route::post('/settings/departments', [LiveChatController::class, 'storeDepartment'])->name('settings.departments.store');
    Route::put('/settings/departments/{department}', [LiveChatController::class, 'updateDepartment'])
        ->whereNumber('department')
        ->name('settings.departments.update');
    Route::delete('/settings/departments/{department}', [LiveChatController::class, 'destroyDepartment'])
        ->whereNumber('department')
        ->name('settings.departments.destroy');
});

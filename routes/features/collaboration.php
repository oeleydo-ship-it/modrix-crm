<?php

use App\Http\Controllers\CollaborationController;
use App\Http\Controllers\WhatsAppChatController;
use Illuminate\Support\Facades\Route;

// Public Meta WhatsApp Cloud API webhook endpoints (per-workspace org_id)
Route::get('/webhooks/whatsapp/{org}', [WhatsAppChatController::class, 'verifyWebhook'])
    ->whereNumber('org')
    ->name('webhooks.whatsapp.verify');
Route::post('/webhooks/whatsapp/{org}', [WhatsAppChatController::class, 'receiveWebhook'])
    ->whereNumber('org')
    ->name('webhooks.whatsapp.receive');

Route::middleware(['auth', 'org'])->group(function () {
    Route::get('/chat', [CollaborationController::class, 'index'])->name('chat.index');
    Route::get('/chat/channels/{channel}/messages', [CollaborationController::class, 'messages'])
        ->whereNumber('channel')
        ->name('chat.messages.index');
    Route::post('/chat/channels', [CollaborationController::class, 'storeChannel'])->name('chat.channels.store');
    Route::post('/chat/direct', [CollaborationController::class, 'startDirect'])->name('chat.direct.store');
    Route::post('/chat/channels/{channel}/messages', [CollaborationController::class, 'storeMessage'])
        ->whereNumber('channel')
        ->name('chat.messages.store');
    Route::put('/chat/messages/{message}', [CollaborationController::class, 'updateMessage'])
        ->whereNumber('message')
        ->name('chat.messages.update');
    Route::delete('/chat/messages/{message}', [CollaborationController::class, 'destroyMessage'])
        ->whereNumber('message')
        ->name('chat.messages.destroy');
    Route::post('/chat/messages/{message}/pin', [CollaborationController::class, 'togglePin'])
        ->whereNumber('message')
        ->name('chat.messages.pin');
    Route::post('/chat/messages/{message}/react', [CollaborationController::class, 'toggleReaction'])
        ->whereNumber('message')
        ->name('chat.messages.react');
    Route::post('/chat/channels/{channel}/read', [CollaborationController::class, 'markRead'])
        ->whereNumber('channel')
        ->name('chat.channels.read');
    Route::post('/chat/channels/{channel}/members', [CollaborationController::class, 'addMember'])
        ->whereNumber('channel')
        ->name('chat.members.store');

    // Workspace WhatsApp Client Chat & Number Connection
    Route::post('/chat/whatsapp/account', [WhatsAppChatController::class, 'saveAccount'])
        ->name('chat.whatsapp.account.save');
    Route::post('/chat/whatsapp/conversations', [WhatsAppChatController::class, 'startConversation'])
        ->name('chat.whatsapp.conversations.store');
    Route::post('/chat/whatsapp/conversations/{conversation}/assign', [WhatsAppChatController::class, 'assign'])
        ->whereNumber('conversation')
        ->name('chat.whatsapp.conversations.assign');
    Route::get('/chat/whatsapp/conversations/{conversation}/messages', [WhatsAppChatController::class, 'messages'])
        ->whereNumber('conversation')
        ->name('chat.whatsapp.messages.index');
    Route::post('/chat/whatsapp/conversations/{conversation}/messages', [WhatsAppChatController::class, 'sendMessage'])
        ->whereNumber('conversation')
        ->name('chat.whatsapp.messages.store');
    Route::get('/chat/whatsapp/conversations/{conversation}/followups', [WhatsAppChatController::class, 'followups'])
        ->whereNumber('conversation')
        ->name('chat.whatsapp.followups.index');
    Route::post('/chat/whatsapp/conversations/{conversation}/followups', [WhatsAppChatController::class, 'storeFollowup'])
        ->whereNumber('conversation')
        ->name('chat.whatsapp.followups.store');
    Route::post('/chat/whatsapp/followups/{followup}/send-now', [WhatsAppChatController::class, 'sendFollowupNow'])
        ->whereNumber('followup')
        ->name('chat.whatsapp.followups.sendNow');
    Route::delete('/chat/whatsapp/followups/{followup}', [WhatsAppChatController::class, 'destroyFollowup'])
        ->whereNumber('followup')
        ->name('chat.whatsapp.followups.destroy');
});

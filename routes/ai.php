<?php

use App\Http\Controllers\AiController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth', 'org'])->group(function () {
    Route::get('/ai/insights', [AiController::class, 'insights'])->name('ai.insights');
    Route::get('/ai/radar', [AiController::class, 'radar'])->name('ai.radar');
    Route::get('/ai/conversations', [AiController::class, 'conversations'])->name('ai.conversations');

    Route::middleware('org.role:member')->group(function () {
        Route::post('/ai/insights/scan', [AiController::class, 'scanInsights'])->name('ai.insights.scan');
        Route::patch('/ai/insights/{insight}/dismiss', [AiController::class, 'dismissInsight'])->name('ai.insights.dismiss');
        Route::post('/ai/chat', [AiController::class, 'chat'])->name('ai.chat');
        Route::post('/ai/execute-action', [AiController::class, 'executeAction'])->name('ai.execute-action');
        Route::post('/ai/deals/{deal}/score', [AiController::class, 'scoreDeal'])->name('ai.deals.score');
        Route::post('/ai/projects/{project}/generate-tasks', [AiController::class, 'generateProjectTasks'])->name('ai.projects.generate-tasks');
    });
});

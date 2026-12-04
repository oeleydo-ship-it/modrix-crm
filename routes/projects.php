<?php

use App\Http\Controllers\MilestoneController;
use App\Http\Controllers\ProjectController;
use App\Http\Controllers\TaskController;
use App\Http\Controllers\TimeEntryController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth', 'org'])->group(function () {
    Route::get('/projects', [ProjectController::class, 'index'])->name('projects.index');
    Route::get('/projects/{project}', [ProjectController::class, 'show'])->name('projects.show');

    Route::get('/tasks', [TaskController::class, 'index'])->name('tasks.index');
    Route::get('/tasks/{task}/workspace', [TaskController::class, 'workspace'])
        ->whereNumber('task')
        ->name('tasks.workspace');

    Route::middleware('org.role:member')->group(function () {
        Route::post('/projects', [ProjectController::class, 'store'])->name('projects.store');
        Route::put('/projects/{project}', [ProjectController::class, 'update'])->name('projects.update');
        Route::delete('/projects/{project}', [ProjectController::class, 'destroy'])->name('projects.destroy');

        Route::post('/projects/{project}/discussions', [ProjectController::class, 'storeDiscussion'])
            ->whereNumber('project')
            ->name('projects.discussions.store');
        Route::patch('/projects/{project}/discussions/{discussion}', [ProjectController::class, 'updateDiscussion'])
            ->whereNumber('project')
            ->whereNumber('discussion')
            ->name('projects.discussions.update');
        Route::delete('/projects/{project}/discussions/{discussion}', [ProjectController::class, 'destroyDiscussion'])
            ->whereNumber('project')
            ->whereNumber('discussion')
            ->name('projects.discussions.destroy');

        Route::post('/projects/{project}/milestones', [MilestoneController::class, 'store'])->name('milestones.store');
        Route::patch('/milestones/{milestone}', [MilestoneController::class, 'update'])->name('milestones.update');
        Route::delete('/milestones/{milestone}', [MilestoneController::class, 'destroy'])->name('milestones.destroy');

        Route::post('/projects/{project}/tasks', [TaskController::class, 'store'])->name('tasks.store');
        Route::post('/tasks/bulk', [TaskController::class, 'bulk'])->name('tasks.bulk');
        Route::put('/tasks/{task}', [TaskController::class, 'update'])->name('tasks.update');
        Route::patch('/tasks/{task}/status', [TaskController::class, 'updateStatus'])->name('tasks.status');
        Route::post('/tasks/{task}/transition', [TaskController::class, 'transitionStage'])
            ->whereNumber('task')
            ->name('tasks.transition');
        Route::post('/tasks/{task}/files', [TaskController::class, 'uploadFiles'])
            ->whereNumber('task')
            ->name('tasks.files.store');
        Route::delete('/tasks/{task}/files/{file}', [TaskController::class, 'deleteFile'])
            ->whereNumber('task')
            ->whereNumber('file')
            ->name('tasks.files.destroy');
        Route::delete('/tasks/{task}', [TaskController::class, 'destroy'])->name('tasks.destroy');

        Route::post('/tasks/{task}/comments', [TaskController::class, 'storeComment'])->name('tasks.comments.store');
        Route::delete('/task-comments/{comment}', [TaskController::class, 'destroyComment'])->name('task-comments.destroy');

        Route::post('/projects/{project}/time-entries', [TimeEntryController::class, 'store'])->name('time-entries.store');
        Route::delete('/time-entries/{timeEntry}', [TimeEntryController::class, 'destroy'])->name('time-entries.destroy');
    });
});

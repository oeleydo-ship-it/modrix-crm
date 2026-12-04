<?php

namespace App\Http\Controllers;

use App\Models\Project;
use App\Models\Task;
use App\Models\TimeEntry;
use App\Services\AuditService;
use App\Support\TenantContext;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;

class TimeEntryController extends Controller
{
    public function __construct(
        private readonly AuditService $audit,
    ) {}

    public function store(Request $request, Project $project): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $request->validate([
            'task_id' => [
                'nullable',
                'integer',
                Rule::exists('tasks', 'id')->where('org_id', $orgId)->where('project_id', $project->id),
            ],
            'hours' => ['required', 'numeric', 'min:0.01', 'max:500'],
            'note' => ['nullable', 'string', 'max:1000'],
            'logged_at' => ['nullable', 'date'],
        ]);

        $entry = $project->timeEntries()->create([
            'org_id' => $orgId,
            'task_id' => $validated['task_id'] ?? null,
            'user_id' => $request->user()?->id,
            'hours' => $validated['hours'],
            'note' => $validated['note'] ?? null,
            'logged_at' => isset($validated['logged_at'])
                ? Carbon::parse($validated['logged_at'])
                : now(),
        ]);

        if ($entry->task_id !== null) {
            $this->recalculateTaskLoggedHours($entry->task_id);
        }

        $this->audit->record('time_entry.created', 'time_entry', $entry->id, [
            'project_id' => $project->id,
            'task_id' => $entry->task_id,
            'hours' => (float) $entry->hours,
        ]);

        return redirect()->back()->with('success', 'Time entry logged.');
    }

    public function destroy(TimeEntry $timeEntry): RedirectResponse
    {
        $id = $timeEntry->id;
        $taskId = $timeEntry->task_id;
        $projectId = $timeEntry->project_id;

        $timeEntry->delete();

        if ($taskId !== null) {
            $this->recalculateTaskLoggedHours($taskId);
        }

        $this->audit->record('time_entry.deleted', 'time_entry', $id, [
            'project_id' => $projectId,
            'task_id' => $taskId,
        ]);

        return redirect()->back()->with('success', 'Time entry removed.');
    }

    private function recalculateTaskLoggedHours(int $taskId): void
    {
        $task = Task::query()->find($taskId);
        if (! $task) {
            return;
        }

        $sum = (float) TimeEntry::query()
            ->where('task_id', $taskId)
            ->sum('hours');

        $task->update(['logged_hours' => $sum]);
    }
}

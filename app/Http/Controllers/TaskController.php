<?php

namespace App\Http\Controllers;

use App\Models\Project;
use App\Models\Task;
use App\Models\TaskComment;
use App\Services\AuditService;
use App\Services\NotificationService;
use App\Services\WebhookService;
use App\Support\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class TaskController extends Controller
{
    public function __construct(
        private readonly AuditService $audit,
        private readonly WebhookService $webhooks,
        private readonly NotificationService $notifications,
    ) {}

    public function index(Request $request): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $search = trim((string) $request->string('search'));
        $status = (string) $request->string('status');
        $priority = (string) $request->string('priority');
        $projectId = $request->integer('project_id') ?: null;
        $assigneeId = $request->integer('assignee_id') ?: null;
        $mine = $request->boolean('mine');

        $tasks = Task::query()
            ->with([
                'project:id,name,status,priority',
                'milestone:id,title,due_date,completed',
                'assignee:id,name,email,avatar_color,title',
                'parentTask:id,title',
                'subtasks' => fn ($q) => $q->with('assignee:id,name,email,avatar_color')->orderBy('position')->orderBy('id'),
            ])
            ->when($search !== '', function ($q) use ($search) {
                $q->where(function ($sub) use ($search) {
                    $sub->where('title', 'like', "%{$search}%")
                        ->orWhere('description', 'like', "%{$search}%");
                });
            })
            ->when($status !== '', fn ($q) => $q->where('status', $status))
            ->when($priority !== '', fn ($q) => $q->where('priority', $priority))
            ->when($projectId !== null, fn ($q) => $q->where('project_id', $projectId))
            ->when($assigneeId !== null, fn ($q) => $q->where('assignee_id', $assigneeId))
            ->when($mine && $request->user(), fn ($q) => $q->where('assignee_id', $request->user()->id))
            ->orderByRaw("CASE status WHEN 'done' THEN 1 ELSE 0 END")
            ->orderBy('due_date')
            ->orderBy('position')
            ->orderByDesc('id')
            ->get();

        $projects = Project::query()->orderBy('name')->get(['id', 'name', 'status']);
        $members = $org->users()->orderBy('users.name')->get([
            'users.id',
            'users.name',
            'users.email',
            'users.avatar_color',
            'users.title',
        ]);

        return Inertia::render('Tasks/Index', [
            'tasks' => $tasks,
            'projects' => $projects,
            'members' => $members,
            'filters' => [
                'search' => $search,
                'status' => $status,
                'priority' => $priority,
                'project_id' => $projectId,
                'assignee_id' => $assigneeId,
                'mine' => $mine,
            ],
        ]);
    }

    public function store(Request $request, Project $project): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'milestone_id' => [
                'nullable',
                'integer',
                Rule::exists('milestones', 'id')->where('org_id', $orgId)->where('project_id', $project->id),
            ],
            'parent_task_id' => [
                'nullable',
                'integer',
                Rule::exists('tasks', 'id')->where('org_id', $orgId)->where('project_id', $project->id),
            ],
            'assignee_id' => [
                'nullable',
                'integer',
                Rule::exists('organization_user', 'user_id')->where('org_id', $orgId),
            ],
            'status' => ['nullable', 'in:backlog,todo,in_progress,review,done'],
            'priority' => ['nullable', 'in:low,medium,high,urgent'],
            'due_date' => ['nullable', 'date'],
            'estimated_hours' => ['nullable', 'numeric', 'min:0'],
            'tags' => ['nullable', 'array'],
            'tags.*' => ['string', 'max:50'],
            'position' => ['nullable', 'integer', 'min:0'],
        ]);

        $nextPosition = $validated['position']
            ?? ((int) ($project->tasks()->max('position') ?? 0) + 1);

        $task = $project->tasks()->create([
            ...$validated,
            'org_id' => $orgId,
            'status' => $validated['status'] ?? 'todo',
            'priority' => $validated['priority'] ?? 'medium',
            'estimated_hours' => $validated['estimated_hours'] ?? 0,
            'logged_hours' => 0,
            'position' => $nextPosition,
        ]);

        $this->audit->record('task.created', 'task', $task->id, [
            'project_id' => $project->id,
            'title' => $task->title,
            'parent_task_id' => $task->parent_task_id,
        ]);

        $this->webhooks->dispatch('task.created', $task->toArray());

        if ($task->status === 'done') {
            $this->webhooks->dispatch('task.completed', $task->toArray());
        }

        if ($task->assignee_id && $task->assignee_id !== $request->user()?->id) {
            $this->notifications->notify(
                $task->assignee_id,
                'task.assigned',
                "Task assigned: {$task->title}",
                "Project: {$project->name}",
                "/projects/{$project->id}?task={$task->id}",
                $orgId,
            );
        }

        return redirect()->back()->with('success', "Task '{$task->title}' created.");
    }

    public function update(Request $request, Task $task): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $request->validate([
            'title' => ['sometimes', 'required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'milestone_id' => [
                'nullable',
                'integer',
                Rule::exists('milestones', 'id')->where('org_id', $orgId)->where('project_id', $task->project_id),
            ],
            'parent_task_id' => [
                'nullable',
                'integer',
                Rule::notIn([$task->id]),
                Rule::exists('tasks', 'id')->where('org_id', $orgId)->where('project_id', $task->project_id),
            ],
            'assignee_id' => [
                'nullable',
                'integer',
                Rule::exists('organization_user', 'user_id')->where('org_id', $orgId),
            ],
            'status' => ['sometimes', 'in:backlog,todo,in_progress,review,done'],
            'priority' => ['sometimes', 'in:low,medium,high,urgent'],
            'due_date' => ['nullable', 'date'],
            'estimated_hours' => ['nullable', 'numeric', 'min:0'],
            'tags' => ['nullable', 'array'],
            'tags.*' => ['string', 'max:50'],
            'position' => ['nullable', 'integer', 'min:0'],
        ]);

        $previousStatus = $task->status;
        $previousAssigneeId = $task->assignee_id;
        $task->update($validated);

        $this->audit->record('task.updated', 'task', $task->id, [
            'project_id' => $task->project_id,
            'title' => $task->title,
            'status' => $task->status,
        ]);

        if ($previousStatus !== 'done' && $task->status === 'done') {
            $this->webhooks->dispatch('task.completed', $task->toArray());
        }

        if ($task->assignee_id && $task->assignee_id !== $previousAssigneeId && $task->assignee_id !== $request->user()?->id) {
            $this->notifications->notify(
                $task->assignee_id,
                'task.assigned',
                "Task assigned: {$task->title}",
                null,
                $task->project_id ? "/projects/{$task->project_id}?task={$task->id}" : '/tasks',
                $orgId,
            );
        }

        return redirect()->back()->with('success', "Task '{$task->title}' updated.");
    }

    public function updateStatus(Request $request, Task $task): RedirectResponse|JsonResponse
    {
        $validated = $request->validate([
            'status' => ['required', 'in:backlog,todo,in_progress,review,done'],
            'position' => ['nullable', 'integer', 'min:0'],
        ]);

        $previousStatus = $task->status;

        $updateData = ['status' => $validated['status']];
        if (array_key_exists('position', $validated) && $validated['position'] !== null) {
            $updateData['position'] = $validated['position'];
        }

        $task->update($updateData);

        $this->audit->record('task.status_changed', 'task', $task->id, [
            'project_id' => $task->project_id,
            'from' => $previousStatus,
            'to' => $task->status,
        ]);

        if ($task->status === 'done' && $previousStatus !== 'done') {
            $this->webhooks->dispatch('task.completed', $task->toArray());
        }

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json(['task' => $task->fresh()]);
        }

        return redirect()->back()->with('success', 'Task status updated.');
    }

    public function destroy(Task $task): RedirectResponse
    {
        $id = $task->id;
        $title = $task->title;

        $task->delete();

        $this->audit->record('task.deleted', 'task', $id, [
            'title' => $title,
        ]);

        return redirect()->back()->with('success', "Task '{$title}' deleted.");
    }

    public function storeComment(Request $request, Task $task): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $request->validate([
            'body' => ['required', 'string', 'max:5000'],
        ]);

        $comment = $task->comments()->create([
            'org_id' => $orgId,
            'author_id' => $request->user()?->id,
            'body' => $validated['body'],
        ]);

        $this->audit->record('task_comment.created', 'task_comment', $comment->id, [
            'task_id' => $task->id,
        ]);

        $this->notifyTaskComment($task, $validated['body'], $request->user()?->id, $orgId);

        return redirect()->back()->with('success', 'Comment posted.');
    }

    private function notifyTaskComment(Task $task, string $body, ?int $authorId, int $orgId): void
    {
        $url = $task->project_id ? "/projects/{$task->project_id}?task={$task->id}" : '/tasks';
        $excerpt = mb_strimwidth(trim($body), 0, 120, '...');
        $notifiedIds = [];

        if ($org = TenantContext::organization()) {
            $members = $org->users()->get(['users.id', 'users.name', 'users.email']);
            foreach ($members as $member) {
                if ($member->id === $authorId) {
                    continue;
                }
                $firstName = strtok(trim($member->name), ' ') ?: $member->name;
                $emailLocal = strstr($member->email, '@', true) ?: '';
                $mentioned = preg_match('/@'.preg_quote($member->name, '/').'\b/i', $body)
                    || preg_match('/@'.preg_quote($firstName, '/').'\b/i', $body)
                    || ($emailLocal !== '' && preg_match('/@'.preg_quote($emailLocal, '/').'\b/i', $body));

                if ($mentioned) {
                    $this->notifications->notify($member->id, 'task.mentioned', "Mentioned in task: {$task->title}", $excerpt, $url, $orgId);
                    $notifiedIds[] = $member->id;
                }
            }
        }

        $task->loadMissing('project:id,owner_id');
        foreach (array_unique(array_filter([$task->assignee_id, $task->project?->owner_id])) as $recipientId) {
            if ($recipientId === $authorId || in_array($recipientId, $notifiedIds, true)) {
                continue;
            }
            $this->notifications->notify($recipientId, 'task.commented', "New comment on: {$task->title}", $excerpt, $url, $orgId);
        }
    }

    public function destroyComment(TaskComment $comment): RedirectResponse
    {
        $id = $comment->id;
        $taskId = $comment->task_id;

        $comment->delete();

        $this->audit->record('task_comment.deleted', 'task_comment', $id, [
            'task_id' => $taskId,
        ]);

        return redirect()->back()->with('success', 'Comment deleted.');
    }
}

<?php

namespace App\Http\Controllers;

use App\Models\Activity;
use App\Models\AuditLog;
use App\Models\FileAttachment;
use App\Models\Project;
use App\Models\Task;
use App\Models\TaskComment;
use App\Models\User;
use App\Services\AuditService;
use App\Services\NotificationService;
use App\Services\WebhookService;
use App\Support\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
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

        $org = TenantContext::organization();
        if ($org && ! $org->hasPlanFeature('tasks')) {
            return redirect()->back()->with('error', 'Tasks module is not enabled on your current plan. Upgrade your workspace plan in Settings.');
        }
        if ($org && ! $org->withinQuota('tasks_limit', $org->tasks()->count())) {
            $limit = $org->planQuotaLimit('tasks_limit');

            return redirect()->back()->with('error', "Task quota reached ({$limit} tasks on your current plan). Upgrade your workspace plan to create more tasks.");
        }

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
            'is_billable' => ['sometimes', 'boolean'],
            'hourly_rate' => ['nullable', 'numeric', 'min:0'],
            'fixed_amount' => ['nullable', 'numeric', 'min:0'],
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
            'is_billable' => $validated['is_billable'] ?? true,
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
            'is_billable' => ['sometimes', 'boolean'],
            'hourly_rate' => ['nullable', 'numeric', 'min:0'],
            'fixed_amount' => ['nullable', 'numeric', 'min:0'],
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

    public function workspace(Task $task): JsonResponse
    {
        return response()->json($this->buildTaskWorkspacePayload($task));
    }

    public function uploadFiles(Request $request, Task $task): JsonResponse|RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $request->validate([
            'files' => ['required', 'array', 'min:1'],
            'files.*' => ['file', 'max:51200'],
            'description' => ['nullable', 'string', 'max:500'],
            'visible_to_client' => ['nullable', 'boolean'],
            'comment' => ['nullable', 'string', 'max:2000'],
        ]);

        $uploadedNames = $this->storeUploadedTaskFiles(
            $request,
            $task,
            (int) $orgId,
            $validated['description'] ?? null,
            (bool) ($validated['visible_to_client'] ?? false)
        );

        $noteText = trim((string) ($validated['comment'] ?? ''));
        if ($noteText !== '' || count($uploadedNames) > 0) {
            $fileSummary = '📎 Uploaded '.count($uploadedNames).' file(s): '.implode(', ', $uploadedNames);
            $fullComment = $noteText !== '' ? "{$noteText}\n\n{$fileSummary}" : $fileSummary;

            $task->comments()->create([
                'org_id' => $orgId,
                'author_id' => $request->user()?->id,
                'body' => $fullComment,
            ]);
        }

        $task->touch();

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                ...$this->buildTaskWorkspacePayload($task->fresh()),
                'message' => 'Uploaded '.count($uploadedNames).' file(s) to task.',
            ]);
        }

        return redirect()->back()->with('success', 'Uploaded '.count($uploadedNames).' file(s) to task.');
    }

    public function deleteFile(Request $request, Task $task, FileAttachment $file): JsonResponse|RedirectResponse
    {
        abort_unless(
            $file->attachable_type === 'task' && (int) $file->attachable_id === (int) $task->id,
            404
        );

        if ($file->stored_path && Storage::disk('local')->exists($file->stored_path)) {
            Storage::disk('local')->delete($file->stored_path);
        }

        $name = $file->original_name;
        $id = $file->id;
        $file->delete();

        $this->audit->record('file.deleted', 'file_attachment', $id, [
            'task_id' => $task->id,
            'original_name' => $name,
        ]);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                ...$this->buildTaskWorkspacePayload($task->fresh()),
                'message' => "Deleted \"{$name}\".",
            ]);
        }

        return redirect()->back()->with('success', "Deleted \"{$name}\".");
    }

    public function transitionStage(Request $request, Task $task): JsonResponse|RedirectResponse
    {
        return $this->updateStatus($request, $task);
    }

    public function updateStatus(Request $request, Task $task): RedirectResponse|JsonResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $request->validate([
            'status' => ['required', 'in:backlog,todo,in_progress,review,done'],
            'display_status' => ['nullable', 'string', 'max:40'],
            'position' => ['nullable', 'integer', 'min:0'],
            'reason' => ['nullable', 'string', 'max:3000'],
            'reviewer_id' => [
                'nullable',
                'integer',
                Rule::exists('organization_user', 'user_id')->where('org_id', $orgId),
            ],
            'files' => ['nullable', 'array'],
            'files.*' => ['file', 'max:51200'],
        ]);

        $previousStatus = $task->status;
        $newStatus = $validated['status'];
        $displayStatus = trim((string) ($validated['display_status'] ?? $newStatus));
        $reason = trim((string) ($validated['reason'] ?? ''));

        $gatedDisplayStatuses = ['review', 'testing', 'client_review', 'done', 'blocked'];
        $isReviewOrDoneTransition = (
            in_array($displayStatus, $gatedDisplayStatuses, true)
            || in_array($newStatus, ['review', 'done'], true)
            || ($previousStatus === 'review' && $newStatus === 'in_progress')
        ) && ! $task->parent_task_id;

        if ($isReviewOrDoneTransition && ($newStatus !== $previousStatus || in_array($displayStatus, $gatedDisplayStatuses, true))) {
            if ($reason === '' && $request->has('enforce_gate')) {
                throw ValidationException::withMessages([
                    'reason' => 'Please explain why this task is moving to review / next stage (summary of work, acceptance notes, or feedback).',
                ]);
            }
        }

        $uploadedNames = $this->storeUploadedTaskFiles($request, $task, (int) $orgId, 'Stage deliverable / review attachment', false);

        $updateData = ['status' => $newStatus];
        if (array_key_exists('position', $validated) && $validated['position'] !== null) {
            $updateData['position'] = $validated['position'];
        }

        $reviewer = ! empty($validated['reviewer_id'])
            ? User::query()->find((int) $validated['reviewer_id'])
            : null;

        $task->update($updateData);

        $stageLabel = match ($displayStatus) {
            'review' => 'Review',
            'testing' => 'QA Testing',
            'client_review' => 'Client Review',
            'done' => 'Done / Approved',
            'blocked' => 'Blocked',
            'in_progress' => 'In Progress',
            'todo' => 'To Do',
            'planned' => 'Planned',
            'cancelled' => 'Cancelled',
            default => ucfirst(str_replace('_', ' ', $displayStatus)),
        };

        if ($reason !== '' || count($uploadedNames) > 0 || $reviewer) {
            $prefixIcon = match ($displayStatus) {
                'review', 'testing', 'client_review' => '🔍 Submitted for '.$stageLabel,
                'done' => '✅ Approved & Marked Done',
                'blocked' => '⛔ Marked Blocked',
                'in_progress' => $previousStatus === 'review' ? '↩️ Changes Requested (Returned to In Progress)' : '▶️ Moved to In Progress',
                default => '📋 Moved to '.$stageLabel,
            };

            $lines = [$prefixIcon];
            if ($reviewer) {
                $lines[] = "Reviewer: @{$reviewer->name}";
            }
            if ($reason !== '') {
                $lines[] = "Why / Review Notes: {$reason}";
            }
            if (count($uploadedNames) > 0) {
                $lines[] = '📎 Attached Deliverables: '.implode(', ', $uploadedNames);
            }

            $commentBody = implode("\n", $lines);
            $task->comments()->create([
                'org_id' => $orgId,
                'author_id' => $request->user()?->id,
                'body' => $commentBody,
            ]);

            $this->notifyTaskComment($task, $commentBody, $request->user()?->id, (int) $orgId);

            if ($reviewer && $reviewer->id !== $request->user()?->id) {
                $url = $task->project_id ? "/projects/{$task->project_id}?task={$task->id}" : '/tasks';
                $this->notifications->notify(
                    $reviewer->id,
                    'task.review_requested',
                    "Review requested ({$stageLabel}): {$task->title}",
                    $reason ?: 'Please review this task and attached deliverables.',
                    $url,
                    (int) $orgId
                );
            }

            if ($task->project_id && in_array($displayStatus, ['review', 'testing', 'client_review', 'done', 'blocked'], true)) {
                Activity::create([
                    'org_id' => $orgId,
                    'actor_id' => $request->user()?->id,
                    'project_id' => $task->project_id,
                    'type' => 'note',
                    'subject' => "{$task->title} → {$stageLabel}",
                    'body' => $reason ?: null,
                ]);
            }
        }

        $this->audit->record('task.status_changed', 'task', $task->id, [
            'project_id' => $task->project_id,
            'from' => $previousStatus,
            'to' => $task->status,
            'display_status' => $displayStatus,
            'reason' => $reason !== '' ? $reason : null,
            'reviewer_id' => $reviewer?->id,
            'reviewer_name' => $reviewer?->name,
            'attached_files' => $uploadedNames,
        ]);

        if ($task->status === 'done' && $previousStatus !== 'done') {
            $this->webhooks->dispatch('task.completed', $task->toArray());
        }

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                ...$this->buildTaskWorkspacePayload($task->fresh()),
                'message' => "Task moved to {$stageLabel}.",
            ]);
        }

        return redirect()->back()->with('success', "Task moved to {$stageLabel}.");
    }

    public function bulk(Request $request): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $request->validate([
            'task_ids' => ['required', 'array', 'min:1'],
            'task_ids.*' => ['integer'],
            'action' => ['required', 'in:assign,status,priority,archive'],
            'assignee_id' => [
                'nullable',
                'integer',
                Rule::exists('organization_user', 'user_id')->where('org_id', $orgId),
            ],
            'status' => ['nullable', 'in:backlog,todo,in_progress,review,done'],
            'priority' => ['nullable', 'in:low,medium,high,urgent'],
        ]);

        $tasks = Task::query()->whereIn('id', $validated['task_ids'])->get();
        if ($tasks->isEmpty()) {
            return redirect()->back();
        }

        $action = $validated['action'];
        $updates = match ($action) {
            'assign' => ['assignee_id' => $validated['assignee_id'] ?? null],
            'status' => ['status' => $validated['status'] ?? 'todo'],
            'priority' => ['priority' => $validated['priority'] ?? 'medium'],
            'archive' => ['status' => 'done'],
        };

        Task::query()->whereIn('id', $tasks->pluck('id'))->update($updates);

        $this->audit->record('task.bulk_updated', 'task', $tasks->first()->id, [
            'action' => $action,
            'count' => $tasks->count(),
            'task_ids' => $tasks->pluck('id')->all(),
        ]);

        return redirect()->back()->with('success', "Updated {$tasks->count()} tasks.");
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

    public function storeComment(Request $request, Task $task): RedirectResponse|JsonResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $request->validate([
            'body' => ['nullable', 'string', 'max:5000'],
            'files' => ['nullable', 'array'],
            'files.*' => ['file', 'max:51200'],
        ]);

        $body = trim((string) ($validated['body'] ?? ''));
        $uploadedNames = $this->storeUploadedTaskFiles($request, $task, (int) $orgId, 'Task comment attachment', false);

        if ($body === '' && count($uploadedNames) === 0) {
            throw ValidationException::withMessages([
                'body' => 'Please enter a comment or attach at least one file.',
            ]);
        }

        $finalBody = $body;
        if (count($uploadedNames) > 0) {
            $attachLine = '📎 Attached: '.implode(', ', $uploadedNames);
            $finalBody = $finalBody !== '' ? "{$finalBody}\n\n{$attachLine}" : $attachLine;
        }

        $comment = $task->comments()->create([
            'org_id' => $orgId,
            'author_id' => $request->user()?->id,
            'body' => $finalBody,
        ]);

        $this->audit->record('task_comment.created', 'task_comment', $comment->id, [
            'task_id' => $task->id,
            'attached_files' => $uploadedNames,
        ]);

        $this->notifyTaskComment($task, $finalBody, $request->user()?->id, (int) $orgId);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                ...$this->buildTaskWorkspacePayload($task->fresh()),
                'message' => 'Comment posted.',
            ]);
        }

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

    public function destroyComment(Request $request, TaskComment $comment): RedirectResponse|JsonResponse
    {
        $id = $comment->id;
        $taskId = $comment->task_id;
        $task = Task::query()->find($taskId);

        $comment->delete();

        $this->audit->record('task_comment.deleted', 'task_comment', $id, [
            'task_id' => $taskId,
        ]);

        if ($request->expectsJson() && ! $request->header('X-Inertia') && $task) {
            return response()->json([
                ...$this->buildTaskWorkspacePayload($task->fresh()),
                'message' => 'Comment deleted.',
            ]);
        }

        return redirect()->back()->with('success', 'Comment deleted.');
    }

    /**
     * @return list<string>
     */
    private function storeUploadedTaskFiles(
        Request $request,
        Task $task,
        int $orgId,
        ?string $description = null,
        bool $visibleToClient = false
    ): array {
        /** @var array<int, UploadedFile> $uploadedFiles */
        $uploadedFiles = [];
        if ($request->hasFile('file')) {
            $single = $request->file('file');
            if ($single instanceof UploadedFile) {
                $uploadedFiles[] = $single;
            }
        }
        if ($request->hasFile('files')) {
            foreach ((array) $request->file('files') as $f) {
                if ($f instanceof UploadedFile) {
                    $uploadedFiles[] = $f;
                }
            }
        }

        $names = [];
        foreach ($uploadedFiles as $uploadedFile) {
            $storedPath = Storage::disk('local')->putFile("org_{$orgId}/attachments", $uploadedFile);
            $mimeType = $uploadedFile->getClientMimeType() ?: $uploadedFile->getMimeType();
            $originalName = $uploadedFile->getClientOriginalName();
            $category = FileAttachment::detectCategory($mimeType, $originalName, 'task');

            $attachment = FileAttachment::create([
                'org_id' => $orgId,
                'attachable_type' => 'task',
                'attachable_id' => $task->id,
                'uploaded_by' => $request->user()?->id,
                'original_name' => $originalName,
                'stored_path' => $storedPath,
                'mime_type' => $mimeType,
                'category' => $category,
                'folder' => 'Project Tasks',
                'size_bytes' => (int) ($uploadedFile->getSize() ?? 0),
                'visible_to_client' => $visibleToClient,
                'description' => $description,
            ]);

            $names[] = $attachment->original_name;

            $this->audit->record('file.uploaded', 'file_attachment', $attachment->id, [
                'attachable_type' => 'task',
                'attachable_id' => $task->id,
                'original_name' => $attachment->original_name,
            ]);
        }

        return $names;
    }

    /**
     * @return array<string, mixed>
     */
    private function buildTaskWorkspacePayload(Task $task): array
    {
        $task->load([
            'assignee:id,name,email,avatar_color,title',
            'milestone:id,title,due_date,completed',
            'subtasks' => fn ($sq) => $sq
                ->with('assignee:id,name,email,avatar_color,title')
                ->orderBy('position')
                ->orderBy('id'),
            'comments' => fn ($cq) => $cq
                ->with('author:id,name,email,avatar_color,title')
                ->latest('id'),
            'timeEntries' => fn ($tq) => $tq
                ->with('user:id,name,email,avatar_color')
                ->latest('logged_at'),
            'files' => fn ($fq) => $fq
                ->with('uploader:id,name,email,avatar_color')
                ->latest('id'),
        ]);

        $files = $task->files->map(fn (FileAttachment $file) => [
            ...$file->toArray(),
            'preview_url' => "/files/{$file->id}/preview",
            'download_url' => "/files/{$file->id}/download",
        ])->values();

        $reviewHistory = AuditLog::query()
            ->where('resource_type', 'task')
            ->where('resource_id', $task->id)
            ->where('action', 'task.status_changed')
            ->with('actor:id,name,email,avatar_color')
            ->latest('id')
            ->limit(30)
            ->get()
            ->map(function (AuditLog $log) {
                $meta = is_array($log->metadata) ? $log->metadata : [];

                return [
                    'id' => $log->id,
                    'from' => $meta['from'] ?? null,
                    'to' => $meta['to'] ?? null,
                    'display_status' => $meta['display_status'] ?? ($meta['to'] ?? null),
                    'reason' => $meta['reason'] ?? null,
                    'reviewer_id' => $meta['reviewer_id'] ?? null,
                    'reviewer_name' => $meta['reviewer_name'] ?? null,
                    'attached_files' => is_array($meta['attached_files'] ?? null) ? $meta['attached_files'] : [],
                    'actor' => $log->actor ? [
                        'id' => $log->actor->id,
                        'name' => $log->actor->name,
                        'avatar_color' => $log->actor->avatar_color,
                    ] : null,
                    'created_at' => $log->created_at?->toIso8601String(),
                ];
            })
            ->values();

        return [
            'task' => $task,
            'files' => $files,
            'comments' => $task->comments,
            'reviewHistory' => $reviewHistory,
        ];
    }
}

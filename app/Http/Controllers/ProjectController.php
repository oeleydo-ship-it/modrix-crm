<?php

namespace App\Http\Controllers;

use App\Models\AppNotification;
use App\Models\AuditLog;
use App\Models\ChatChannel;
use App\Models\ChatChannelMember;
use App\Models\ChatMessage;
use App\Models\Company;
use App\Models\Deal;
use App\Models\FileAttachment;
use App\Models\Project;
use App\Models\RecentView;
use App\Services\AuditService;
use App\Services\WebhookService;
use App\Support\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class ProjectController extends Controller
{
    public function __construct(
        private readonly AuditService $audit,
        private readonly WebhookService $webhooks,
    ) {}

    public function index(Request $request): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $search = trim((string) $request->string('search'));
        $status = (string) $request->string('status');
        $priority = (string) $request->string('priority');
        $ownerId = $request->integer('owner_id') ?: null;

        $projects = Project::query()
            ->with(['company:id,name', 'deal:id,title,value,stage', 'owner:id,name,email,avatar_color,title'])
            ->withCount([
                'tasks',
                'tasks as completed_tasks_count' => fn ($q) => $q->where('status', 'done'),
                'tasks as overdue_tasks_count' => fn ($q) => $q
                    ->where('status', '!=', 'done')
                    ->whereNotNull('due_date')
                    ->whereDate('due_date', '<', now()->toDateString()),
            ])
            ->withSum('timeEntries as logged_hours_sum', 'hours')
            ->when($search !== '', function ($q) use ($search) {
                $q->where(function ($sub) use ($search) {
                    $sub->where('number', 'like', "%{$search}%")
                        ->orWhere('name', 'like', "%{$search}%")
                        ->orWhere('description', 'like', "%{$search}%");
                });
            })
            ->when($status !== '', fn ($q) => $q->where('status', $status))
            ->when($priority !== '', fn ($q) => $q->where('priority', $priority))
            ->when($ownerId !== null, fn ($q) => $q->where('owner_id', $ownerId))
            ->latest('id')
            ->get()
            ->map(function (Project $project): Project {
                $project->setAttribute('logged_hours_sum', (float) ($project->getAttribute('logged_hours_sum') ?? 0));

                return $project;
            });

        $companies = Company::query()->orderBy('name')->get(['id', 'name']);
        $deals = Deal::query()->orderBy('title')->get(['id', 'title', 'company_id', 'value', 'stage']);
        $members = $org->users()->orderBy('users.name')->get([
            'users.id',
            'users.name',
            'users.email',
            'users.avatar_color',
            'users.title',
        ]);

        return Inertia::render('Projects/Index', [
            'projects' => $projects,
            'companies' => $companies,
            'deals' => $deals,
            'members' => $members,
            'filters' => [
                'search' => $search,
                'status' => $status,
                'priority' => $priority,
                'owner_id' => $ownerId,
            ],
        ]);
    }

    public function show(Project $project): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');
        RecentView::record($project);

        $project->load([
            'company',
            'deal',
            'owner:id,name,email,avatar_color,title',
            'milestones' => fn ($q) => $q
                ->withCount([
                    'tasks',
                    'tasks as completed_tasks_count' => fn ($tq) => $tq->where('status', 'done'),
                ])
                ->orderBy('due_date')
                ->orderBy('id'),
            'tasks' => fn ($q) => $q
                ->whereNull('parent_task_id')
                ->with([
                    'assignee:id,name,email,avatar_color,title',
                    'milestone:id,title,due_date,completed',
                    'subtasks' => fn ($sq) => $sq
                        ->with([
                            'assignee:id,name,email,avatar_color,title',
                            'comments' => fn ($cq) => $cq->with('author:id,name,email,avatar_color')->latest('id'),
                            'timeEntries' => fn ($tq) => $tq->with('user:id,name,email,avatar_color')->latest('logged_at'),
                            'files' => fn ($fq) => $fq->with('uploader:id,name,email,avatar_color')->latest('id'),
                        ])
                        ->orderBy('position')
                        ->orderBy('id'),
                    'comments' => fn ($cq) => $cq->with('author:id,name,email,avatar_color')->latest('id'),
                    'timeEntries' => fn ($tq) => $tq->with('user:id,name,email,avatar_color')->latest('logged_at'),
                    'files' => fn ($fq) => $fq->with('uploader:id,name,email,avatar_color')->latest('id'),
                ])
                ->orderBy('position')
                ->orderBy('id'),
            'timeEntries' => fn ($q) => $q
                ->with(['user:id,name,email,avatar_color', 'task:id,title,is_billable,hourly_rate'])
                ->latest('logged_at')
                ->latest('id'),
            'expenses' => fn ($q) => $q
                ->with('submitter:id,name,email,avatar_color')
                ->latest('expense_date')
                ->latest('id'),
            'invoices' => fn ($q) => $q
                ->with('payments:id,invoice_id,amount,paid_at,status')
                ->latest('id'),
            'activities' => fn ($q) => $q
                ->with('actor:id,name,email,avatar_color')
                ->latest('id'),
        ]);

        $members = $org->users()->orderBy('users.name')->get([
            'users.id',
            'users.name',
            'users.email',
            'users.avatar_color',
            'users.title',
        ]);

        $files = FileAttachment::query()
            ->where('attachable_type', 'project')
            ->where('attachable_id', $project->id)
            ->with('uploader:id,name,email,avatar_color')
            ->latest('id')
            ->get();

        $teamChannels = ChatChannel::query()
            ->where('is_archived', false)
            ->whereIn('type', [
                ChatChannel::TYPE_CHANNEL,
                ChatChannel::TYPE_PRIVATE,
                ChatChannel::TYPE_ANNOUNCEMENT,
            ])
            ->withCount('members')
            ->orderBy('name')
            ->get(['id', 'name', 'slug', 'type', 'description']);

        return Inertia::render('Projects/Show', [
            'project' => $project,
            'members' => $members,
            'teamChannels' => $teamChannels,
            'discussions' => $this->loadProjectDiscussions($project),
            'files' => $files,
            'companies' => Company::query()->orderBy('name')->get(['id', 'name']),
            'deals' => Deal::query()->orderBy('title')->get(['id', 'title', 'company_id', 'value', 'stage']),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $org = TenantContext::organization();
        if ($org && ! $org->hasPlanFeature('projects')) {
            return redirect()->back()->with('error', 'Projects module is not enabled on your current plan. Upgrade your workspace plan in Settings.');
        }
        if ($org && ! $org->withinQuota('projects_limit', $org->projects()->count())) {
            $limit = $org->planQuotaLimit('projects_limit');

            return redirect()->back()->with('error', "Project quota reached ({$limit} projects on your current plan). Upgrade your workspace plan to create more projects.");
        }

        $validated = $this->validateProject($request, $orgId);

        $projSetup = $org ? ($org->resolvedModuleSetup()['projects'] ?? []) : [];

        $project = Project::create([
            ...$validated,
            'org_id' => $orgId,
            'owner_id' => $validated['owner_id'] ?? $request->user()?->id,
            'status' => $validated['status'] ?? ($projSetup['default_status'] ?? 'planning'),
            'priority' => $validated['priority'] ?? ($projSetup['default_priority'] ?? 'medium'),
            'budget' => $validated['budget'] ?? 0,
        ]);

        if (! empty($projSetup['auto_create_default_milestones']) && ! empty($projSetup['default_milestones'])) {
            foreach ((array) $projSetup['default_milestones'] as $idx => $title) {
                if (trim((string) $title) !== '') {
                    \App\Models\Milestone::create([
                        'org_id' => $orgId,
                        'project_id' => $project->id,
                        'title' => trim((string) $title),
                        'due_date' => now()->addDays(($idx + 1) * 14)->toDateString(),
                        'completed' => false,
                    ]);
                }
            }
        }

        $this->audit->record('project.created', 'project', $project->id, [
            'number' => $project->number,
            'name' => $project->name,
            'status' => $project->status,
        ]);

        $this->webhooks->dispatch('project.created', $project->toArray());

        return redirect()->back()->with('success', "Project {$project->number} ('{$project->name}') created.");
    }

    public function update(Request $request, Project $project): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $this->validateProject($request, $orgId, isUpdate: true);

        $project->update($validated);

        $this->audit->record('project.updated', 'project', $project->id, [
            'name' => $project->name,
            'status' => $project->status,
        ]);

        $this->webhooks->dispatch('project.updated', $project->toArray());

        return redirect()->back()->with('success', "Project '{$project->name}' updated.");
    }

    public function destroy(Project $project): RedirectResponse
    {
        $id = $project->id;
        $name = $project->name;

        $project->delete();

        $this->audit->record('project.deleted', 'project', $id, [
            'name' => $name,
        ]);

        $this->webhooks->dispatch('project.deleted', [
            'id' => $id,
            'name' => $name,
        ]);

        return redirect()->route('projects.index')->with('success', "Project '{$name}' deleted.");
    }

    public function storeDiscussion(Request $request, Project $project): JsonResponse|RedirectResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $validated = $request->validate([
            'topic' => ['nullable', 'string', 'max:255'],
            'category' => ['nullable', 'in:general,update,question,blocker,decision'],
            'body' => ['required', 'string', 'min:1', 'max:5000'],
            'parent_id' => ['nullable', 'integer'],
            'mentioned_user_ids' => ['nullable', 'array'],
            'mentioned_user_ids.*' => ['integer'],
            'mentioned_team_ids' => ['nullable', 'array'],
            'mentioned_team_ids.*' => ['integer'],
            'mention_all_team' => ['nullable', 'boolean'],
            'notify_team_channel' => ['nullable', 'boolean'],
        ]);

        $author = $request->user();
        $body = trim($validated['body']);
        $parentId = isset($validated['parent_id']) ? (int) $validated['parent_id'] : null;

        if ($parentId) {
            $existsParent = AuditLog::query()
                ->where('resource_type', 'project')
                ->where('resource_id', $project->id)
                ->where('action', 'project.discussion')
                ->where('id', $parentId)
                ->exists();
            if (! $existsParent) {
                $parentId = null;
            }
        }

        $orgMembers = $org->users()->get(['users.id', 'users.name', 'users.email']);
        $orgMemberIds = $orgMembers->pluck('id')->map(fn ($id) => (int) $id)->all();

        // Resolve @all-team / @everyone / @team
        $mentionAllTeam = (bool) ($validated['mention_all_team'] ?? false)
            || (bool) preg_match('/@(all-team|everyone|team)\b/i', $body);

        // Resolve mentioned team channels (explicit IDs + @#slug in body)
        $explicitTeamIds = array_map('intval', $validated['mentioned_team_ids'] ?? []);
        preg_match_all('/@#([a-zA-Z0-9_-]+)/', $body, $slugMatches);
        $matchedSlugs = array_values(array_unique(array_map('strtolower', $slugMatches[1] ?? [])));

        $teamChannels = ChatChannel::query()
            ->where('is_archived', false)
            ->where(function ($q) use ($explicitTeamIds, $matchedSlugs) {
                if ($explicitTeamIds !== []) {
                    $q->orWhereIn('id', $explicitTeamIds);
                }
                if ($matchedSlugs !== []) {
                    $q->orWhereIn('slug', $matchedSlugs);
                }
            })
            ->get(['id', 'name', 'slug', 'type']);

        if ($explicitTeamIds === [] && $matchedSlugs === []) {
            $teamChannels = collect();
        }

        // Resolve mentioned individual users (explicit IDs + @Name match in body)
        $mentionedUserIds = array_values(array_intersect(
            $orgMemberIds,
            array_map('intval', $validated['mentioned_user_ids'] ?? [])
        ));

        $lowerBody = mb_strtolower($body);
        foreach ($orgMembers as $member) {
            $fullToken = '@'.mb_strtolower(trim($member->name));
            if ($fullToken !== '@' && str_contains($lowerBody, $fullToken)) {
                $mentionedUserIds[] = (int) $member->id;
            }
        }
        $mentionedUserIds = array_values(array_unique($mentionedUserIds));

        $mentionedTeamsMeta = $teamChannels->map(fn (ChatChannel $ch) => [
            'id' => $ch->id,
            'name' => $ch->name,
            'slug' => $ch->slug,
        ])->values()->all();

        $mentionedUsersMeta = $orgMembers
            ->whereIn('id', $mentionedUserIds)
            ->map(fn ($u) => [
                'id' => (int) $u->id,
                'name' => $u->name,
            ])
            ->values()
            ->all();

        $log = AuditLog::create([
            'org_id' => $org->id,
            'actor_id' => $author?->id,
            'action' => 'project.discussion',
            'resource_type' => 'project',
            'resource_id' => $project->id,
            'metadata' => [
                'topic' => $parentId ? null : (trim((string) ($validated['topic'] ?? '')) ?: null),
                'category' => $parentId ? 'general' : ($validated['category'] ?? 'general'),
                'body' => $body,
                'parent_id' => $parentId,
                'pinned' => false,
                'resolved' => false,
                'mention_all_team' => $mentionAllTeam,
                'mentioned_users' => $mentionedUsersMeta,
                'mentioned_teams' => $mentionedTeamsMeta,
            ],
        ]);

        // Determine recipient user IDs for AppNotification
        $recipientIds = $mentionedUserIds;
        if ($mentionAllTeam) {
            $recipientIds = array_merge($recipientIds, $orgMemberIds);
        }
        if ($teamChannels->isNotEmpty()) {
            $channelMemberIds = ChatChannelMember::query()
                ->whereIn('channel_id', $teamChannels->pluck('id')->all())
                ->pluck('user_id')
                ->map(fn ($id) => (int) $id)
                ->all();
            // Public channels with no explicit member rows notify workspace team members
            $hasPublicChannel = $teamChannels->contains(fn (ChatChannel $c) => $c->type !== ChatChannel::TYPE_PRIVATE);
            $recipientIds = array_merge(
                $recipientIds,
                $channelMemberIds !== [] ? $channelMemberIds : ($hasPublicChannel ? $orgMemberIds : [])
            );
        }

        $recipientIds = array_values(array_unique(array_filter(
            $recipientIds,
            fn (int $uid) => $uid !== (int) ($author?->id ?? 0)
        )));

        $authorName = $author?->name ?? 'A teammate';
        $snippet = Str::limit($body, 140);
        foreach ($recipientIds as $recipientId) {
            AppNotification::create([
                'org_id' => $org->id,
                'user_id' => $recipientId,
                'type' => 'project_mention',
                'title' => "{$authorName} mentioned you in {$project->name}",
                'body' => $snippet,
                'url' => "/projects/{$project->id}?tab=discussion",
            ]);
        }

        // Cross-post summary to mentioned Team Chat channel(s) when enabled
        $notifyChannel = (bool) ($validated['notify_team_channel'] ?? true);
        if ($notifyChannel && $author && $teamChannels->isNotEmpty()) {
            $topicPrefix = ! empty($validated['topic']) ? "**{$validated['topic']}** — " : '';
            foreach ($teamChannels as $channel) {
                ChatMessage::create([
                    'org_id' => $org->id,
                    'channel_id' => $channel->id,
                    'user_id' => $author->id,
                    'body' => "📌 Project Discussion in **{$project->name}**: {$topicPrefix}{$snippet} — View at /projects/{$project->id}?tab=discussion",
                ]);
            }
        }

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'discussions' => $this->loadProjectDiscussions($project),
                'post_id' => $log->id,
                'notified_count' => count($recipientIds),
                'message' => count($recipientIds) > 0
                    ? 'Comment posted & '.count($recipientIds).' team member(s) notified.'
                    : 'Discussion posted.',
            ]);
        }

        return redirect()->back()->with('success', 'Project discussion posted.');
    }

    public function updateDiscussion(
        Request $request,
        Project $project,
        AuditLog $discussion
    ): JsonResponse|RedirectResponse {
        abort_unless(
            $discussion->resource_type === 'project'
            && (int) $discussion->resource_id === (int) $project->id
            && $discussion->action === 'project.discussion',
            404
        );

        $validated = $request->validate([
            'pinned' => ['nullable', 'boolean'],
            'resolved' => ['nullable', 'boolean'],
            'body' => ['nullable', 'string', 'min:1', 'max:5000'],
            'topic' => ['nullable', 'string', 'max:255'],
        ]);

        $meta = is_array($discussion->metadata) ? $discussion->metadata : [];
        if (array_key_exists('pinned', $validated) && $validated['pinned'] !== null) {
            $meta['pinned'] = (bool) $validated['pinned'];
        }
        if (array_key_exists('resolved', $validated) && $validated['resolved'] !== null) {
            $meta['resolved'] = (bool) $validated['resolved'];
        }
        if (isset($validated['body'])) {
            $meta['body'] = trim($validated['body']);
            $meta['edited'] = true;
        }
        if (array_key_exists('topic', $validated)) {
            $meta['topic'] = trim((string) ($validated['topic'] ?? '')) ?: null;
        }

        $discussion->update(['metadata' => $meta]);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'discussions' => $this->loadProjectDiscussions($project),
                'message' => 'Discussion updated.',
            ]);
        }

        return redirect()->back()->with('success', 'Discussion updated.');
    }

    public function destroyDiscussion(
        Request $request,
        Project $project,
        AuditLog $discussion
    ): JsonResponse|RedirectResponse {
        abort_unless(
            $discussion->resource_type === 'project'
            && (int) $discussion->resource_id === (int) $project->id
            && $discussion->action === 'project.discussion',
            404
        );

        $user = $request->user();
        $role = TenantContext::role();
        $canDeleteAny = in_array($role, ['owner', 'admin'], true);
        abort_if(! $canDeleteAny && (int) $discussion->actor_id !== (int) ($user?->id ?? 0), 403);

        $targetId = (int) $discussion->id;

        // Also delete any replies belonging to this thread
        $allProjectDiscussions = AuditLog::query()
            ->where('resource_type', 'project')
            ->where('resource_id', $project->id)
            ->where('action', 'project.discussion')
            ->get();

        foreach ($allProjectDiscussions as $row) {
            $parentId = (int) ($row->metadata['parent_id'] ?? 0);
            if ($row->id === $targetId || $parentId === $targetId) {
                $row->delete();
            }
        }

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'discussions' => $this->loadProjectDiscussions($project),
                'message' => 'Discussion deleted.',
            ]);
        }

        return redirect()->back()->with('success', 'Discussion deleted.');
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function loadProjectDiscussions(Project $project): array
    {
        $rows = AuditLog::query()
            ->where('resource_type', 'project')
            ->where('resource_id', $project->id)
            ->where('action', 'project.discussion')
            ->with('actor:id,name,email,avatar_color,title')
            ->orderBy('id')
            ->get();

        $formatted = $rows->map(function (AuditLog $log) {
            $meta = is_array($log->metadata) ? $log->metadata : [];

            return [
                'id' => $log->id,
                'topic' => $meta['topic'] ?? null,
                'category' => $meta['category'] ?? 'general',
                'body' => (string) ($meta['body'] ?? ''),
                'parent_id' => isset($meta['parent_id']) ? (int) $meta['parent_id'] : null,
                'pinned' => (bool) ($meta['pinned'] ?? false),
                'resolved' => (bool) ($meta['resolved'] ?? false),
                'edited' => (bool) ($meta['edited'] ?? false),
                'mention_all_team' => (bool) ($meta['mention_all_team'] ?? false),
                'mentioned_users' => is_array($meta['mentioned_users'] ?? null) ? $meta['mentioned_users'] : [],
                'mentioned_teams' => is_array($meta['mentioned_teams'] ?? null) ? $meta['mentioned_teams'] : [],
                'author' => $log->actor ? [
                    'id' => $log->actor->id,
                    'name' => $log->actor->name,
                    'email' => $log->actor->email,
                    'avatar_color' => $log->actor->avatar_color,
                    'title' => $log->actor->title,
                ] : null,
                'created_at' => $log->created_at?->toIso8601String(),
                'replies' => [],
            ];
        })->all();

        $byId = [];
        foreach ($formatted as $item) {
            $byId[$item['id']] = $item;
        }

        $threads = [];
        foreach ($byId as $id => $item) {
            $pid = $item['parent_id'];
            if ($pid && isset($byId[$pid])) {
                $byId[$pid]['replies'][] = $item;
            }
        }

        foreach ($byId as $item) {
            if (! $item['parent_id'] || ! isset($byId[$item['parent_id']])) {
                $threads[] = $item;
            }
        }

        usort($threads, function (array $a, array $b): int {
            if ($a['pinned'] !== $b['pinned']) {
                return $a['pinned'] ? -1 : 1;
            }

            return $b['id'] <=> $a['id'];
        });

        return array_values($threads);
    }

    /**
     * @return array<string, mixed>
     */
    private function validateProject(Request $request, int $orgId, bool $isUpdate = false): array
    {
        return $request->validate([
            'name' => [$isUpdate ? 'sometimes' : 'required', 'required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'company_id' => ['nullable', 'integer', Rule::exists('companies', 'id')->where('org_id', $orgId)],
            'deal_id' => ['nullable', 'integer', Rule::exists('deals', 'id')->where('org_id', $orgId)],
            'owner_id' => ['nullable', 'integer', Rule::exists('organization_user', 'user_id')->where('org_id', $orgId)],
            'status' => ['nullable', 'in:planning,active,on_hold,completed'],
            'priority' => ['nullable', 'in:low,medium,high,urgent'],
            'budget' => ['nullable', 'numeric', 'min:0'],
            'start_date' => ['nullable', 'date'],
            'due_date' => ['nullable', 'date'],
        ]);
    }
}

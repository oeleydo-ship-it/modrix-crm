<?php

namespace App\Http\Controllers;

use App\Models\Company;
use App\Models\Deal;
use App\Models\FileAttachment;
use App\Models\Project;
use App\Services\AuditService;
use App\Services\WebhookService;
use App\Support\TenantContext;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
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
            ])
            ->withSum('timeEntries as logged_hours_sum', 'hours')
            ->when($search !== '', function ($q) use ($search) {
                $q->where(function ($sub) use ($search) {
                    $sub->where('name', 'like', "%{$search}%")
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
                        ])
                        ->orderBy('position')
                        ->orderBy('id'),
                    'comments' => fn ($cq) => $cq->with('author:id,name,email,avatar_color')->latest('id'),
                    'timeEntries' => fn ($tq) => $tq->with('user:id,name,email,avatar_color')->latest('logged_at'),
                ])
                ->orderBy('position')
                ->orderBy('id'),
            'timeEntries' => fn ($q) => $q
                ->with(['user:id,name,email,avatar_color', 'task:id,title'])
                ->latest('logged_at')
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

        return Inertia::render('Projects/Show', [
            'project' => $project,
            'members' => $members,
            'files' => $files,
            'companies' => Company::query()->orderBy('name')->get(['id', 'name']),
            'deals' => Deal::query()->orderBy('title')->get(['id', 'title', 'company_id', 'value', 'stage']),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $this->validateProject($request, $orgId);

        $org = TenantContext::organization();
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
            'name' => $project->name,
            'status' => $project->status,
        ]);

        $this->webhooks->dispatch('project.created', $project->toArray());

        return redirect()->back()->with('success', "Project '{$project->name}' created.");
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

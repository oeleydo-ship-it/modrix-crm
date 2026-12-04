<?php

namespace App\Http\Controllers;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Deal;
use App\Models\Milestone;
use App\Models\Project;
use App\Models\Task;
use App\Services\AdsManagementService;
use App\Services\AuditService;
use App\Services\WebhookService;
use App\Support\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class DealController extends Controller
{
    private const STAGE_PROBABILITIES = [
        'lead' => 20,
        'qualified' => 40,
        'proposal' => 60,
        'negotiation' => 80,
        'won' => 100,
        'lost' => 0,
    ];

    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $stage = trim((string) $request->query('stage', ''));
        $ownerId = $request->query('owner_id');
        $companyId = $request->query('company_id');

        $deals = Deal::query()
            ->with([
                'company:id,name',
                'contact:id,name,email',
                'owner:id,name,email,avatar_color',
            ])
            ->when($search !== '', function ($q) use ($search) {
                $like = '%'.mb_strtolower($search).'%';
                $q->whereRaw('LOWER(title) LIKE ?', [$like]);
            })
            ->when($stage !== '', fn ($q) => $q->where('stage', $stage))
            ->when($ownerId, fn ($q) => $q->where('owner_id', (int) $ownerId))
            ->when($companyId, fn ($q) => $q->where('company_id', (int) $companyId))
            ->orderBy('position')
            ->orderBy('id')
            ->get();

        $companies = Company::query()->orderBy('name')->get(['id', 'name', 'domain', 'industry', 'location']);
        $contacts = Contact::query()
            ->orderByDesc('lead_score')
            ->orderBy('name')
            ->get(['id', 'company_id', 'name', 'email', 'phone', 'role_title', 'lead_score']);
        $members = TenantContext::organization()
            ->users()
            ->orderBy('users.name')
            ->get(['users.id', 'users.name', 'users.email', 'users.avatar_color', 'users.title']);

        return Inertia::render('Deals/Index', [
            'deals' => $deals,
            'companies' => $companies,
            'contacts' => $contacts,
            'members' => $members,
            'filters' => [
                'search' => $search,
                'stage' => $stage,
                'owner_id' => $ownerId ? (string) $ownerId : '',
                'company_id' => $companyId ? (string) $companyId : '',
            ],
        ]);
    }

    public function store(Request $request, AuditService $audit, WebhookService $webhooks): RedirectResponse
    {
        $orgId = TenantContext::id();

        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'company_id' => [
                'nullable',
                'integer',
                Rule::exists('companies', 'id')->where('org_id', $orgId),
            ],
            'contact_id' => [
                'nullable',
                'integer',
                Rule::exists('contacts', 'id')->where('org_id', $orgId),
            ],
            'owner_id' => [
                'nullable',
                'integer',
                Rule::exists('organization_user', 'user_id')->where('org_id', $orgId),
            ],
            'value' => ['nullable', 'numeric', 'min:0'],
            'stage' => ['nullable', 'in:lead,qualified,proposal,negotiation,won,lost'],
            'probability' => ['nullable', 'integer', 'min:0', 'max:100'],
            'expected_close_date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string'],
        ]);

        $stage = $validated['stage'] ?? 'lead';
        $probability = $validated['probability'] ?? self::STAGE_PROBABILITIES[$stage];

        $deal = Deal::create([
            ...$validated,
            'owner_id' => $validated['owner_id'] ?? $request->user()->id,
            'value' => $validated['value'] ?? 0,
            'stage' => $stage,
            'probability' => $probability,
            'position' => ((int) Deal::query()->where('stage', $stage)->max('position')) + 1,
        ]);

        $audit->record('deal.created', 'deal', $deal->id, [
            'title' => $deal->title,
            'stage' => $deal->stage,
            'value' => $deal->value,
        ]);

        $webhooks->dispatch('deal.created', $deal->toArray());

        return redirect()->back()->with('success', "Deal \"{$deal->title}\" created.");
    }

    public function update(Request $request, Deal $deal, AuditService $audit): RedirectResponse
    {
        $orgId = TenantContext::id();

        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'company_id' => [
                'nullable',
                'integer',
                Rule::exists('companies', 'id')->where('org_id', $orgId),
            ],
            'contact_id' => [
                'nullable',
                'integer',
                Rule::exists('contacts', 'id')->where('org_id', $orgId),
            ],
            'owner_id' => [
                'nullable',
                'integer',
                Rule::exists('organization_user', 'user_id')->where('org_id', $orgId),
            ],
            'value' => ['nullable', 'numeric', 'min:0'],
            'stage' => ['nullable', 'in:lead,qualified,proposal,negotiation,won,lost'],
            'probability' => ['nullable', 'integer', 'min:0', 'max:100'],
            'expected_close_date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string'],
        ]);

        $newStage = $validated['stage'] ?? $deal->stage;
        $probability = $validated['probability'] ?? (
            $newStage !== $deal->stage
                ? self::STAGE_PROBABILITIES[$newStage]
                : $deal->probability
        );

        $deal->update([
            ...$validated,
            'value' => $validated['value'] ?? $deal->value,
            'stage' => $newStage,
            'probability' => $probability,
            'position' => $newStage !== $deal->stage
                ? ((int) Deal::query()->where('stage', $newStage)->max('position')) + 1
                : $deal->position,
        ]);

        $audit->record('deal.updated', 'deal', $deal->id, [
            'title' => $deal->title,
            'stage' => $deal->stage,
        ]);

        return redirect()->back()->with('success', "Deal \"{$deal->title}\" updated.");
    }

    public function destroy(Deal $deal, AuditService $audit): RedirectResponse
    {
        $title = $deal->title;
        $id = $deal->id;

        $deal->delete();

        $audit->record('deal.deleted', 'deal', $id, [
            'title' => $title,
        ]);

        return redirect()->back()->with('success', "Deal \"{$title}\" deleted.");
    }

    public function updateStage(
        Request $request,
        Deal $deal,
        AuditService $audit,
        WebhookService $webhooks
    ): RedirectResponse|JsonResponse {
        $validated = $request->validate([
            'stage' => ['required', 'in:lead,qualified,proposal,negotiation,won,lost'],
            'probability' => ['nullable', 'integer', 'min:0', 'max:100'],
        ]);

        $previousStage = $deal->stage;
        $newStage = $validated['stage'];

        $deal->update([
            'stage' => $newStage,
            'probability' => $validated['probability'] ?? self::STAGE_PROBABILITIES[$newStage],
            'position' => $newStage !== $previousStage
                ? ((int) Deal::query()->where('stage', $newStage)->max('position')) + 1
                : $deal->position,
        ]);

        $audit->record('deal.stage_changed', 'deal', $deal->id, [
            'title' => $deal->title,
            'from' => $previousStage,
            'to' => $newStage,
        ]);

        $webhooks->dispatch('deal.stage_changed', [
            'deal' => $deal->toArray(),
            'previous_stage' => $previousStage,
            'stage' => $newStage,
        ]);

        if ($newStage === 'won') {
            if ($deal->contact_id) {
                $linkedContact = Contact::query()->find($deal->contact_id);
                if ($linkedContact && ($linkedContact->is_lead || $linkedContact->lead_status !== 'customer')) {
                    $linkedContact->update([
                        'is_lead' => false,
                        'lead_status' => 'customer',
                        'company_id' => $linkedContact->company_id ?: $deal->company_id,
                        'converted_at' => $linkedContact->converted_at ?: now(),
                    ]);
                }
            }
            $webhooks->dispatch('deal.won', $deal->toArray());
            if ($previousStage !== 'won') {
                app(AdsManagementService::class)->recordOfflineDealWon($deal);
            }
        }

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'deal' => $deal->fresh(['company:id,name', 'contact:id,name,email', 'owner:id,name,avatar_color']),
                'message' => "Moved \"{$deal->title}\" to {$newStage}.",
            ]);
        }

        return redirect()->back()->with('success', "Moved \"{$deal->title}\" to {$newStage}.");
    }

    public function reorder(Request $request, AuditService $audit, WebhookService $webhooks): RedirectResponse|JsonResponse
    {
        $validated = $request->validate([
            'stage' => ['required', 'in:lead,qualified,proposal,negotiation,won,lost'],
            'deal_ids' => ['required', 'array', 'min:1', 'max:500'],
            'deal_ids.*' => ['integer', 'distinct'],
        ]);

        $stage = $validated['stage'];
        $ids = array_map('intval', $validated['deal_ids']);

        // Global org scope applies: a foreign-org id fails this count check.
        $deals = Deal::query()->whereIn('id', $ids)->get()->keyBy('id');
        if ($deals->count() !== count($ids)) {
            abort(422, 'One or more deals were not found in this organization.');
        }

        $previousStages = $deals->map(fn (Deal $deal) => $deal->stage)->all();

        DB::transaction(function () use ($deals, $ids, $stage) {
            foreach ($ids as $index => $id) {
                $deal = $deals[$id];
                $deal->update([
                    'stage' => $stage,
                    'probability' => $deal->stage !== $stage
                        ? self::STAGE_PROBABILITIES[$stage]
                        : $deal->probability,
                    'position' => $index + 1,
                ]);
            }
        });

        foreach ($ids as $id) {
            if ($previousStages[$id] === $stage) {
                continue;
            }
            $deal = $deals[$id];
            $audit->record('deal.stage_changed', 'deal', $deal->id, [
                'title' => $deal->title,
                'from' => $previousStages[$id],
                'to' => $stage,
                'via' => 'kanban',
            ]);
            $webhooks->dispatch('deal.stage_changed', [
                'deal' => $deal->toArray(),
                'previous_stage' => $previousStages[$id],
                'stage' => $stage,
            ]);
            if ($stage === 'won') {
                $webhooks->dispatch('deal.won', $deal->toArray());
            }
        }

        $audit->record('deal.reordered', 'deal', null, [
            'stage' => $stage,
            'deal_ids' => $ids,
        ]);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'stage' => $stage,
                'deals' => Deal::query()
                    ->whereIn('id', $ids)
                    ->orderBy('position')
                    ->get(['id', 'stage', 'probability', 'position']),
                'message' => 'Pipeline updated.',
            ]);
        }

        return redirect()->back()->with('success', 'Pipeline updated.');
    }

    public function convertToProject(
        Request $request,
        Deal $deal,
        AuditService $audit,
        WebhookService $webhooks
    ): RedirectResponse {
        $validated = $request->validate([
            'name' => ['nullable', 'string', 'max:255'],
        ]);

        $ownerId = $deal->owner_id ?? $request->user()->id;

        $project = DB::transaction(function () use ($deal, $validated, $ownerId) {
            $project = Project::create([
                'company_id' => $deal->company_id,
                'deal_id' => $deal->id,
                'owner_id' => $ownerId,
                'name' => ($validated['name'] ?? null) ?: "{$deal->title} Delivery",
                'description' => "Delivery project converted from deal \"{$deal->title}\".",
                'status' => 'active',
                'priority' => 'high',
                'budget' => $deal->value ?? 0,
                'start_date' => now()->toDateString(),
                'due_date' => now()->addDays(45)->toDateString(),
            ]);

            $milestone1 = Milestone::create([
                'project_id' => $project->id,
                'title' => 'Phase 1: Kickoff & Discovery',
                'due_date' => now()->addDays(14)->toDateString(),
                'completed' => false,
            ]);

            $milestone2 = Milestone::create([
                'project_id' => $project->id,
                'title' => 'Phase 2: Implementation & Handover',
                'due_date' => now()->addDays(40)->toDateString(),
                'completed' => false,
            ]);

            Task::create([
                'project_id' => $project->id,
                'milestone_id' => $milestone1->id,
                'assignee_id' => $ownerId,
                'title' => 'Schedule client kickoff & stakeholder alignment',
                'description' => 'Confirm delivery scope, timeline, and key milestones with stakeholders.',
                'status' => 'todo',
                'priority' => 'high',
                'due_date' => now()->addDays(5)->toDateString(),
                'estimated_hours' => 4,
                'logged_hours' => 0,
                'position' => 1,
            ]);

            Task::create([
                'project_id' => $project->id,
                'milestone_id' => $milestone1->id,
                'assignee_id' => $ownerId,
                'title' => 'Provision workspace & technical prerequisites',
                'description' => 'Set up tenant configuration, SSO/API credentials, and sandbox access.',
                'status' => 'todo',
                'priority' => 'medium',
                'due_date' => now()->addDays(10)->toDateString(),
                'estimated_hours' => 8,
                'logged_hours' => 0,
                'position' => 2,
            ]);

            Task::create([
                'project_id' => $project->id,
                'milestone_id' => $milestone2->id,
                'assignee_id' => $ownerId,
                'title' => 'Execute production rollout & customer sign-off',
                'description' => 'Validate integrations, run final UAT, and complete delivery handoff.',
                'status' => 'backlog',
                'priority' => 'medium',
                'due_date' => now()->addDays(35)->toDateString(),
                'estimated_hours' => 16,
                'logged_hours' => 0,
                'position' => 1,
            ]);

            return $project;
        });

        $audit->record('deal.converted_to_project', 'project', $project->id, [
            'deal_id' => $deal->id,
            'project_name' => $project->name,
        ]);

        $webhooks->dispatch('project.created', $project->toArray());

        return redirect("/projects/{$project->id}")
            ->with('success', "Project \"{$project->name}\" created from deal.");
    }
}

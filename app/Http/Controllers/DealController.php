<?php

namespace App\Http\Controllers;

use App\Models\Activity;
use App\Models\AuditLog;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Contract;
use App\Models\Deal;
use App\Models\Event;
use App\Models\Invoice;
use App\Models\Milestone;
use App\Models\Project;
use App\Models\Property;
use App\Models\Quote;
use App\Models\Task;
use App\Services\AdsManagementService;
use App\Services\AuditService;
use App\Services\WebhookService;
use App\Support\TenantContext;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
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
                'contact:id,name,email,phone,role_title',
                'property:id,code,name,status,property_type,city,monthly_rent,asking_price',
                'owner:id,name,email,avatar_color',
            ])
            ->withCount('activities')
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

        $org = TenantContext::organization();
        $propertiesEnabled = (bool) ($org?->resolvedModuleSetup()['modules']['properties'] ?? true);
        $properties = $propertiesEnabled
            ? Property::query()->orderBy('name')->get(['id', 'code', 'name', 'status', 'property_type', 'city', 'monthly_rent', 'asking_price'])
            : [];

        return Inertia::render('Deals/Index', [
            'deals' => $deals,
            'companies' => $companies,
            'contacts' => $contacts,
            'properties' => $properties,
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
        $org = TenantContext::organization();

        if ($org && ! $org->hasPlanFeature('deals')) {
            return redirect()->back()->with('error', 'Deals module is not enabled on your current plan. Upgrade your workspace plan in Settings.');
        }

        if ($org && ! $org->withinQuota('deals_limit', $org->deals()->count())) {
            $limit = $org->planQuotaLimit('deals_limit');

            return redirect()->back()->with('error', "Deal quota reached ({$limit} deals on your current plan). Upgrade your workspace plan to create more deals.");
        }

        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'deal_type' => ['nullable', 'string', 'max:40'],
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
            'property_id' => [
                'nullable',
                'integer',
                Rule::exists('properties', 'id')->where('org_id', $orgId),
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
            'deal_type' => ['nullable', 'string', 'max:40'],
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
            'property_id' => [
                'nullable',
                'integer',
                Rule::exists('properties', 'id')->where('org_id', $orgId),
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

    public function workspace(Deal $deal): JsonResponse
    {
        return response()->json($this->buildWorkspacePayload($deal));
    }

    public function storeActivity(
        Request $request,
        Deal $deal,
        AuditService $audit
    ): JsonResponse|RedirectResponse {
        $orgId = TenantContext::id();

        $validated = $request->validate([
            'type' => ['required', 'in:call,email,meeting,note'],
            'subject' => ['required', 'string', 'max:255'],
            'body' => ['nullable', 'string', 'max:4000'],
            'scheduled_at' => ['nullable', 'date'],
        ]);

        $activity = Activity::create([
            'org_id' => $orgId,
            'actor_id' => $request->user()->id,
            'contact_id' => $deal->contact_id,
            'deal_id' => $deal->id,
            'type' => $validated['type'],
            'subject' => trim($validated['subject']),
            'body' => isset($validated['body']) ? trim((string) $validated['body']) : null,
        ]);

        if ($deal->contact_id) {
            Contact::query()->where('id', $deal->contact_id)->update(['last_contacted_at' => now()]);
        }

        if ($validated['type'] === 'meeting' || ! empty($validated['scheduled_at'])) {
            $startsAt = ! empty($validated['scheduled_at'])
                ? Carbon::parse($validated['scheduled_at'])
                : now()->addHour()->startOfHour();

            Event::create([
                'org_id' => $orgId,
                'owner_id' => $request->user()?->id ?? $deal->owner_id,
                'title' => trim($validated['subject']),
                'description' => trim((string) ($validated['body'] ?? '')) ?: "Deal activity: {$deal->title}",
                'type' => $validated['type'] === 'call' ? 'call' : 'meeting',
                'starts_at' => $startsAt,
                'ends_at' => $startsAt->copy()->addMinutes(45),
                'all_day' => false,
                'contact_id' => $deal->contact_id,
                'deal_id' => $deal->id,
            ]);
        }

        $deal->touch();

        $audit->record('activity.logged', 'activity', $activity->id, [
            'deal_id' => $deal->id,
            'type' => $activity->type,
            'subject' => $activity->subject,
        ]);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                ...$this->buildWorkspacePayload($deal->fresh()),
                'message' => 'Activity logged on deal.',
            ]);
        }

        return redirect()->back()->with('success', 'Activity logged on deal.');
    }

    public function storeComment(
        Request $request,
        Deal $deal,
        AuditService $audit
    ): JsonResponse|RedirectResponse {
        $validated = $request->validate([
            'body' => ['required', 'string', 'min:1', 'max:4000'],
        ]);

        $body = trim($validated['body']);

        $audit->record('deal.comment', 'deal', $deal->id, [
            'body' => $body,
            'stage' => $deal->stage,
        ]);

        $deal->touch();

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                ...$this->buildWorkspacePayload($deal->fresh()),
                'message' => 'Comment added.',
            ]);
        }

        return redirect()->back()->with('success', 'Comment added.');
    }

    public function updateStage(
        Request $request,
        Deal $deal,
        AuditService $audit,
        WebhookService $webhooks
    ): RedirectResponse|JsonResponse {
        $orgId = TenantContext::id();

        $validated = $request->validate([
            'stage' => ['required', 'in:lead,qualified,proposal,negotiation,won,lost'],
            'probability' => ['nullable', 'integer', 'min:0', 'max:100'],
            'before_id' => ['nullable', 'integer'],
            'reason' => ['nullable', 'string', 'max:2000'],
            'activity_type' => ['nullable', 'in:call,email,meeting,note'],
            'activity_subject' => ['nullable', 'string', 'max:255'],
            'activity_body' => ['nullable', 'string', 'max:4000'],
            'scheduled_at' => ['nullable', 'date'],
            'next_task_title' => ['nullable', 'string', 'max:255'],
            'next_task_due_date' => ['nullable', 'date'],
        ]);

        $previousStage = $deal->stage;
        $newStage = $validated['stage'];
        $reason = trim((string) ($validated['reason'] ?? ''));
        $activitySubject = trim((string) ($validated['activity_subject'] ?? ''));
        $activityType = $validated['activity_type'] ?? 'note';

        if ($newStage !== $previousStage) {
            if ($reason === '') {
                throw ValidationException::withMessages([
                    'reason' => 'Please enter a comment / reason explaining why this deal is moving to the next stage.',
                ]);
            }

            $hasExistingActivities = $deal->activities()->exists();
            if ($activitySubject === '' && ! $hasExistingActivities) {
                throw ValidationException::withMessages([
                    'activity_subject' => 'Please log an activity (Call, Meeting, Email, or Note) before moving this opportunity to another stage.',
                ]);
            }
        }

        $loggedActivity = null;

        DB::transaction(function () use (
            $request,
            $orgId,
            $deal,
            $previousStage,
            $newStage,
            $validated,
            $reason,
            $activitySubject,
            $activityType,
            &$loggedActivity
        ) {
            if ($activitySubject !== '') {
                $stageLabel = ucfirst($newStage);
                $fullBody = collect([
                    trim((string) ($validated['activity_body'] ?? '')),
                    $reason !== '' && $newStage !== $previousStage ? "Stage Move Rationale ({$previousStage} -> {$stageLabel}): {$reason}" : '',
                ])->filter()->implode("\n\n");

                $loggedActivity = Activity::create([
                    'org_id' => $orgId,
                    'actor_id' => $request->user()->id,
                    'contact_id' => $deal->contact_id,
                    'deal_id' => $deal->id,
                    'type' => $activityType,
                    'subject' => $activitySubject,
                    'body' => $fullBody !== '' ? $fullBody : null,
                ]);

                if ($deal->contact_id) {
                    Contact::query()->where('id', $deal->contact_id)->update(['last_contacted_at' => now()]);
                }

                if ($activityType === 'meeting' || ! empty($validated['scheduled_at'])) {
                    $startsAt = ! empty($validated['scheduled_at'])
                        ? Carbon::parse($validated['scheduled_at'])
                        : now()->addHour()->startOfHour();

                    Event::create([
                        'org_id' => $orgId,
                        'owner_id' => $request->user()?->id ?? $deal->owner_id,
                        'title' => $activitySubject,
                        'description' => $fullBody ?: "Stage transition activity for {$deal->title}",
                        'type' => $activityType === 'call' ? 'call' : 'meeting',
                        'starts_at' => $startsAt,
                        'ends_at' => $startsAt->copy()->addMinutes(45),
                        'all_day' => false,
                        'contact_id' => $deal->contact_id,
                        'deal_id' => $deal->id,
                    ]);
                }
            }

            if (! empty(trim((string) ($validated['next_task_title'] ?? '')))) {
                $targetProject = Project::query()
                    ->where('deal_id', $deal->id)
                    ->latest('id')
                    ->first();

                if (! $targetProject) {
                    $targetProject = Project::query()
                        ->where('name', 'Sales Pipeline Follow-Ups')
                        ->first();
                }

                if (! $targetProject) {
                    $targetProject = Project::create([
                        'org_id' => $orgId,
                        'owner_id' => $deal->owner_id ?? $request->user()->id,
                        'company_id' => $deal->company_id,
                        'name' => 'Sales Pipeline Follow-Ups',
                        'description' => 'Follow-up tasks created from Deal & Opportunity stage transitions.',
                        'status' => 'active',
                        'priority' => 'medium',
                        'budget' => 0,
                    ]);
                }

                $nextTaskPosition = ((int) ($targetProject->tasks()->max('position') ?? 0)) + 1;

                Task::create([
                    'org_id' => $orgId,
                    'project_id' => $targetProject->id,
                    'assignee_id' => $deal->owner_id ?? $request->user()->id,
                    'title' => trim((string) $validated['next_task_title']),
                    'description' => "Follow-up task for deal \"{$deal->title}\" after moving to ".ucfirst($newStage).'.',
                    'status' => 'todo',
                    'priority' => $newStage === 'negotiation' ? 'high' : 'medium',
                    'due_date' => ! empty($validated['next_task_due_date'])
                        ? Carbon::parse($validated['next_task_due_date'])->toDateString()
                        : now()->addDays(3)->toDateString(),
                    'position' => $nextTaskPosition,
                ]);
            }

            // Compute target position in the destination stage
            $beforeId = isset($validated['before_id']) ? (int) $validated['before_id'] : null;
            $stageDealIds = Deal::query()
                ->where('stage', $newStage)
                ->where('id', '!=', $deal->id)
                ->orderBy('position')
                ->orderBy('id')
                ->pluck('id')
                ->map(fn ($id) => (int) $id)
                ->all();

            if ($beforeId && in_array($beforeId, $stageDealIds, true)) {
                $insertIndex = array_search($beforeId, $stageDealIds, true);
                array_splice($stageDealIds, (int) $insertIndex, 0, [$deal->id]);
            } else {
                $stageDealIds[] = $deal->id;
            }

            $deal->update([
                'stage' => $newStage,
                'probability' => $validated['probability'] ?? self::STAGE_PROBABILITIES[$newStage],
                'position' => array_search($deal->id, $stageDealIds, true) + 1,
            ]);

            foreach ($stageDealIds as $idx => $sid) {
                if ($sid !== $deal->id) {
                    Deal::query()->where('id', $sid)->update(['position' => $idx + 1]);
                }
            }
        });

        $audit->record('deal.stage_changed', 'deal', $deal->id, [
            'title' => $deal->title,
            'from' => $previousStage,
            'to' => $newStage,
            'reason' => $reason,
            'activity_id' => $loggedActivity?->id,
            'activity_type' => $loggedActivity?->type,
            'activity_subject' => $loggedActivity?->subject,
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
            $freshDeal = $deal->fresh([
                'company:id,name',
                'contact:id,name,email,phone,role_title',
                'property:id,code,name,status,property_type,city,monthly_rent,asking_price',
                'owner:id,name,email,avatar_color',
            ])->loadCount('activities');

            return response()->json([
                'deal' => $freshDeal,
                'workspace' => $this->buildWorkspacePayload($freshDeal),
                'message' => "Moved \"{$deal->title}\" to ".ucfirst($newStage).'.',
            ]);
        }

        return redirect()->back()->with('success', "Moved \"{$deal->title}\" to ".ucfirst($newStage).'.');
    }

    public function reorder(Request $request, AuditService $audit, WebhookService $webhooks): RedirectResponse|JsonResponse
    {
        $orgId = TenantContext::id();

        $validated = $request->validate([
            'stage' => ['required', 'in:lead,qualified,proposal,negotiation,won,lost'],
            'deal_ids' => ['required', 'array', 'min:1', 'max:500'],
            'deal_ids.*' => ['integer', 'distinct'],
            'reason' => ['nullable', 'string', 'max:2000'],
            'activity_type' => ['nullable', 'in:call,email,meeting,note'],
            'activity_subject' => ['nullable', 'string', 'max:255'],
        ]);

        $stage = $validated['stage'];
        $ids = array_map('intval', $validated['deal_ids']);

        // Global org scope applies: a foreign-org id fails this count check.
        $deals = Deal::query()->whereIn('id', $ids)->get()->keyBy('id');
        if ($deals->count() !== count($ids)) {
            abort(422, 'One or more deals were not found in this organization.');
        }

        $previousStages = $deals->map(fn (Deal $deal) => $deal->stage)->all();
        $changingDeals = $deals->filter(fn (Deal $deal) => $deal->stage !== $stage);

        $reason = trim((string) ($validated['reason'] ?? ''));
        $activitySubject = trim((string) ($validated['activity_subject'] ?? ''));
        $activityType = $validated['activity_type'] ?? 'note';

        if ($changingDeals->isNotEmpty()) {
            if ($reason === '') {
                throw ValidationException::withMessages([
                    'reason' => 'Moving deals to another stage requires logging an activity and a reason.',
                ]);
            }
            foreach ($changingDeals as $cd) {
                if ($activitySubject === '' && ! $cd->activities()->exists()) {
                    throw ValidationException::withMessages([
                        'activity_subject' => "Deal \"{$cd->title}\" has no activities yet. Log an activity before moving stages.",
                    ]);
                }
            }
        }

        DB::transaction(function () use ($request, $orgId, $deals, $ids, $stage, $reason, $activitySubject, $activityType) {
            foreach ($ids as $index => $id) {
                $deal = $deals[$id];
                $stageChanged = $deal->stage !== $stage;

                if ($stageChanged && $activitySubject !== '') {
                    Activity::create([
                        'org_id' => $orgId,
                        'actor_id' => $request->user()->id,
                        'contact_id' => $deal->contact_id,
                        'deal_id' => $deal->id,
                        'type' => $activityType,
                        'subject' => $activitySubject,
                        'body' => $reason !== '' ? "Stage Move Rationale: {$reason}" : null,
                    ]);
                }

                $deal->update([
                    'stage' => $stage,
                    'probability' => $stageChanged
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
                'reason' => $reason,
                'activity_type' => $activitySubject !== '' ? $activityType : null,
                'activity_subject' => $activitySubject !== '' ? $activitySubject : null,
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

    /**
     * Assemble the rich Deal Workspace payload for the wide Opportunity Command Modal.
     *
     * @return array<string, mixed>
     */
    private function buildWorkspacePayload(Deal $deal): array
    {
        $deal->load([
            'company:id,name,domain,industry,phone,email,location',
            'contact:id,name,email,phone,role_title,lead_score,lead_status,last_contacted_at',
            'property:id,code,name,status,property_type,city,monthly_rent,asking_price',
            'owner:id,name,email,avatar_color,title',
        ])->loadCount('activities');

        $activities = $deal->activities()
            ->with('actor:id,name,email,avatar_color')
            ->latest('id')
            ->get()
            ->map(fn (Activity $act) => [
                'id' => $act->id,
                'type' => $act->type,
                'subject' => $act->subject,
                'body' => $act->body,
                'actor' => $act->actor ? [
                    'id' => $act->actor->id,
                    'name' => $act->actor->name,
                    'avatar_color' => $act->actor->avatar_color,
                ] : null,
                'created_at' => $act->created_at?->toIso8601String(),
            ])
            ->values();

        $comments = AuditLog::query()
            ->where('resource_type', 'deal')
            ->where('resource_id', $deal->id)
            ->whereIn('action', ['deal.comment', 'deal.stage_changed'])
            ->with('actor:id,name,email,avatar_color')
            ->latest('id')
            ->get()
            ->map(function (AuditLog $log) {
                $meta = is_array($log->metadata) ? $log->metadata : [];
                $isStageMove = $log->action === 'deal.stage_changed';

                return [
                    'id' => $log->id,
                    'kind' => $isStageMove ? 'stage_transition' : 'comment',
                    'body' => (string) ($isStageMove ? ($meta['reason'] ?? '') : ($meta['body'] ?? '')),
                    'stage' => $meta['stage'] ?? null,
                    'from_stage' => $meta['from'] ?? null,
                    'to_stage' => $meta['to'] ?? null,
                    'activity_type' => $meta['activity_type'] ?? null,
                    'activity_subject' => $meta['activity_subject'] ?? null,
                    'actor' => $log->actor ? [
                        'id' => $log->actor->id,
                        'name' => $log->actor->name,
                        'avatar_color' => $log->actor->avatar_color,
                    ] : null,
                    'created_at' => $log->created_at?->toIso8601String(),
                ];
            })
            ->values();

        $quotes = Quote::query()
            ->where('deal_id', $deal->id)
            ->latest('id')
            ->get(['id', 'number', 'title', 'status', 'total', 'currency', 'valid_until', 'created_at']);

        $contracts = Contract::query()
            ->where('deal_id', $deal->id)
            ->latest('id')
            ->get(['id', 'number', 'title', 'status', 'value', 'start_date', 'end_date', 'created_at']);

        $projects = Project::query()
            ->where('deal_id', $deal->id)
            ->withCount('tasks')
            ->latest('id')
            ->get(['id', 'name', 'status', 'priority', 'budget', 'due_date']);

        $quoteIds = $quotes->pluck('id')->all();
        $projectIds = $projects->pluck('id')->all();

        $invoices = ($quoteIds !== [] || $projectIds !== [])
            ? Invoice::query()
                ->where(function ($q) use ($quoteIds, $projectIds) {
                    if ($quoteIds !== []) {
                        $q->orWhereIn('quote_id', $quoteIds);
                    }
                    if ($projectIds !== []) {
                        $q->orWhereIn('project_id', $projectIds);
                    }
                })
                ->latest('id')
                ->get(['id', 'number', 'title', 'status', 'total', 'amount_paid', 'currency', 'due_date'])
            : collect();

        $events = Event::query()
            ->where('deal_id', $deal->id)
            ->orderByDesc('starts_at')
            ->limit(20)
            ->get(['id', 'title', 'type', 'starts_at', 'ends_at', 'meeting_url']);

        return [
            'deal' => $deal,
            'activities' => $activities,
            'comments' => $comments,
            'quotes' => $quotes,
            'contracts' => $contracts,
            'projects' => $projects,
            'invoices' => $invoices,
            'events' => $events,
        ];
    }
}

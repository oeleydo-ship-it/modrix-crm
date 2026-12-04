<?php

namespace App\Http\Controllers;

use App\Models\Goal;
use App\Services\AiService;
use App\Services\AuditService;
use App\Support\TenantContext;
use DomainException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class GoalController extends Controller
{
    public function __construct(
        private readonly AuditService $audit,
        private readonly AiService $ai,
    ) {}

    public function index(Request $request): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $search = trim((string) $request->query('search', ''));
        $scope = trim((string) $request->query('scope', ''));
        $ownerIdParam = trim((string) $request->query('owner_id', ''));
        $metric = trim((string) $request->query('metric', ''));
        $status = trim((string) $request->query('status', ''));

        $allGoals = Goal::query()
            ->with('owner:id,name,email,avatar_color,title')
            ->orderByRaw("CASE status WHEN 'active' THEN 0 WHEN 'completed' THEN 1 ELSE 2 END")
            ->orderBy('period_end')
            ->orderByDesc('id')
            ->get()
            ->map(function (Goal $goal): array {
                $data = $goal->toArray();
                $data['period_start'] = $goal->period_start?->toDateString();
                $data['period_end'] = $goal->period_end?->toDateString();
                $data['progress'] = $goal->computeProgress();

                return $data;
            });

        $activeGoals = $allGoals->where('status', 'active')->count();
        $achievedGoals = $allGoals->filter(
            fn (array $g) => $g['status'] === 'completed' || $g['progress']['paceStatus'] === 'achieved'
        )->count();
        $avgCompletion = $allGoals->isNotEmpty()
            ? (int) round($allGoals->avg(fn (array $g) => $g['progress']['percentage']))
            : 0;
        $teamRevenueTarget = round((float) $allGoals
            ->filter(fn (array $g) => $g['status'] === 'active' && $g['metric'] === 'revenue_won')
            ->sum('target_value'), 2);

        $filteredGoals = $allGoals->filter(function (array $goal) use ($search, $scope, $ownerIdParam, $metric, $status): bool {
            if ($scope === 'workspace' && $goal['owner_id'] !== null) {
                return false;
            }
            if ($scope === 'owner' && $goal['owner_id'] === null) {
                return false;
            }
            if ($ownerIdParam === 'workspace' && $goal['owner_id'] !== null) {
                return false;
            }
            if ($ownerIdParam !== '' && $ownerIdParam !== 'workspace' && (int) $goal['owner_id'] !== (int) $ownerIdParam) {
                return false;
            }
            if ($metric !== '' && $goal['metric'] !== $metric) {
                return false;
            }
            if ($status !== '' && $goal['status'] !== $status) {
                return false;
            }
            if ($search !== '') {
                $needle = mb_strtolower($search);
                $haystack = mb_strtolower(implode(' ', [
                    $goal['title'] ?? '',
                    str_replace('_', ' ', $goal['metric'] ?? ''),
                    $goal['owner']['name'] ?? 'workspace',
                ]));
                if (! str_contains($haystack, $needle)) {
                    return false;
                }
            }

            return true;
        })->values()->all();

        $members = $org->users()->orderBy('users.name')->get([
            'users.id',
            'users.name',
            'users.email',
            'users.avatar_color',
            'users.title',
        ]);

        return Inertia::render('Goals/Index', [
            'goals' => $filteredGoals,
            'kpis' => [
                'activeGoals' => $activeGoals,
                'achievedGoals' => $achievedGoals,
                'avgCompletion' => $avgCompletion,
                'teamRevenueTarget' => $teamRevenueTarget,
            ],
            'members' => $members,
            'filters' => [
                'search' => $search,
                'scope' => $scope,
                'owner_id' => $ownerIdParam,
                'metric' => $metric,
                'status' => $status,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $this->validateGoal($request, $orgId, true);

        $goal = Goal::create([
            'org_id' => $orgId,
            'owner_id' => $validated['owner_id'] ?? null,
            'title' => $validated['title'],
            'metric' => $validated['metric'],
            'target_value' => $validated['target_value'],
            'period_start' => $validated['period_start'],
            'period_end' => $validated['period_end'],
            'status' => $validated['status'] ?? 'active',
        ]);

        $this->audit->record('goal.created', 'goal', $goal->id, [
            'title' => $goal->title,
            'metric' => $goal->metric,
            'target_value' => (float) $goal->target_value,
            'owner_id' => $goal->owner_id,
        ]);

        return redirect()->back()->with('success', "Goal \"{$goal->title}\" created.");
    }

    public function update(Request $request, Goal $goal): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $this->validateGoal($request, $orgId, false, $goal);

        $goal->update([
            'owner_id' => array_key_exists('owner_id', $validated) ? $validated['owner_id'] : $goal->owner_id,
            'title' => $validated['title'] ?? $goal->title,
            'metric' => $validated['metric'] ?? $goal->metric,
            'target_value' => $validated['target_value'] ?? $goal->target_value,
            'period_start' => $validated['period_start'] ?? $goal->period_start,
            'period_end' => $validated['period_end'] ?? $goal->period_end,
            'status' => $validated['status'] ?? $goal->status,
        ]);

        $this->audit->record('goal.updated', 'goal', $goal->id, [
            'title' => $goal->title,
            'metric' => $goal->metric,
            'status' => $goal->status,
            'target_value' => (float) $goal->target_value,
        ]);

        return redirect()->back()->with('success', "Goal \"{$goal->title}\" updated.");
    }

    public function destroy(Goal $goal): RedirectResponse
    {
        $id = $goal->id;
        $title = $goal->title;

        $goal->delete();

        $this->audit->record('goal.deleted', 'goal', $id, [
            'title' => $title,
        ]);

        return redirect()->back()->with('success', "Goal \"{$title}\" deleted.");
    }

    public function aiCoach(Request $request, Goal $goal): JsonResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $goal->loadMissing('owner:id,name,title');
        $progress = $goal->computeProgress();

        $scopeLabel = $goal->owner
            ? "Owner: {$goal->owner->name}"
            : 'Scope: Workspace-wide team goal';
        $metricLabel = str_replace('_', ' ', $goal->metric);
        $periodStart = $goal->period_start?->toDateString() ?? '';
        $periodEnd = $goal->period_end?->toDateString() ?? '';

        $prompt = "Provide an actionable coaching plan and next-step strategy for goal '{$goal->title}'. "
            ."Metric: {$metricLabel}. {$scopeLabel}. "
            ."Progress: {$progress['current']} of {$progress['target']} ({$progress['percentage']}%, pace: {$progress['paceStatus']}). "
            ."Period: {$periodStart} to {$periodEnd} (status: {$goal->status}). "
            .'Highlight key risks and recommend 3 concrete actions for this week.';

        try {
            $result = $this->ai->chat(
                org: $org,
                user: $request->user(),
                message: $prompt,
                contextType: 'organization',
                contextId: $org->id,
            );
        } catch (DomainException $e) {
            return response()->json([
                'message' => $e->getMessage(),
                'errors' => ['ai' => [$e->getMessage()]],
            ], 422);
        }

        $this->audit->record('goal.ai_coach', 'goal', $goal->id, [
            'title' => $goal->title,
            'percentage' => $progress['percentage'],
            'pace_status' => $progress['paceStatus'],
        ]);

        return response()->json([
            'advice' => $result['assistantMessage']->content,
            'aiQuota' => $result['aiQuota'],
            'progress' => $progress,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function validateGoal(Request $request, int $orgId, bool $isCreate, ?Goal $existing = null): array
    {
        $presence = $isCreate ? 'required' : 'sometimes';
        $startReference = $request->input('period_start') ?? $existing?->period_start?->toDateString();

        return $request->validate([
            'owner_id' => [
                'nullable',
                'integer',
                Rule::exists('organization_user', 'user_id')->where('org_id', $orgId),
            ],
            'title' => [$presence, 'required', 'string', 'max:255'],
            'metric' => [$presence, 'required', Rule::in(Goal::METRICS)],
            'target_value' => [$presence, 'required', 'numeric', 'min:1'],
            'period_start' => [$presence, 'required', 'date'],
            'period_end' => array_filter([
                $presence,
                'required',
                'date',
                $startReference ? 'after_or_equal:'.$startReference : 'after_or_equal:period_start',
            ]),
            'status' => ['sometimes', 'required', Rule::in(Goal::STATUSES)],
        ]);
    }
}

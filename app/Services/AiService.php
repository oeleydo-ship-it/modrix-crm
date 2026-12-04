<?php

namespace App\Services;

use App\Models\Activity;
use App\Models\AiConversation;
use App\Models\AiInsight;
use App\Models\AiMessage;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Deal;
use App\Models\Milestone;
use App\Models\Organization;
use App\Models\PlatformSetting;
use App\Models\Project;
use App\Models\Task;
use App\Models\User;
use DomainException;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Throwable;

class AiService
{
    public function __construct(
        private readonly AuditService $audit,
    ) {}

    /**
     * @return array{
     *     conversation: AiConversation,
     *     userMessage: AiMessage,
     *     assistantMessage: AiMessage,
     *     aiQuota: array{used: int, limit: int, remaining: int}
     * }
     */
    public function chat(
        Organization $org,
        User $user,
        string $message,
        ?string $contextType = null,
        ?int $contextId = null,
        ?int $conversationId = null
    ): array {
        $cost = 1;
        $this->assertHasCredits($org, $cost);

        $conversation = null;
        if ($conversationId !== null) {
            $conversation = AiConversation::withoutGlobalScopes()
                ->where('org_id', $org->id)
                ->where('user_id', $user->id)
                ->findOrFail($conversationId);
        }

        $contextSummary = $this->resolveContextSummary($org, $contextType, $contextId);

        $history = $conversation
            ? AiMessage::withoutGlobalScopes()
                ->where('org_id', $org->id)
                ->where('conversation_id', $conversation->id)
                ->orderBy('id')
                ->get()
                ->take(-8)
                ->map(fn (AiMessage $m) => ['role' => $m->role, 'content' => $m->content])
                ->values()
                ->all()
            : [];

        $aiResult = $this->generateChatReply($org, $message, $contextSummary, $history);

        if (! $org->consumeAiCredits($cost)) {
            throw new DomainException($this->exhaustedMessage($org), 422);
        }

        [$conversation, $userMessage, $assistantMessage] = DB::transaction(
            function () use ($org, $user, $conversation, $message, $contextType, $contextId, $aiResult, $cost) {
                if (! $conversation) {
                    $conversation = AiConversation::withoutGlobalScopes()->create([
                        'org_id' => $org->id,
                        'user_id' => $user->id,
                        'title' => Str::limit(trim($message), 60),
                        'context_type' => $contextType,
                        'context_id' => $contextId,
                    ]);
                } elseif ($contextType && $contextId && ! $conversation->context_type) {
                    $conversation->update([
                        'context_type' => $contextType,
                        'context_id' => $contextId,
                    ]);
                }

                $userMessage = AiMessage::withoutGlobalScopes()->create([
                    'org_id' => $org->id,
                    'conversation_id' => $conversation->id,
                    'user_id' => $user->id,
                    'context_type' => $contextType,
                    'context_id' => $contextId,
                    'role' => 'user',
                    'content' => $message,
                ]);

                $assistantMessage = AiMessage::withoutGlobalScopes()->create([
                    'org_id' => $org->id,
                    'conversation_id' => $conversation->id,
                    'user_id' => $user->id,
                    'context_type' => $contextType,
                    'context_id' => $contextId,
                    'role' => 'assistant',
                    'content' => $aiResult['content'],
                    'metadata' => [
                        'provider' => $aiResult['provider'],
                        'model' => $aiResult['model'],
                        'credits_used' => $cost,
                    ],
                ]);

                $conversation->touch();

                return [$conversation, $userMessage, $assistantMessage];
            }
        );

        $this->audit->record('ai.chat', 'ai_conversation', $conversation->id, [
            'org_id' => $org->id,
            'context_type' => $contextType,
            'context_id' => $contextId,
            'provider' => $aiResult['provider'],
        ], $user->id);

        $conversation->load(['messages' => fn ($q) => $q->orderBy('id')]);

        return [
            'conversation' => $conversation,
            'userMessage' => $userMessage,
            'assistantMessage' => $assistantMessage,
            'aiQuota' => $this->quotaPayload($org),
        ];
    }

    /**
     * @return array{
     *     deal: Deal,
     *     score: int,
     *     rationale: string,
     *     factors: list<string>,
     *     aiQuota: array{used: int, limit: int, remaining: int}
     * }
     */
    public function scoreDeal(Organization $org, Deal $deal): array
    {
        $cost = 1;
        $this->assertHasCredits($org, $cost);

        $deal->loadMissing(['company', 'contact', 'owner']);
        $latestActivity = Activity::withoutGlobalScopes()
            ->where('org_id', $org->id)
            ->where('deal_id', $deal->id)
            ->latest()
            ->first();

        $stageBase = match ($deal->stage) {
            'won' => 98,
            'lost' => 8,
            'negotiation' => 76,
            'proposal' => 60,
            'qualified' => 42,
            default => 24,
        };

        $score = $stageBase;
        $factors = ["Stage '{$deal->stage}' baseline ({$stageBase} pts)"];

        $lastTouch = $latestActivity?->created_at ?? $deal->contact?->last_contacted_at;
        if ($lastTouch) {
            $daysSince = (int) $lastTouch->diffInDays(now());
            if ($daysSince <= 3) {
                $score += 10;
                $factors[] = "Recent engagement {$daysSince}d ago (+10 pts)";
            } elseif ($daysSince <= 7) {
                $score += 5;
                $factors[] = "Active touchpoint {$daysSince}d ago (+5 pts)";
            } elseif ($daysSince > 14) {
                $score -= 10;
                $factors[] = "Stale engagement ({$daysSince}d since last touch, -10 pts)";
            }
        } else {
            $score -= 8;
            $factors[] = 'No logged deal activity (-8 pts)';
        }

        $value = (float) $deal->value;
        if ($value >= 100000 && in_array($deal->stage, ['proposal', 'negotiation', 'won'], true)) {
            $score += 4;
            $factors[] = 'High-value late-stage executive focus (+4 pts)';
        } elseif ($value >= 100000) {
            $score -= 3;
            $factors[] = 'Enterprise deal cycle complexity (-3 pts)';
        } elseif ($value > 0 && $value < 50000) {
            $score += 4;
            $factors[] = 'Streamlined mid-market ticket size (+4 pts)';
        }

        if ($deal->expected_close_date) {
            $daysToClose = (int) now()->startOfDay()->diffInDays($deal->expected_close_date->startOfDay(), false);
            if ($daysToClose < 0 && ! in_array($deal->stage, ['won', 'lost'], true)) {
                $score -= 12;
                $factors[] = 'Expected close date passed (-12 pts)';
            } elseif ($daysToClose >= 0 && $daysToClose <= 14 && in_array($deal->stage, ['proposal', 'negotiation'], true)) {
                $score += 6;
                $factors[] = "Target close in {$daysToClose}d (+6 pts)";
            }
        } else {
            $score -= 4;
            $factors[] = 'Missing expected close date (-4 pts)';
        }

        if ($deal->contact && $deal->contact->lead_score >= 80) {
            $score += 6;
            $factors[] = "Strong stakeholder lead score {$deal->contact->lead_score} (+6 pts)";
        }

        if ($deal->stage === 'won') {
            $score = 100;
        } elseif ($deal->stage === 'lost') {
            $score = max(0, min(15, $score));
        } else {
            $score = max(5, min(95, $score));
        }

        $rationale = $this->buildDealRationale($org, $deal, $score, $factors);

        if (! $org->consumeAiCredits($cost)) {
            throw new DomainException($this->exhaustedMessage($org), 422);
        }

        $deal->update(['ai_win_score' => $score]);

        $this->audit->record('ai.deal_scored', 'deal', $deal->id, [
            'org_id' => $org->id,
            'score' => $score,
        ]);

        return [
            'deal' => $deal->fresh(['company', 'contact', 'owner']),
            'score' => $score,
            'rationale' => $rationale,
            'factors' => $factors,
            'aiQuota' => $this->quotaPayload($org),
        ];
    }

    /**
     * @return array{
     *     project: Project,
     *     milestones: list<Milestone>,
     *     tasks: list<Task>,
     *     aiQuota: array{used: int, limit: int, remaining: int}
     * }
     */
    public function generateProjectPlan(Organization $org, Project $project): array
    {
        $cost = 2;
        $this->assertHasCredits($org, $cost);

        $project->loadMissing(['company', 'deal', 'owner']);

        $blueprint = $this->generatePlanBlueprint($org, $project);

        if (! $org->consumeAiCredits($cost)) {
            throw new DomainException($this->exhaustedMessage($org), 422);
        }

        $baseDate = $project->start_date ? Carbon::parse($project->start_date) : now();
        $endDate = $project->due_date ? Carbon::parse($project->due_date) : $baseDate->copy()->addDays(30);
        $totalSpanDays = max(14, (int) $baseDate->diffInDays($endDate));

        [$createdMilestones, $createdTasks] = DB::transaction(
            function () use ($org, $project, $blueprint, $baseDate, $totalSpanDays) {
                $milestones = [];
                $tasks = [];
                $position = (int) (Task::withoutGlobalScopes()
                    ->where('org_id', $org->id)
                    ->where('project_id', $project->id)
                    ->max('position') ?? 0);

                $milestoneCount = max(1, count($blueprint));

                foreach ($blueprint as $mIdx => $mSpec) {
                    $fraction = ($mIdx + 1) / $milestoneCount;
                    $milestoneDue = $baseDate->copy()->addDays((int) round($totalSpanDays * $fraction));

                    $milestone = Milestone::withoutGlobalScopes()->create([
                        'org_id' => $org->id,
                        'project_id' => $project->id,
                        'title' => $mSpec['title'],
                        'due_date' => $milestoneDue->toDateString(),
                        'completed' => false,
                    ]);
                    $milestones[] = $milestone;

                    foreach ($mSpec['tasks'] as $tIdx => $tSpec) {
                        $position++;
                        $taskOffsetDays = max(1, (int) round(($totalSpanDays * $fraction) - (count($mSpec['tasks']) - $tIdx) * 2));
                        $taskDue = $baseDate->copy()->addDays($taskOffsetDays);

                        $tasks[] = Task::withoutGlobalScopes()->create([
                            'org_id' => $org->id,
                            'project_id' => $project->id,
                            'milestone_id' => $milestone->id,
                            'assignee_id' => $project->owner_id,
                            'title' => $tSpec['title'],
                            'description' => $tSpec['description'],
                            'status' => 'todo',
                            'priority' => $tSpec['priority'],
                            'due_date' => $taskDue->toDateString(),
                            'estimated_hours' => $tSpec['estimated_hours'],
                            'logged_hours' => 0,
                            'tags' => $tSpec['tags'],
                            'position' => $position,
                        ]);
                    }
                }

                return [$milestones, $tasks];
            }
        );

        $this->audit->record('ai.project_plan_generated', 'project', $project->id, [
            'org_id' => $org->id,
            'milestones_created' => count($createdMilestones),
            'tasks_created' => count($createdTasks),
        ]);

        return [
            'project' => $project->fresh(),
            'milestones' => $createdMilestones,
            'tasks' => $createdTasks,
            'aiQuota' => $this->quotaPayload($org),
        ];
    }

    /**
     * @return array{
     *     created: list<AiInsight>,
     *     insights: Collection<int, AiInsight>,
     *     aiQuota: array{used: int, limit: int, remaining: int}
     * }
     */
    public function scanWorkspaceInsights(Organization $org): array
    {
        $cost = 1;
        $this->assertHasCredits($org, $cost);

        $candidates = [];

        // 1. Stale or past-due active deals
        $activeDeals = Deal::withoutGlobalScopes()
            ->where('org_id', $org->id)
            ->whereNotIn('stage', ['won', 'lost'])
            ->with(['company', 'contact'])
            ->get();

        foreach ($activeDeals as $deal) {
            $lastActivity = Activity::withoutGlobalScopes()
                ->where('org_id', $org->id)
                ->where('deal_id', $deal->id)
                ->latest()
                ->first();

            $referenceDate = $lastActivity?->created_at ?? $deal->updated_at;
            $daysStale = $referenceDate ? (int) $referenceDate->diffInDays(now()) : 0;
            $pastDue = $deal->expected_close_date && $deal->expected_close_date->isPast();

            if ($daysStale >= 7 || $pastDue) {
                $companyLabel = $deal->company?->name ?? 'prospect';
                $candidates[] = [
                    'entity_type' => 'deal',
                    'entity_id' => $deal->id,
                    'category' => 'risk_alert',
                    'title' => "Stale Deal Alert: {$deal->title}",
                    'summary' => $pastDue
                        ? "Target close date ({$deal->expected_close_date->toDateString()}) has passed for {$companyLabel} (\$".number_format((float) $deal->value).'). Schedule an executive checkpoint to confirm next steps.'
                        : "No logged touchpoint for {$daysStale} days on {$deal->title} (\$".number_format((float) $deal->value)." in {$deal->stage}). Send a value recap to maintain momentum.",
                    'confidence' => $pastDue ? 90 : 83,
                ];
            }
        }

        // 2. High-score leads not recently contacted
        $highScoreContacts = Contact::withoutGlobalScopes()
            ->where('org_id', $org->id)
            ->where('lead_score', '>=', 70)
            ->whereNotIn('lead_status', ['customer', 'churned'])
            ->with('company')
            ->get();

        foreach ($highScoreContacts as $contact) {
            $daysSinceContact = $contact->last_contacted_at
                ? (int) $contact->last_contacted_at->diffInDays(now())
                : 99;

            if ($contact->lead_status === 'new' || $daysSinceContact >= 7) {
                $companyName = $contact->company?->name ?? 'their organization';
                $candidates[] = [
                    'entity_type' => 'contact',
                    'entity_id' => $contact->id,
                    'category' => 'next_best_action',
                    'title' => "High-Intent Lead Ready: {$contact->name}",
                    'summary' => "{$contact->name} ({$companyName}) carries a {$contact->lead_score}/100 lead score with status '{$contact->lead_status}' and no outreach in {$daysSinceContact} days. Prioritize personalized outreach.",
                    'confidence' => 87,
                ];
            }
        }

        // 3. Overdue tasks
        $overdueTasks = Task::withoutGlobalScopes()
            ->where('org_id', $org->id)
            ->where('status', '!=', 'done')
            ->whereNotNull('due_date')
            ->whereDate('due_date', '<', now()->toDateString())
            ->with('project')
            ->get();

        foreach ($overdueTasks as $task) {
            $projectName = $task->project?->name ?? 'Project';
            $candidates[] = [
                'entity_type' => 'task',
                'entity_id' => $task->id,
                'category' => 'delivery_forecast',
                'title' => "Overdue Task: {$task->title}",
                'summary' => "Task in {$projectName} was due {$task->due_date->toDateString()} and remains in '{$task->status}'. Rebalance workload or update milestone timeline.",
                'confidence' => 92,
            ];
        }

        // 4. High-burn or at-risk projects
        $projects = Project::withoutGlobalScopes()
            ->where('org_id', $org->id)
            ->whereIn('status', ['planning', 'active'])
            ->with('tasks')
            ->get();

        foreach ($projects as $project) {
            $estimated = (float) $project->tasks->sum('estimated_hours');
            $logged = (float) $project->tasks->sum('logged_hours');
            $burnRatio = $estimated > 0 ? ($logged / $estimated) : 0;
            $daysLeft = $project->due_date ? (int) now()->startOfDay()->diffInDays($project->due_date->startOfDay(), false) : null;
            $openCount = $project->tasks->where('status', '!=', 'done')->count();

            if ($burnRatio >= 0.85 || ($daysLeft !== null && $daysLeft <= 10 && $openCount > 0)) {
                $pct = $estimated > 0 ? round($burnRatio * 100) : 0;
                $candidates[] = [
                    'entity_type' => 'project',
                    'entity_id' => $project->id,
                    'category' => 'delivery_forecast',
                    'title' => "Delivery Risk: {$project->name}",
                    'summary' => $burnRatio >= 0.85
                        ? "{$project->name} has logged {$logged}h of {$estimated}h estimated ({$pct}% burn) with {$openCount} open tasks remaining."
                        : "{$project->name} is due in {$daysLeft} day(s) with {$openCount} incomplete tasks. Review critical path milestones.",
                    'confidence' => 86,
                ];
            }
        }

        if (! $org->consumeAiCredits($cost)) {
            throw new DomainException($this->exhaustedMessage($org), 422);
        }

        $created = [];
        foreach ($candidates as $candidate) {
            $exists = AiInsight::withoutGlobalScopes()
                ->where('org_id', $org->id)
                ->where('dismissed', false)
                ->where('entity_type', $candidate['entity_type'])
                ->where('entity_id', $candidate['entity_id'])
                ->where('category', $candidate['category'])
                ->exists();

            if (! $exists) {
                $created[] = AiInsight::withoutGlobalScopes()->create([
                    'org_id' => $org->id,
                    'entity_type' => $candidate['entity_type'],
                    'entity_id' => $candidate['entity_id'],
                    'category' => $candidate['category'],
                    'title' => $candidate['title'],
                    'summary' => $candidate['summary'],
                    'confidence' => $candidate['confidence'],
                    'dismissed' => false,
                ]);
            }
        }

        // Ensure a fresh scan on a healthy workspace still surfaces a non-duplicate summary if none exist
        if ($created === []) {
            $hasAnyActive = AiInsight::withoutGlobalScopes()
                ->where('org_id', $org->id)
                ->where('dismissed', false)
                ->exists();

            if (! $hasAnyActive) {
                $pipelineTotal = (float) Deal::withoutGlobalScopes()
                    ->where('org_id', $org->id)
                    ->whereNotIn('stage', ['won', 'lost'])
                    ->sum('value');

                $created[] = AiInsight::withoutGlobalScopes()->create([
                    'org_id' => $org->id,
                    'entity_type' => 'organization',
                    'entity_id' => $org->id,
                    'category' => 'pipeline_health',
                    'title' => 'Workspace Pipeline & Delivery Scan Healthy',
                    'summary' => 'Active open pipeline stands at $'.number_format($pipelineTotal)." across {$activeDeals->count()} deals and {$projects->count()} active projects with no critical overdue blockers detected.",
                    'confidence' => 88,
                    'dismissed' => false,
                ]);
            }
        }

        $this->audit->record('ai.insights_scanned', 'organization', $org->id, [
            'org_id' => $org->id,
            'created_count' => count($created),
        ]);

        $insights = AiInsight::withoutGlobalScopes()
            ->where('org_id', $org->id)
            ->where('dismissed', false)
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->get();

        return [
            'created' => $created,
            'insights' => $insights,
            'aiQuota' => $this->quotaPayload($org),
        ];
    }

    private function assertHasCredits(Organization $org, int $cost): void
    {
        if (! $org->hasAiCredits($cost)) {
            throw new DomainException($this->exhaustedMessage($org), 422);
        }
    }

    private function exhaustedMessage(Organization $org): string
    {
        return "AI credit limit reached ({$org->ai_credits_used}/{$org->ai_credits_limit}). Upgrade your workspace plan in Settings to continue.";
    }

    /**
     * @return array{used: int, limit: int, remaining: int}
     */
    private function quotaPayload(Organization $org): array
    {
        $used = (int) $org->ai_credits_used;
        $limit = (int) $org->ai_credits_limit;

        return [
            'used' => $used,
            'limit' => $limit,
            'remaining' => max(0, $limit - $used),
        ];
    }

    /**
     * @return array{label: string, facts: list<string>, summary: string}
     */
    private function resolveContextSummary(Organization $org, ?string $contextType, ?int $contextId): array
    {
        if ($contextType && $contextId) {
            if ($contextType === 'deal') {
                $deal = Deal::withoutGlobalScopes()
                    ->where('org_id', $org->id)
                    ->with(['company', 'contact', 'owner'])
                    ->find($contextId);
                if ($deal) {
                    $activities = Activity::withoutGlobalScopes()
                        ->where('org_id', $org->id)
                        ->where('deal_id', $deal->id)
                        ->latest()
                        ->limit(5)
                        ->get();
                    $facts = [
                        "Deal: {$deal->title}",
                        'Value: $'.number_format((float) $deal->value, 2),
                        "Stage: {$deal->stage} (probability {$deal->probability}%, AI win score: ".($deal->ai_win_score ?? 'unscored').')',
                        'Company: '.($deal->company?->name ?? 'Unlinked'),
                        'Primary Contact: '.($deal->contact ? "{$deal->contact->name} ({$deal->contact->role_title})" : 'Unlinked'),
                        'Expected Close: '.($deal->expected_close_date?->toDateString() ?? 'Not set'),
                        'Recent Activities: '.($activities->isNotEmpty() ? $activities->pluck('subject')->implode('; ') : 'None logged'),
                    ];

                    return [
                        'label' => "Deal: {$deal->title}",
                        'facts' => $facts,
                        'summary' => implode("\n", $facts),
                    ];
                }
            }

            if ($contextType === 'contact') {
                $contact = Contact::withoutGlobalScopes()
                    ->where('org_id', $org->id)
                    ->with(['company', 'deals', 'owner'])
                    ->find($contextId);
                if ($contact) {
                    $activities = Activity::withoutGlobalScopes()
                        ->where('org_id', $org->id)
                        ->where('contact_id', $contact->id)
                        ->latest()
                        ->limit(5)
                        ->get();
                    $facts = [
                        "Contact: {$contact->name} (".($contact->role_title ?? 'Stakeholder').')',
                        'Company: '.($contact->company?->name ?? 'Unassigned'),
                        "Lead Status: {$contact->lead_status} | Lead Score: {$contact->lead_score}/100",
                        'Linked Deals: '.($contact->deals->isNotEmpty() ? $contact->deals->map(fn (Deal $d) => "{$d->title} (\${$d->value}, {$d->stage})")->implode('; ') : 'None'),
                        'Last Contacted: '.($contact->last_contacted_at?->toDateString() ?? 'Never'),
                        'Recent Activities: '.($activities->isNotEmpty() ? $activities->pluck('subject')->implode('; ') : 'None'),
                    ];

                    return [
                        'label' => "Contact: {$contact->name}",
                        'facts' => $facts,
                        'summary' => implode("\n", $facts),
                    ];
                }
            }

            if ($contextType === 'company') {
                $company = Company::withoutGlobalScopes()
                    ->where('org_id', $org->id)
                    ->with(['contacts', 'deals', 'projects'])
                    ->find($contextId);
                if ($company) {
                    $facts = [
                        "Company: {$company->name} (".($company->industry ?? 'General').')',
                        'ARR: $'.number_format((float) $company->arr, 2).' | Size: '.($company->size ?? 'Unknown'),
                        "Contacts: {$company->contacts->count()}, Deals: {$company->deals->count()}, Projects: {$company->projects->count()}",
                    ];

                    return [
                        'label' => "Company: {$company->name}",
                        'facts' => $facts,
                        'summary' => implode("\n", $facts),
                    ];
                }
            }

            if ($contextType === 'project') {
                $project = Project::withoutGlobalScopes()
                    ->where('org_id', $org->id)
                    ->with(['company', 'deal', 'milestones', 'tasks', 'timeEntries'])
                    ->find($contextId);
                if ($project) {
                    $openTasks = $project->tasks->where('status', '!=', 'done')->count();
                    $doneTasks = $project->tasks->where('status', 'done')->count();
                    $loggedHours = (float) $project->timeEntries->sum('hours');
                    $estimatedHours = (float) $project->tasks->sum('estimated_hours');
                    $facts = [
                        "Project: {$project->name} (Status: {$project->status}, Priority: {$project->priority})",
                        'Client: '.($project->company?->name ?? 'Internal').' | Budget: $'.number_format((float) $project->budget, 2),
                        "Tasks: {$doneTasks} done / {$openTasks} open | Milestones: {$project->milestones->count()}",
                        "Hours: {$loggedHours}h logged / {$estimatedHours}h estimated",
                        'Due Date: '.($project->due_date?->toDateString() ?? 'Not set'),
                    ];

                    return [
                        'label' => "Project: {$project->name}",
                        'facts' => $facts,
                        'summary' => implode("\n", $facts),
                    ];
                }
            }

            if ($contextType === 'task') {
                $task = Task::withoutGlobalScopes()
                    ->where('org_id', $org->id)
                    ->with(['project', 'milestone', 'assignee', 'subtasks'])
                    ->find($contextId);
                if ($task) {
                    $facts = [
                        "Task: {$task->title} (Status: {$task->status}, Priority: {$task->priority})",
                        'Project: '.($task->project?->name ?? 'Unknown'),
                        'Assignee: '.($task->assignee?->name ?? 'Unassigned'),
                        "Hours: {$task->logged_hours}h logged / {$task->estimated_hours}h estimated | Subtasks: {$task->subtasks->count()}",
                        'Due Date: '.($task->due_date?->toDateString() ?? 'Not set'),
                    ];

                    return [
                        'label' => "Task: {$task->title}",
                        'facts' => $facts,
                        'summary' => implode("\n", $facts),
                    ];
                }
            }
        }

        // Workspace-wide fallback summary
        $openDeals = Deal::withoutGlobalScopes()
            ->where('org_id', $org->id)
            ->whereNotIn('stage', ['won', 'lost'])
            ->orderByDesc('value')
            ->get();
        $wonValue = (float) Deal::withoutGlobalScopes()
            ->where('org_id', $org->id)
            ->where('stage', 'won')
            ->sum('value');
        $activeProjects = Project::withoutGlobalScopes()
            ->where('org_id', $org->id)
            ->whereIn('status', ['planning', 'active'])
            ->get();
        $openTasksCount = Task::withoutGlobalScopes()
            ->where('org_id', $org->id)
            ->where('status', '!=', 'done')
            ->count();
        $overdueTasksCount = Task::withoutGlobalScopes()
            ->where('org_id', $org->id)
            ->where('status', '!=', 'done')
            ->whereNotNull('due_date')
            ->whereDate('due_date', '<', now()->toDateString())
            ->count();

        $topDealSummary = $openDeals->take(3)
            ->map(fn (Deal $d) => "{$d->title} (\$".number_format((float) $d->value).", {$d->stage})")
            ->implode('; ');

        $facts = [
            "Workspace: {$org->name} (Plan: {$org->plan})",
            'Open Pipeline: $'.number_format((float) $openDeals->sum('value'))." across {$openDeals->count()} deals | Won Revenue: \$".number_format($wonValue),
            'Top Active Deals: '.($topDealSummary ?: 'None'),
            "Active Projects: {$activeProjects->count()} | Open Tasks: {$openTasksCount} ({$overdueTasksCount} overdue)",
        ];

        return [
            'label' => "Workspace: {$org->name}",
            'facts' => $facts,
            'summary' => implode("\n", $facts),
        ];
    }

    /**
     * Test connectivity against a specific AI provider.
     *
     * @return array{
     *     ok: bool,
     *     provider: string,
     *     model: string,
     *     reply: ?string,
     *     latency_ms: int,
     *     error: ?string
     * }
     */
    public function testConnection(string $provider, string $apiKey, string $model, ?string $baseUrl = null): array
    {
        $catalog = PlatformSetting::aiProviderCatalog();
        if (! isset($catalog[$provider])) {
            return [
                'ok' => false,
                'provider' => $provider,
                'model' => $model,
                'reply' => null,
                'latency_ms' => 0,
                'error' => "Unsupported AI provider: {$provider}.",
            ];
        }

        $trimmedKey = trim($apiKey);
        $resolvedModel = trim($model) !== '' ? trim($model) : $catalog[$provider]['default_model'];
        $resolvedBaseUrl = ($baseUrl !== null && trim($baseUrl) !== '')
            ? trim($baseUrl)
            : $catalog[$provider]['default_base_url'];

        if ($trimmedKey === '') {
            return [
                'ok' => false,
                'provider' => $provider,
                'model' => $resolvedModel,
                'reply' => null,
                'latency_ms' => 0,
                'error' => 'API key is required to test the connection.',
            ];
        }

        $result = $this->callLlm(
            [
                'provider' => $provider,
                'model' => $resolvedModel,
                'api_key' => $trimmedKey,
                'base_url' => $resolvedBaseUrl,
                'temperature' => 0.0,
                'max_tokens' => 64,
            ],
            'You are a health-check probe. Respond concisely.',
            [['role' => 'user', 'content' => 'Reply with: OK']],
            ['timeout' => 15]
        );

        return [
            'ok' => $result['ok'],
            'provider' => $provider,
            'model' => $resolvedModel,
            'reply' => $result['content'],
            'latency_ms' => $result['latency_ms'],
            'error' => $result['error'],
        ];
    }

    /**
     * Build the safe Inertia payload for a workspace's AI Connection settings.
     *
     * @return array<string, mixed>
     */
    public function workspaceConnectionView(Organization $org): array
    {
        $aiConfig = $this->safePlatformAiConfig();
        $conn = $this->rawWorkspaceConnection($org);
        $catalog = PlatformSetting::aiProviderCatalog();

        $mode = in_array($conn['mode'] ?? '', ['superadmin', 'custom', 'disabled'], true)
            ? (string) $conn['mode']
            : 'superadmin';

        $superadminProviders = [];
        $configuredSuperadminIds = [];

        foreach ($aiConfig['providers'] as $p) {
            $configured = (bool) $p['enabled'] && (bool) $p['has_key'];
            if ($configured) {
                $configuredSuperadminIds[] = $p['id'];
            }
            $superadminProviders[] = [
                'id' => $p['id'],
                'name' => $p['name'],
                'enabled' => (bool) $p['enabled'],
                'configured' => $configured,
                'model' => $p['model'],
                'suggested_models' => $p['suggested_models'],
            ];
        }

        $selectedProvider = in_array($conn['provider'] ?? '', PlatformSetting::AI_PROVIDERS, true)
            ? (string) $conn['provider']
            : $aiConfig['default_provider'];

        $defaultModel = $catalog[$selectedProvider]['default_model'] ?? 'gpt-4o-mini';
        foreach ($superadminProviders as $sp) {
            if ($sp['id'] === $selectedProvider) {
                $defaultModel = $sp['model'];
                break;
            }
        }

        $decryptedCustomKey = $this->decryptCustomKey($conn['custom_api_key_encrypted'] ?? null);
        $hasCustomKey = $decryptedCustomKey !== '';

        $connected = match ($mode) {
            'disabled' => false,
            'custom' => (bool) $aiConfig['allow_workspace_override'] && $hasCustomKey,
            default => (bool) $aiConfig['enabled'] && $configuredSuperadminIds !== [],
        };

        return [
            'platform_enabled' => (bool) $aiConfig['enabled'],
            'allow_workspace_override' => (bool) $aiConfig['allow_workspace_override'],
            'default_provider' => $aiConfig['default_provider'],
            'superadmin_providers' => $superadminProviders,
            'workspace' => [
                'mode' => $mode,
                'connected' => $connected,
                'provider' => $selectedProvider,
                'model' => trim((string) ($conn['model'] ?? '')) ?: $defaultModel,
                'has_custom_key' => $hasCustomKey,
                'custom_key_preview' => PlatformSetting::maskSecret($decryptedCustomKey) ?? '',
                'connected_at' => $conn['connected_at'] ?? null,
            ],
        ];
    }

    /**
     * Resolve effective AI provider/credentials for a workspace.
     *
     * @return array{
     *     mode: string,
     *     source: string,
     *     provider: string,
     *     model: string,
     *     api_key: string,
     *     base_url: string,
     *     temperature: float,
     *     max_tokens: int,
     *     system_prompt_prefix: string
     * }
     */
    public function resolveWorkspaceAiConfig(Organization $org): array
    {
        $conn = $this->rawWorkspaceConnection($org);
        $mode = in_array($conn['mode'] ?? '', ['superadmin', 'custom', 'disabled'], true)
            ? (string) $conn['mode']
            : 'superadmin';

        $aiConfig = $this->safePlatformAiConfig();
        $temperature = (float) ($aiConfig['temperature'] ?? 0.4);
        $maxTokens = (int) ($aiConfig['max_tokens'] ?? 1024);
        $prefix = (string) ($aiConfig['system_prompt_prefix'] ?? '');

        if ($mode === 'disabled') {
            return [
                'mode' => 'disabled',
                'source' => 'disabled',
                'provider' => 'disabled',
                'model' => 'deterministic-crm-v1',
                'api_key' => '',
                'base_url' => '',
                'temperature' => $temperature,
                'max_tokens' => $maxTokens,
                'system_prompt_prefix' => $prefix,
            ];
        }

        $providersById = [];
        foreach ($aiConfig['providers'] as $p) {
            $providersById[$p['id']] = $p;
        }

        if ($mode === 'custom' && ($aiConfig['allow_workspace_override'] ?? true)) {
            $customKey = $this->decryptCustomKey($conn['custom_api_key_encrypted'] ?? null);
            if ($customKey !== '') {
                $provider = in_array($conn['provider'] ?? '', PlatformSetting::AI_PROVIDERS, true)
                    ? (string) $conn['provider']
                    : (string) $aiConfig['default_provider'];
                $meta = $providersById[$provider] ?? $providersById['openai'];
                $model = trim((string) ($conn['model'] ?? '')) ?: (string) $meta['model'];

                return [
                    'mode' => 'custom',
                    'source' => 'custom',
                    'provider' => $provider,
                    'model' => $model,
                    'api_key' => $customKey,
                    'base_url' => (string) $meta['base_url'],
                    'temperature' => $temperature,
                    'max_tokens' => $maxTokens,
                    'system_prompt_prefix' => $prefix,
                ];
            }
        }

        if ($aiConfig['enabled']) {
            $candidates = [];
            if (in_array($conn['provider'] ?? '', PlatformSetting::AI_PROVIDERS, true)) {
                $candidates[] = (string) $conn['provider'];
            }
            $candidates[] = (string) $aiConfig['default_provider'];
            foreach (PlatformSetting::AI_PROVIDERS as $id) {
                $candidates[] = $id;
            }

            foreach (array_values(array_unique($candidates)) as $candidateId) {
                $meta = $providersById[$candidateId] ?? null;
                if (! $meta || ! $meta['enabled'] || empty($meta['api_key'])) {
                    continue;
                }

                $model = ($candidateId === ($conn['provider'] ?? '') && trim((string) ($conn['model'] ?? '')) !== '')
                    ? trim((string) $conn['model'])
                    : (string) $meta['model'];

                return [
                    'mode' => 'superadmin',
                    'source' => 'superadmin',
                    'provider' => $candidateId,
                    'model' => $model,
                    'api_key' => (string) $meta['api_key'],
                    'base_url' => (string) $meta['base_url'],
                    'temperature' => $temperature,
                    'max_tokens' => $maxTokens,
                    'system_prompt_prefix' => $prefix,
                ];
            }

            $openAiEnv = config('services.openai.key') ?: env('OPENAI_API_KEY');
            if (is_string($openAiEnv) && $openAiEnv !== '') {
                return [
                    'mode' => 'superadmin',
                    'source' => 'env',
                    'provider' => 'openai',
                    'model' => (string) (env('OPENAI_MODEL') ?: ($providersById['openai']['model'] ?? 'gpt-4o-mini')),
                    'api_key' => $openAiEnv,
                    'base_url' => (string) ($providersById['openai']['base_url'] ?? 'https://api.openai.com/v1/chat/completions'),
                    'temperature' => $temperature,
                    'max_tokens' => $maxTokens,
                    'system_prompt_prefix' => $prefix,
                ];
            }

            $geminiEnv = config('services.gemini.key') ?: env('GEMINI_API_KEY');
            if (is_string($geminiEnv) && $geminiEnv !== '') {
                return [
                    'mode' => 'superadmin',
                    'source' => 'env',
                    'provider' => 'gemini',
                    'model' => (string) (env('GEMINI_MODEL') ?: ($providersById['gemini']['model'] ?? 'gemini-2.0-flash')),
                    'api_key' => $geminiEnv,
                    'base_url' => (string) ($providersById['gemini']['base_url'] ?? 'https://generativelanguage.googleapis.com/v1beta'),
                    'temperature' => $temperature,
                    'max_tokens' => $maxTokens,
                    'system_prompt_prefix' => $prefix,
                ];
            }
        }

        return [
            'mode' => $mode,
            'source' => 'local',
            'provider' => 'modrix-local',
            'model' => 'deterministic-crm-v1',
            'api_key' => '',
            'base_url' => '',
            'temperature' => $temperature,
            'max_tokens' => $maxTokens,
            'system_prompt_prefix' => $prefix,
        ];
    }

    /**
     * Execute a reusable workspace-scoped LLM prompt using SuperAdmin or workspace BYOK AI.
     *
     * @param  array<string, mixed>  $options
     * @return array{ok: bool, content: ?string, provider: string, model: string, error: ?string}
     */
    public function promptForWorkspace(
        Organization $org,
        string $systemPrompt,
        string $userPrompt,
        array $options = []
    ): array {
        $resolved = $this->resolveWorkspaceAiConfig($org);
        if ($resolved['mode'] === 'disabled' || $resolved['api_key'] === '') {
            return [
                'ok' => false,
                'content' => null,
                'provider' => $resolved['provider'],
                'model' => $resolved['model'],
                'error' => 'No live AI provider configured.',
            ];
        }

        return $this->callLlm(
            $resolved,
            $systemPrompt,
            [['role' => 'user', 'content' => $userPrompt]],
            $options
        );
    }

    /**
     * Generate an email marketing campaign draft (subject, preview_text, body) via the workspace AI provider
     * with a deterministic local template fallback if AI is unconfigured or fails.
     *
     * @param  array<string, mixed>  $input
     * @return array{subject: string, preview_text: string, body: string, source: string, provider: string, model: string}
     */
    public function generateEmailCampaign(Organization $org, array $input): array
    {
        $messageType = trim((string) ($input['message_type'] ?? 'newsletter')) ?: 'newsletter';
        $tone = trim((string) ($input['tone'] ?? 'professional')) ?: 'professional';
        $length = trim((string) ($input['length'] ?? 'medium')) ?: 'medium';
        $promptText = trim((string) ($input['prompt'] ?? ''));
        $audienceSummary = trim((string) ($input['audience_summary'] ?? 'CRM contacts and leads')) ?: 'CRM contacts and leads';

        $resolved = $this->resolveWorkspaceAiConfig($org);

        if ($resolved['mode'] !== 'disabled' && $resolved['api_key'] !== '') {
            $lengthGuide = match ($length) {
                'short' => 'Keep the body concise (2 short paragraphs, ~70-110 words).',
                'long', 'detailed' => 'Write a detailed, thorough email (4-5 structured paragraphs with clear value points, ~220-320 words).',
                default => 'Write a balanced email (3 clear paragraphs, ~120-180 words).',
            };

            $prefix = trim((string) ($resolved['system_prompt_prefix'] ?? ''));
            $systemPrompt = ($prefix !== '' ? "{$prefix}\n\n" : '')
                ."You are an expert B2B email marketing copywriter for '{$org->name}'. "
                .'Output strictly valid JSON with exactly three string keys: "subject", "preview_text", and "body". '
                .'Keep "preview_text" under 110 characters. '
                .'Incorporate CRM merge tags naturally where appropriate: {{contact.name}}, {{company.name}}, {{sender.name}}, {{workspace.name}}. '
                .'Do not include markdown code fences or commentary outside the JSON object.';

            $userPrompt = "Create an email marketing campaign with these parameters:\n"
                ."- Message Type: {$messageType}\n"
                ."- Tone: {$tone}\n"
                ."- Length: {$length} ({$lengthGuide})\n"
                ."- Target Audience: {$audienceSummary}\n"
                .'- Brief / Goal: '.($promptText !== '' ? $promptText : 'Share a helpful, high-converting update and invite the recipient to reply or book time.');

            $result = $this->callLlm(
                $resolved,
                $systemPrompt,
                [['role' => 'user', 'content' => $userPrompt]],
                ['timeout' => 25, 'temperature' => 0.6, 'max_tokens' => 1200, 'json_mode' => true]
            );

            if ($result['ok'] && is_string($result['content']) && $result['content'] !== '') {
                $clean = preg_replace('/^```(?:json)?\s*|\s*```$/m', '', trim($result['content'])) ?? $result['content'];
                $decoded = json_decode(trim($clean), true);
                if (
                    is_array($decoded)
                    && ! empty($decoded['subject'])
                    && is_string($decoded['subject'])
                    && ! empty($decoded['body'])
                    && is_string($decoded['body'])
                ) {
                    return [
                        'subject' => trim($decoded['subject']),
                        'preview_text' => trim((string) ($decoded['preview_text'] ?? '')),
                        'body' => trim($decoded['body']),
                        'source' => 'ai',
                        'provider' => (string) $result['provider'],
                        'model' => (string) $result['model'],
                    ];
                }
            } else {
                Log::warning('AI email campaign generation failed, using local fallback', [
                    'provider' => $resolved['provider'],
                    'error' => $result['error'] ?? null,
                ]);
            }
        }

        return $this->localEmailCampaignTemplate(
            $org,
            $messageType,
            $tone,
            $length,
            $promptText,
            $audienceSummary
        );
    }

    /**
     * @return array{subject: string, preview_text: string, body: string, source: string, provider: string, model: string}
     */
    private function localEmailCampaignTemplate(
        Organization $org,
        string $messageType,
        string $tone,
        string $length,
        string $promptText,
        string $audienceSummary
    ): array {
        $normalizedType = Str::lower($messageType);
        $focusLine = $promptText !== ''
            ? $promptText
            : "We wanted to share a timely update from {{workspace.name}} tailored for {$audienceSummary}.";

        $greeting = Str::lower($tone) === 'casual'
            ? 'Hey {{contact.name}},'
            : 'Hi {{contact.name}},';

        $signOff = Str::lower($tone) === 'casual'
            ? "Best,\n{{sender.name}}\n{{workspace.name}}"
            : "Best regards,\n{{sender.name}}\n{{workspace.name}}";

        $templates = [
            'announcement' => [
                'subject' => 'Exciting update from {{workspace.name}} for {{company.name}}',
                'preview' => 'See what is new at {{workspace.name}} and how it helps {{company.name}}.',
                'opener' => "We have an important announcement from {{workspace.name}} that we wanted to share with you and the team at {{company.name}}.",
                'cta' => 'Reply directly to this email if you would like a quick walkthrough or have any questions.',
            ],
            'outreach' => [
                'subject' => 'Quick idea for {{company.name}} from {{workspace.name}}',
                'preview' => 'A short note for {{contact.name}} at {{company.name}}.',
                'opener' => "I hope your week is going well. We have been helping teams like {{company.name}} streamline their workflows and drive measurable results.",
                'cta' => 'Would you be open to a brief 15-minute chat next week to explore if this fits your priorities?',
            ],
            'followup' => [
                'subject' => 'Following up with {{company.name}} — next steps',
                'preview' => 'Checking in on our recent conversation with {{company.name}}.',
                'opener' => "Wanted to follow up on our recent touchpoint and make sure you have everything you need on our end.",
                'cta' => 'Let me know what timing works best for {{company.name}} to reconnect.',
            ],
            'reengagement' => [
                'subject' => 'Still on your radar at {{company.name}}?',
                'preview' => 'Checking back in from {{workspace.name}}.',
                'opener' => "It has been a little while since we last connected, and we wanted to check in with {{company.name}}.",
                'cta' => 'If priorities have shifted or you want to revisit this, just hit reply and we will take it from there.',
            ],
            'promo' => [
                'subject' => 'Special offer from {{workspace.name}} for {{company.name}}',
                'preview' => 'Limited-time opportunity curated for {{company.name}}.',
                'opener' => "We are offering a limited-time opportunity for partners and customers like {{company.name}}.",
                'cta' => 'Reply to this message to claim your spot or ask for details.',
            ],
        ];

        $selected = $templates[$normalizedType] ?? [
            'subject' => "{{workspace.name}} update for {{company.name}}",
            'preview' => "Highlights and next steps from {{workspace.name}}.",
            'opener' => "Here is the latest update from {{workspace.name}} for you and your team at {{company.name}}.",
            'cta' => 'Reply anytime if you would like to discuss how this applies to your goals.',
        ];

        $paragraphs = [$greeting, $selected['opener'], $focusLine];
        if (in_array($length, ['long', 'detailed'], true)) {
            $paragraphs[] = "For {$audienceSummary}, our focus is helping teams save time, improve visibility, and stay aligned across every milestone.";
        }
        if ($length !== 'short') {
            $paragraphs[] = $selected['cta'];
        } else {
            $paragraphs = [$greeting, "{$selected['opener']} {$focusLine}", $selected['cta']];
        }
        $paragraphs[] = $signOff;

        return [
            'subject' => $selected['subject'],
            'preview_text' => $selected['preview'],
            'body' => implode("\n\n", $paragraphs),
            'source' => 'fallback',
            'provider' => 'modrix-local',
            'model' => 'deterministic-crm-v1',
        ];
    }

    /**
     * @param  array{label: string, facts: list<string>, summary: string}  $contextSummary
     * @param  list<array{role: string, content: string}>  $history
     * @return array{content: string, provider: string, model: string}
     */
    private function generateChatReply(
        Organization $org,
        string $message,
        array $contextSummary,
        array $history
    ): array {
        $resolved = $this->resolveWorkspaceAiConfig($org);

        if ($resolved['mode'] === 'disabled') {
            return [
                'content' => $this->localChatIntelligence($message, $contextSummary),
                'provider' => 'disabled',
                'model' => 'deterministic-crm-v1',
            ];
        }

        if ($resolved['api_key'] !== '') {
            $prefix = trim($resolved['system_prompt_prefix']);
            $systemPrompt = ($prefix !== '' ? "{$prefix}\n\n" : '')
                ."You are Modrix AI Copilot for '{$org->name}', a B2B SaaS CRM and Project Delivery platform. "
                ."Use the live workspace context below to give concise, accurate, actionable advice. Reference exact numbers and entity names when available.\n\n"
                ."Context ({$contextSummary['label']}):\n{$contextSummary['summary']}";

            $turns = array_merge($history, [['role' => 'user', 'content' => $message]]);
            $result = $this->callLlm($resolved, $systemPrompt, $turns);

            if ($result['ok'] && is_string($result['content']) && $result['content'] !== '') {
                return [
                    'content' => $result['content'],
                    'provider' => $result['provider'],
                    'model' => $result['model'],
                ];
            }

            Log::warning('AI chat request failed, using local fallback', [
                'provider' => $resolved['provider'],
                'error' => $result['error'],
            ]);
        }

        return [
            'content' => $this->localChatIntelligence($message, $contextSummary),
            'provider' => 'modrix-local',
            'model' => 'deterministic-crm-v1',
        ];
    }

    /**
     * @param  array{label: string, facts: list<string>, summary: string}  $contextSummary
     */
    private function localChatIntelligence(string $message, array $contextSummary): string
    {
        $lower = Str::lower($message);
        $bullets = implode("\n", array_map(fn (string $f) => "- {$f}", $contextSummary['facts']));

        if (Str::contains($lower, ['email', 'draft', 'follow up', 'follow-up', 'outreach', 'write'])) {
            return "**Context Snapshot ({$contextSummary['label']})**\n{$bullets}\n\n"
                ."**Suggested Follow-Up Draft**\n"
                ."Subject: Next steps & alignment for {$contextSummary['label']}\n\n"
                ."Hi there,\n\n"
                ."Wanted to share a quick update and confirm our key milestones for this week. Based on our recent conversations, let's lock in a 20-minute review to finalize open items, unblock technical validation, and confirm target delivery dates.\n\n"
                .'Let me know which slot works best for your team.';
        }

        if (Str::contains($lower, ['risk', 'blocker', 'overdue', 'delay', 'concern', 'health'])) {
            return "**Risk & Delivery Analysis ({$contextSummary['label']})**\n{$bullets}\n\n"
                ."**Recommended Risk Mitigations**\n"
                ."1. Prioritize any overdue or stalled items with direct executive/owner outreach within 24 hours.\n"
                ."2. Confirm milestone dependencies and reallocate review capacity on high-priority deliverables.\n"
                .'3. Log a concrete next step with a target date to keep forecasting accurate.';
        }

        if (Str::contains($lower, ['next', 'plan', 'recommend', 'action', 'should', 'strategy'])) {
            return "**Recommended Next Actions ({$contextSummary['label']})**\n{$bullets}\n\n"
                ."**Action Plan**\n"
                ."1. **Immediate (Today):** Confirm stakeholder alignment and close any open follow-ups.\n"
                ."2. **This Week:** Validate commercial/delivery milestones and update status or win probability.\n"
                .'3. **Tracking:** Use AI Insights & Deal Scoring after logging your next touchpoint to refresh projections.';
        }

        return "**Workspace Briefing — {$contextSummary['label']}**\n{$bullets}\n\n"
            ."**Key Takeaway**\n"
            .'Everything above reflects live records in your workspace. Ask me to *draft a follow-up email*, *analyze risks*, or *outline next steps* for this context.';
    }

    /**
     * @param  list<string>  $factors
     */
    private function buildDealRationale(Organization $org, Deal $deal, int $score, array $factors): string
    {
        $resolved = $this->resolveWorkspaceAiConfig($org);
        if ($resolved['mode'] !== 'disabled' && $resolved['api_key'] !== '') {
            $result = $this->callLlm(
                $resolved,
                'Summarize this B2B deal win score in 1 concise sentence.',
                [['role' => 'user', 'content' => "Deal: {$deal->title}, Score: {$score}/100. Factors: ".implode('; ', $factors)]],
                ['timeout' => 12, 'temperature' => 0.3, 'max_tokens' => 120]
            );

            if ($result['ok'] && is_string($result['content']) && $result['content'] !== '') {
                return $result['content'];
            }
        }

        $topFactors = implode('; ', array_slice($factors, 0, 3));

        return "Score {$score}/100 driven by {$topFactors}.";
    }

    /**
     * @return list<array{
     *     title: string,
     *     tasks: list<array{title: string, description: string, priority: string, estimated_hours: float, tags: list<string>}>
     * }>
     */
    private function generatePlanBlueprint(Organization $org, Project $project): array
    {
        $resolved = $this->resolveWorkspaceAiConfig($org);
        if ($resolved['mode'] !== 'disabled' && $resolved['api_key'] !== '') {
            $prompt = "Generate a delivery plan for project '{$project->name}'. Description: "
                .($project->description ?: 'N/A').'. Client: '.($project->company?->name ?: 'Internal')
                .'. Return ONLY valid JSON with key "milestones": array of 3 objects, each having "title" (string) and "tasks" (array of 2-3 objects with "title", "description", "priority" in [low,medium,high,urgent], "estimated_hours" number, "tags" string array).';

            $result = $this->callLlm(
                $resolved,
                'You are a SaaS delivery architect. Output strictly valid JSON.',
                [['role' => 'user', 'content' => $prompt]],
                ['timeout' => 20, 'temperature' => 0.4, 'json_mode' => true]
            );

            if ($result['ok'] && is_string($result['content']) && $result['content'] !== '') {
                $clean = preg_replace('/^```(?:json)?\s*|\s*```$/m', '', trim($result['content'])) ?? $result['content'];
                $decoded = json_decode(trim($clean), true);
                if (is_array($decoded) && ! empty($decoded['milestones']) && is_array($decoded['milestones'])) {
                    $normalized = $this->sanitizeBlueprint($decoded['milestones']);
                    if ($normalized !== []) {
                        return $normalized;
                    }
                }
            } else {
                Log::warning('AI project plan generation failed, using local fallback', [
                    'provider' => $resolved['provider'],
                    'error' => $result['error'],
                ]);
            }
        }

        return $this->localPlanBlueprint($project);
    }

    /**
     * Shared multi-provider HTTP caller supporting Claude, OpenAI, DeepSeek, Kimi K3, and Gemini.
     *
     * @param  array<string, mixed>  $resolved
     * @param  list<array{role: string, content: string}>  $messages
     * @param  array<string, mixed>  $options
     * @return array{ok: bool, content: ?string, provider: string, model: string, latency_ms: int, error: ?string}
     */
    private function callLlm(array $resolved, string $systemPrompt, array $messages, array $options = []): array
    {
        $provider = (string) ($resolved['provider'] ?? 'openai');
        $model = (string) ($resolved['model'] ?? 'gpt-4o-mini');
        $apiKey = (string) ($resolved['api_key'] ?? '');
        $baseUrl = trim((string) ($resolved['base_url'] ?? ''));
        $temperature = (float) ($options['temperature'] ?? $resolved['temperature'] ?? 0.4);
        $maxTokens = (int) ($options['max_tokens'] ?? $resolved['max_tokens'] ?? 1024);
        $timeout = (int) ($options['timeout'] ?? 20);
        $startedAt = microtime(true);

        $elapsedMs = static fn (): int => (int) round((microtime(true) - $startedAt) * 1000);

        try {
            if ($provider === 'claude') {
                $endpoint = $baseUrl !== '' ? $baseUrl : 'https://api.anthropic.com/v1/messages';
                $anthropicMessages = array_values(array_map(
                    fn (array $m) => [
                        'role' => $m['role'] === 'assistant' ? 'assistant' : 'user',
                        'content' => (string) $m['content'],
                    ],
                    $messages
                ));

                $payload = [
                    'model' => $model,
                    'max_tokens' => $maxTokens,
                    'temperature' => $temperature,
                    'messages' => $anthropicMessages,
                ];
                if ($systemPrompt !== '') {
                    $payload['system'] = $systemPrompt;
                }

                $response = Http::timeout($timeout)
                    ->acceptJson()
                    ->withHeaders([
                        'x-api-key' => $apiKey,
                        'anthropic-version' => '2023-06-01',
                    ])
                    ->post($endpoint, $payload);

                if (! $response->successful()) {
                    $err = (string) (data_get($response->json(), 'error.message') ?: "HTTP {$response->status()}");

                    return ['ok' => false, 'content' => null, 'provider' => $provider, 'model' => $model, 'latency_ms' => $elapsedMs(), 'error' => $err];
                }

                $content = trim((string) data_get($response->json(), 'content.0.text'));

                return $content !== ''
                    ? ['ok' => true, 'content' => $content, 'provider' => $provider, 'model' => $model, 'latency_ms' => $elapsedMs(), 'error' => null]
                    : ['ok' => false, 'content' => null, 'provider' => $provider, 'model' => $model, 'latency_ms' => $elapsedMs(), 'error' => 'Empty response from Claude.'];
            }

            if ($provider === 'gemini') {
                $base = rtrim($baseUrl !== '' ? $baseUrl : 'https://generativelanguage.googleapis.com/v1beta', '/');
                $endpoint = str_contains($base, ':generateContent')
                    ? $base
                    : "{$base}/models/{$model}:generateContent";

                $contents = [];
                foreach ($messages as $turn) {
                    $contents[] = [
                        'role' => $turn['role'] === 'assistant' ? 'model' : 'user',
                        'parts' => [['text' => (string) $turn['content']]],
                    ];
                }

                $genConfig = [
                    'temperature' => $temperature,
                    'maxOutputTokens' => $maxTokens,
                ];
                if (! empty($options['json_mode'])) {
                    $genConfig['responseMimeType'] = 'application/json';
                }

                $payload = [
                    'contents' => $contents,
                    'generationConfig' => $genConfig,
                ];
                if ($systemPrompt !== '') {
                    $payload['systemInstruction'] = [
                        'parts' => [['text' => $systemPrompt]],
                    ];
                }

                $response = Http::timeout($timeout)
                    ->acceptJson()
                    ->post("{$endpoint}?key={$apiKey}", $payload);

                if (! $response->successful()) {
                    $err = (string) (data_get($response->json(), 'error.message') ?: "HTTP {$response->status()}");

                    return ['ok' => false, 'content' => null, 'provider' => $provider, 'model' => $model, 'latency_ms' => $elapsedMs(), 'error' => $err];
                }

                $content = trim((string) data_get($response->json(), 'candidates.0.content.parts.0.text'));

                return $content !== ''
                    ? ['ok' => true, 'content' => $content, 'provider' => $provider, 'model' => $model, 'latency_ms' => $elapsedMs(), 'error' => null]
                    : ['ok' => false, 'content' => null, 'provider' => $provider, 'model' => $model, 'latency_ms' => $elapsedMs(), 'error' => 'Empty response from Gemini.'];
            }

            // OpenAI, DeepSeek, Kimi K3 (OpenAI-compatible Chat Completions)
            $catalog = PlatformSetting::aiProviderCatalog();
            $endpoint = $baseUrl !== '' ? $baseUrl : ($catalog[$provider]['default_base_url'] ?? 'https://api.openai.com/v1/chat/completions');

            $chatMessages = array_merge(
                $systemPrompt !== '' ? [['role' => 'system', 'content' => $systemPrompt]] : [],
                array_values(array_map(fn (array $m) => ['role' => $m['role'], 'content' => (string) $m['content']], $messages))
            );

            $payload = [
                'model' => $model,
                'messages' => $chatMessages,
                'temperature' => $temperature,
                'max_tokens' => $maxTokens,
            ];
            if (! empty($options['json_mode']) && $provider === 'openai') {
                $payload['response_format'] = ['type' => 'json_object'];
            }

            $response = Http::timeout($timeout)
                ->acceptJson()
                ->withToken($apiKey)
                ->post($endpoint, $payload);

            if (! $response->successful()) {
                $err = (string) (data_get($response->json(), 'error.message') ?: "HTTP {$response->status()}");

                return ['ok' => false, 'content' => null, 'provider' => $provider, 'model' => $model, 'latency_ms' => $elapsedMs(), 'error' => $err];
            }

            $content = trim((string) data_get($response->json(), 'choices.0.message.content'));

            return $content !== ''
                ? ['ok' => true, 'content' => $content, 'provider' => $provider, 'model' => $model, 'latency_ms' => $elapsedMs(), 'error' => null]
                : ['ok' => false, 'content' => null, 'provider' => $provider, 'model' => $model, 'latency_ms' => $elapsedMs(), 'error' => "Empty response from {$provider}."];
        } catch (Throwable $e) {
            return [
                'ok' => false,
                'content' => null,
                'provider' => $provider,
                'model' => $model,
                'latency_ms' => $elapsedMs(),
                'error' => $e->getMessage(),
            ];
        }
    }

    /**
     * @return array<string, mixed>
     */
    private function safePlatformAiConfig(): array
    {
        try {
            return PlatformSetting::aiConfig(false);
        } catch (Throwable) {
            $catalog = PlatformSetting::aiProviderCatalog();
            $providers = [];
            foreach (PlatformSetting::AI_PROVIDERS as $id) {
                $meta = $catalog[$id];
                $providers[] = [
                    'id' => $id,
                    'name' => $meta['name'],
                    'description' => $meta['description'],
                    'enabled' => $id === 'openai',
                    'model' => $meta['default_model'],
                    'default_model' => $meta['default_model'],
                    'suggested_models' => $meta['suggested_models'],
                    'base_url' => $meta['default_base_url'],
                    'default_base_url' => $meta['default_base_url'],
                    'has_key' => false,
                    'key_preview' => '',
                    'api_key' => '',
                ];
            }

            return [
                'enabled' => true,
                'default_provider' => 'openai',
                'allow_workspace_override' => true,
                'temperature' => 0.4,
                'max_tokens' => 1024,
                'system_prompt_prefix' => '',
                'providers' => $providers,
            ];
        }
    }

    /**
     * @return array<string, mixed>
     */
    private function rawWorkspaceConnection(Organization $org): array
    {
        $settings = is_array($org->settings) ? $org->settings : [];

        return is_array($settings['ai_connection'] ?? null) ? $settings['ai_connection'] : [];
    }

    private function decryptCustomKey(mixed $encrypted): string
    {
        if (! is_string($encrypted) || $encrypted === '') {
            return '';
        }

        try {
            return trim(Crypt::decryptString($encrypted));
        } catch (Throwable) {
            return '';
        }
    }

    /**
     * @param  array<int, mixed>  $milestones
     * @return list<array{
     *     title: string,
     *     tasks: list<array{title: string, description: string, priority: string, estimated_hours: float, tags: list<string>}>
     * }>
     */
    private function sanitizeBlueprint(array $milestones): array
    {
        $allowedPriorities = ['low', 'medium', 'high', 'urgent'];
        $result = [];

        foreach (array_slice($milestones, 0, 3) as $m) {
            if (! is_array($m) || empty($m['title']) || empty($m['tasks']) || ! is_array($m['tasks'])) {
                continue;
            }
            $tasks = [];
            foreach (array_slice($m['tasks'], 0, 3) as $t) {
                if (! is_array($t) || empty($t['title'])) {
                    continue;
                }
                $priority = in_array($t['priority'] ?? '', $allowedPriorities, true) ? $t['priority'] : 'medium';
                $hours = max(1.0, min(80.0, (float) ($t['estimated_hours'] ?? 4)));
                $tags = is_array($t['tags'] ?? null)
                    ? array_values(array_slice(array_map('strval', $t['tags']), 0, 4))
                    : ['ai-generated'];

                $tasks[] = [
                    'title' => Str::limit((string) $t['title'], 200),
                    'description' => (string) ($t['description'] ?? 'AI-generated delivery task.'),
                    'priority' => $priority,
                    'estimated_hours' => $hours,
                    'tags' => $tags,
                ];
            }
            if ($tasks !== []) {
                $result[] = [
                    'title' => Str::limit((string) $m['title'], 200),
                    'tasks' => $tasks,
                ];
            }
        }

        return $result;
    }

    /**
     * @return list<array{
     *     title: string,
     *     tasks: list<array{title: string, description: string, priority: string, estimated_hours: float, tags: list<string>}>
     * }>
     */
    private function localPlanBlueprint(Project $project): array
    {
        $client = $project->company?->name ?? 'Stakeholder';
        $text = Str::lower($project->name.' '.($project->description ?? ''));

        if (Str::contains($text, ['security', 'hipaa', 'compliance', 'sso', 'audit', 'soc2'])) {
            return [
                [
                    'title' => 'Phase 1: Security Architecture & Access Controls',
                    'tasks' => [
                        [
                            'title' => "Confirm {$client} identity & compliance scope",
                            'description' => "Review SAML/SSO, encryption, and audit requirements for {$project->name}.",
                            'priority' => 'high',
                            'estimated_hours' => 5.0,
                            'tags' => ['security', 'discovery'],
                        ],
                        [
                            'title' => 'Configure role-based access & tenant policies',
                            'description' => 'Validate least-privilege role mapping across staging and production workspaces.',
                            'priority' => 'urgent',
                            'estimated_hours' => 8.0,
                            'tags' => ['rbac', 'compliance'],
                        ],
                    ],
                ],
                [
                    'title' => 'Phase 2: Integration Hardening & Evidence',
                    'tasks' => [
                        [
                            'title' => 'Execute penetration & API webhook verification',
                            'description' => 'Test HMAC payload signatures, rate limits, and token rotation controls.',
                            'priority' => 'high',
                            'estimated_hours' => 6.0,
                            'tags' => ['api', 'testing'],
                        ],
                        [
                            'title' => 'Compile compliance evidence & audit export packet',
                            'description' => "Deliver signed attestation report and audit log walkthrough to {$client}.",
                            'priority' => 'medium',
                            'estimated_hours' => 4.0,
                            'tags' => ['audit', 'documentation'],
                        ],
                    ],
                ],
                [
                    'title' => 'Phase 3: Production Cutover & Sign-Off',
                    'tasks' => [
                        [
                            'title' => 'Run pre-launch security readiness checklist',
                            'description' => 'Confirm monitoring alerts, backup snapshots, and incident escalation contacts.',
                            'priority' => 'high',
                            'estimated_hours' => 3.0,
                            'tags' => ['launch'],
                        ],
                        [
                            'title' => "Hold executive sign-off & handover with {$client}",
                            'description' => 'Walk through operational runbooks and transition to ongoing customer success.',
                            'priority' => 'medium',
                            'estimated_hours' => 2.5,
                            'tags' => ['handover'],
                        ],
                    ],
                ],
            ];
        }

        if (Str::contains($text, ['api', 'webhook', 'integration', 'migration', 'data', 'automation', 'mesh'])) {
            return [
                [
                    'title' => 'Phase 1: Schema Mapping & Connector Design',
                    'tasks' => [
                        [
                            'title' => "Map source-to-target schemas for {$project->name}",
                            'description' => "Document field mappings, transformation rules, and edge cases for {$client}.",
                            'priority' => 'high',
                            'estimated_hours' => 6.0,
                            'tags' => ['architecture', 'data'],
                        ],
                        [
                            'title' => 'Provision sandbox credentials & API keys',
                            'description' => 'Issue scoped API tokens and configure test webhook endpoints.',
                            'priority' => 'medium',
                            'estimated_hours' => 3.0,
                            'tags' => ['api', 'setup'],
                        ],
                    ],
                ],
                [
                    'title' => 'Phase 2: Pipeline Build & Staging Validation',
                    'tasks' => [
                        [
                            'title' => 'Implement core sync & retry error handling',
                            'description' => 'Build idempotent ingestion jobs with structured failure logging.',
                            'priority' => 'urgent',
                            'estimated_hours' => 10.0,
                            'tags' => ['engineering', 'webhooks'],
                        ],
                        [
                            'title' => 'Run end-to-end staging data reconciliation',
                            'description' => 'Verify record counts, latency benchmarks, and tenant isolation.',
                            'priority' => 'high',
                            'estimated_hours' => 5.0,
                            'tags' => ['qa', 'verification'],
                        ],
                        [
                            'title' => 'Set up observability alerts & SLA dashboard',
                            'description' => 'Configure automated failure notifications and throughput metrics.',
                            'priority' => 'medium',
                            'estimated_hours' => 4.0,
                            'tags' => ['monitoring'],
                        ],
                    ],
                ],
                [
                    'title' => 'Phase 3: Production Deployment & Enablement',
                    'tasks' => [
                        [
                            'title' => 'Execute production backfill & live cutover',
                            'description' => "Coordinate cutover window with {$client} and verify live telemetry.",
                            'priority' => 'urgent',
                            'estimated_hours' => 6.0,
                            'tags' => ['release'],
                        ],
                        [
                            'title' => 'Deliver technical runbook & team training',
                            'description' => 'Share API troubleshooting guide and complete post-launch review.',
                            'priority' => 'low',
                            'estimated_hours' => 3.0,
                            'tags' => ['enablement'],
                        ],
                    ],
                ],
            ];
        }

        return [
            [
                'title' => 'Phase 1: Kickoff & Discovery Alignment',
                'tasks' => [
                    [
                        'title' => "Conduct kickoff & success criteria review for {$project->name}",
                        'description' => "Align with {$client} stakeholders on deliverables, timeline, and communication cadence.",
                        'priority' => 'high',
                        'estimated_hours' => 4.0,
                        'tags' => ['kickoff', 'planning'],
                    ],
                    [
                        'title' => 'Audit workspace configuration & data readiness',
                        'description' => 'Verify team permissions, baseline records, and integration prerequisites.',
                        'priority' => 'medium',
                        'estimated_hours' => 5.0,
                        'tags' => ['setup'],
                    ],
                ],
            ],
            [
                'title' => 'Phase 2: Core Implementation & QA',
                'tasks' => [
                    [
                        'title' => "Build primary workflows for {$project->name}",
                        'description' => 'Configure core automations, reporting views, and stakeholder workflows.',
                        'priority' => 'urgent',
                        'estimated_hours' => 10.0,
                        'tags' => ['delivery'],
                    ],
                    [
                        'title' => 'Conduct UAT & stakeholder feedback session',
                        'description' => "Walk {$client} champions through staging workflows and capture refinements.",
                        'priority' => 'high',
                        'estimated_hours' => 4.5,
                        'tags' => ['uat', 'review'],
                    ],
                    [
                        'title' => 'Resolve UAT items & finalize documentation',
                        'description' => 'Close out QA findings and prepare team enablement materials.',
                        'priority' => 'medium',
                        'estimated_hours' => 4.0,
                        'tags' => ['qa', 'docs'],
                    ],
                ],
            ],
            [
                'title' => 'Phase 3: Launch & Post-Go-Live Review',
                'tasks' => [
                    [
                        'title' => 'Production launch & team onboarding',
                        'description' => 'Enable live workspace access and host live Q&A for end users.',
                        'priority' => 'high',
                        'estimated_hours' => 4.0,
                        'tags' => ['launch'],
                    ],
                    [
                        'title' => '7-day adoption check & KPI retrospective',
                        'description' => 'Review usage telemetry against initial success criteria and close project.',
                        'priority' => 'low',
                        'estimated_hours' => 2.5,
                        'tags' => ['retrospective'],
                    ],
                ],
            ],
        ];
    }
}

<?php

namespace App\Services;

use App\Models\Activity;
use App\Models\AdCampaign;
use App\Models\AiConversation;
use App\Models\AiInsight;
use App\Models\AiMessage;
use App\Models\Automation;
use App\Models\Company;
use App\Models\Contact;
use App\Models\ContactList;
use App\Models\Contract;
use App\Models\CreditNote;
use App\Models\Deal;
use App\Models\EmailCampaign;
use App\Models\Expense;
use App\Models\Goal;
use App\Models\Invoice;
use App\Models\LeadForm;
use App\Models\Milestone;
use App\Models\Organization;
use App\Models\PlatformSetting;
use App\Models\Project;
use App\Models\Quote;
use App\Models\Segment;
use App\Models\Sequence;
use App\Models\Subscription;
use App\Models\Task;
use App\Models\Ticket;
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

        $aiResult = $this->generateChatReply($org, $message, $contextSummary, $history, $contextType);
        $suggestedActions = $this->matchSuggestedActionsForPrompt($org, $message, $contextType, $contextId);

        if (! $org->consumeAiCredits($cost)) {
            throw new DomainException($this->exhaustedMessage($org), 422);
        }

        [$conversation, $userMessage, $assistantMessage] = DB::transaction(
            function () use ($org, $user, $conversation, $message, $contextType, $contextId, $aiResult, $suggestedActions, $cost) {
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
                        'suggested_actions' => $suggestedActions,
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
            'suggestedActions' => $suggestedActions,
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

        // 5. Overdue or pending invoices
        $unpaidInvoices = Invoice::withoutGlobalScopes()
            ->where('org_id', $org->id)
            ->whereNotIn('status', ['paid', 'void'])
            ->with('company')
            ->get();

        foreach ($unpaidInvoices as $inv) {
            $balance = max(0, (float) $inv->total - (float) $inv->amount_paid);
            $isOverdue = $inv->status === 'overdue' || ($inv->due_date && $inv->due_date->isPast());
            $clientName = $inv->company?->name ?? 'Client';

            if ($isOverdue && $balance > 0) {
                $candidates[] = [
                    'entity_type' => 'invoice',
                    'entity_id' => $inv->id,
                    'category' => 'overdue_billing',
                    'title' => "Overdue Invoice {$inv->number} ({$clientName})",
                    'summary' => "Invoice {$inv->number} has an outstanding balance of \$".number_format($balance, 2)." past due ({$inv->due_date?->toDateString()}). Dispatch a payment reminder or share the online payment link.",
                    'confidence' => 95,
                ];
            } elseif ($inv->status === 'draft' && $balance > 0) {
                $candidates[] = [
                    'entity_type' => 'invoice',
                    'entity_id' => $inv->id,
                    'category' => 'pending_billing',
                    'title' => "Draft Invoice Pending Dispatch: {$inv->number}",
                    'summary' => "Draft invoice {$inv->number} for {$clientName} (\$".number_format($balance, 2).") has not been sent yet. Issue and mark sent to start the billing cycle.",
                    'confidence' => 88,
                ];
            }
        }

        // 6. Expired or pending quotations
        $openQuotes = Quote::withoutGlobalScopes()
            ->where('org_id', $org->id)
            ->whereIn('status', ['draft', 'sent'])
            ->with('company')
            ->get();

        foreach ($openQuotes as $quote) {
            $expired = $quote->valid_until && $quote->valid_until->isPast();
            $clientName = $quote->company?->name ?? 'Prospect';
            if ($expired) {
                $candidates[] = [
                    'entity_type' => 'quote',
                    'entity_id' => $quote->id,
                    'category' => 'overdue_quote',
                    'title' => "Expired Quotation {$quote->number} ({$clientName})",
                    'summary' => "Quotation {$quote->number} (\$".number_format((float) $quote->total, 2).") expired on {$quote->valid_until?->toDateString()}. Extend validity by 14 days and follow up.",
                    'confidence' => 91,
                ];
            } elseif ($quote->status === 'draft') {
                $candidates[] = [
                    'entity_type' => 'quote',
                    'entity_id' => $quote->id,
                    'category' => 'pending_quote',
                    'title' => "Draft Quotation Ready: {$quote->number}",
                    'summary' => "Quotation {$quote->number} for {$clientName} (\$".number_format((float) $quote->total, 2).") is still in draft. Send to client for approval.",
                    'confidence' => 85,
                ];
            }
        }

        // 7. Urgent or unassigned open support tickets
        $urgentTickets = Ticket::withoutGlobalScopes()
            ->where('org_id', $org->id)
            ->whereIn('status', ['open', 'in_progress'])
            ->whereIn('priority', ['urgent', 'high'])
            ->with('company')
            ->get();

        foreach ($urgentTickets as $ticket) {
            $candidates[] = [
                'entity_type' => 'ticket',
                'entity_id' => $ticket->id,
                'category' => 'support_attention',
                'title' => "High-Priority Ticket {$ticket->number}: {$ticket->subject}",
                'summary' => "Support case {$ticket->number} ({$ticket->priority} priority, status '{$ticket->status}') requires immediate triage and customer response.",
                'confidence' => 93,
            ];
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
            'radar' => $this->buildAttentionRadar($org),
            'aiQuota' => $this->quotaPayload($org),
        ];
    }

    /**
     * Build a real-time, omniscient workspace attention radar across all modules:
     * Deals, Leads, Contacts, Companies, Invoices, Quotations, Sales, Marketing, Delivery, Tickets, and Settings.
     *
     * @return array<string, mixed>
     */
    public function buildAttentionRadar(Organization $org): array
    {
        $items = [];
        $settings = $org->resolvedSettings();
        $currency = (string) ($settings['default_currency'] ?? 'USD');

        // 1. INVOICES (Overdue, Draft/Pending, Partially Paid)
        $invoices = Invoice::withoutGlobalScopes()
            ->where('org_id', $org->id)
            ->with(['company:id,name', 'contact:id,name,email'])
            ->latest('id')
            ->get();

        $overdueInvoiceTotal = 0.0;
        $pendingInvoiceTotal = 0.0;

        foreach ($invoices as $inv) {
            if (in_array($inv->status, ['paid', 'void'], true)) {
                continue;
            }
            $balance = max(0.0, (float) $inv->total - (float) $inv->amount_paid);
            $isOverdue = $inv->status === 'overdue' || ($inv->due_date && $inv->due_date->isPast());
            $clientName = $inv->company?->name ?? $inv->contact?->name ?? 'Unassigned Client';

            if ($isOverdue && $balance > 0) {
                $overdueInvoiceTotal += $balance;
                $items[] = [
                    'id' => "invoice-overdue-{$inv->id}",
                    'severity' => 'overdue',
                    'module' => 'invoices',
                    'title' => "Overdue Invoice {$inv->number} — {$clientName}",
                    'description' => "Balance due {$currency} ".number_format($balance, 2)." (due {$inv->due_date?->toDateString()}). Reminders sent: ".((int) $inv->reminder_count).'.',
                    'href' => "/invoices/{$inv->id}",
                    'action' => [
                        'action_type' => 'invoice.send_reminder',
                        'target_id' => $inv->id,
                        'label' => 'Send Reminder & Extend +7d',
                    ],
                ];
            } elseif ($inv->status === 'draft') {
                $pendingInvoiceTotal += $balance;
                $items[] = [
                    'id' => "invoice-draft-{$inv->id}",
                    'severity' => 'pending',
                    'module' => 'invoices',
                    'title' => "Draft Invoice {$inv->number} — {$clientName}",
                    'description' => "Total {$currency} ".number_format((float) $inv->total, 2).' is sitting in draft and has not been issued to the client.',
                    'href' => "/invoices/{$inv->id}",
                    'action' => [
                        'action_type' => 'invoice.mark_sent',
                        'target_id' => $inv->id,
                        'label' => 'Issue & Mark Sent',
                    ],
                ];
            } elseif ($balance > 0) {
                $pendingInvoiceTotal += $balance;
            }
        }

        // 2. QUOTATIONS / QUOTES (Expired, Expiring, Draft, Accepted Pending Invoice)
        $quotes = Quote::withoutGlobalScopes()
            ->where('org_id', $org->id)
            ->with(['company:id,name', 'contact:id,name,email'])
            ->latest('id')
            ->get();

        $pendingQuoteTotal = 0.0;

        foreach ($quotes as $quote) {
            $clientName = $quote->company?->name ?? $quote->contact?->name ?? 'Prospect';
            $expired = in_array($quote->status, ['draft', 'sent'], true) && $quote->valid_until && $quote->valid_until->isPast();

            if ($expired) {
                $pendingQuoteTotal += (float) $quote->total;
                $items[] = [
                    'id' => "quote-expired-{$quote->id}",
                    'severity' => 'overdue',
                    'module' => 'quotes',
                    'title' => "Expired Quotation {$quote->number} — {$clientName}",
                    'description' => "Quote worth {$currency} ".number_format((float) $quote->total, 2)." expired on {$quote->valid_until?->toDateString()}.",
                    'href' => "/quotes/{$quote->id}",
                    'action' => [
                        'action_type' => 'quote.extend_validity',
                        'target_id' => $quote->id,
                        'label' => 'Extend +14 Days & Mark Sent',
                    ],
                ];
            } elseif ($quote->status === 'draft') {
                $pendingQuoteTotal += (float) $quote->total;
                $items[] = [
                    'id' => "quote-draft-{$quote->id}",
                    'severity' => 'pending',
                    'module' => 'quotes',
                    'title' => "Pending Draft Quote {$quote->number} — {$clientName}",
                    'description' => "Quotation ({$currency} ".number_format((float) $quote->total, 2).') is still in draft status awaiting dispatch.',
                    'href' => "/quotes/{$quote->id}",
                    'action' => [
                        'action_type' => 'quote.mark_sent',
                        'target_id' => $quote->id,
                        'label' => 'Mark Quote Sent',
                    ],
                ];
            } elseif ($quote->status === 'sent') {
                $pendingQuoteTotal += (float) $quote->total;
            }
        }

        // 3. DEALS & SALES PIPELINE (Past-due close dates, Stale deals, High-prob negotiation)
        $deals = Deal::withoutGlobalScopes()
            ->where('org_id', $org->id)
            ->with(['company:id,name', 'contact:id,name'])
            ->orderByDesc('value')
            ->get();

        $openDeals = $deals->whereNotIn('stage', ['won', 'lost']);
        $atRiskDealsValue = 0.0;

        foreach ($openDeals as $deal) {
            $pastDue = $deal->expected_close_date && $deal->expected_close_date->isPast();
            $daysSinceUpdate = $deal->updated_at ? (int) $deal->updated_at->diffInDays(now()) : 0;
            $companyName = $deal->company?->name ?? 'Unlinked Account';

            if ($pastDue) {
                $atRiskDealsValue += (float) $deal->value;
                $items[] = [
                    'id' => "deal-overdue-{$deal->id}",
                    'severity' => 'overdue',
                    'module' => 'deals',
                    'title' => "Past-Due Deal Close: {$deal->title}",
                    'description' => "{$companyName} · {$currency} ".number_format((float) $deal->value)." in '{$deal->stage}' passed target close ({$deal->expected_close_date?->toDateString()}).",
                    'href' => '/deals',
                    'action' => [
                        'action_type' => 'deal.extend_close_date',
                        'target_id' => $deal->id,
                        'label' => 'Extend Close +14d & Re-Score',
                    ],
                ];
            } elseif ($daysSinceUpdate >= 7) {
                $atRiskDealsValue += (float) $deal->value;
                $items[] = [
                    'id' => "deal-stale-{$deal->id}",
                    'severity' => 'attention',
                    'module' => 'deals',
                    'title' => "Stalled Pipeline Deal: {$deal->title}",
                    'description' => "No stage or activity movement for {$daysSinceUpdate}d ({$currency} ".number_format((float) $deal->value)." in '{$deal->stage}').",
                    'href' => '/deals',
                    'action' => [
                        'action_type' => 'deal.rescore_and_followup',
                        'target_id' => $deal->id,
                        'label' => 'AI Re-Score & Log Follow-Up',
                    ],
                ];
            } elseif ($deal->stage === 'Proposal' || $deal->stage === 'proposal') {
                $items[] = [
                    'id' => "deal-advance-{$deal->id}",
                    'severity' => 'recommendation',
                    'module' => 'sales',
                    'title' => "Advance Proposal Deal: {$deal->title}",
                    'description' => "{$companyName} ({$currency} ".number_format((float) $deal->value).') is in Proposal stage. Move to Negotiation once commercial terms are reviewed.',
                    'href' => '/deals',
                    'action' => [
                        'action_type' => 'deal.advance_stage',
                        'target_id' => $deal->id,
                        'label' => 'Move to Negotiation',
                    ],
                ];
            }
        }

        // 4. LEADS & CONTACTS (Uncontacted leads, Hot leads ready to qualify, Customers without portal)
        $allPeople = Contact::withoutGlobalScopes()
            ->where('org_id', $org->id)
            ->with('company:id,name')
            ->latest('id')
            ->get();

        $leads = $allPeople->where('is_lead', true);
        $contacts = $allPeople->where('is_lead', false);
        $uncontactedLeadsCount = 0;

        foreach ($leads as $lead) {
            if ($lead->lead_status === 'new') {
                $uncontactedLeadsCount++;
                $items[] = [
                    'id' => "lead-new-{$lead->id}",
                    'severity' => 'pending',
                    'module' => 'leads',
                    'title' => "Uncontacted Inbound Lead: {$lead->name}",
                    'description' => ($lead->company_name ?: ($lead->company?->name ?: 'Prospect'))." · Score {$lead->lead_score}/100 · Est. {$currency} ".number_format((float) $lead->estimated_value).'. Needs first outreach.',
                    'href' => "/contacts/{$lead->id}",
                    'action' => [
                        'action_type' => 'lead.mark_contacted',
                        'target_id' => $lead->id,
                        'label' => 'Mark Contacted & Log Call',
                    ],
                ];
            } elseif ($lead->lead_score >= 75 && $lead->lead_status === 'contacted') {
                $items[] = [
                    'id' => "lead-hot-{$lead->id}",
                    'severity' => 'attention',
                    'module' => 'leads',
                    'title' => "High-Score Lead Ready to Qualify: {$lead->name}",
                    'description' => "Score {$lead->lead_score}/100 ({$lead->role_title}). Ready to promote to Qualified stage.",
                    'href' => "/contacts/{$lead->id}",
                    'action' => [
                        'action_type' => 'lead.qualify',
                        'target_id' => $lead->id,
                        'label' => 'Qualify Lead',
                    ],
                ];
            }
        }

        foreach ($contacts->take(10) as $customer) {
            if ($customer->lead_status === 'customer' && ! $customer->portal_enabled && $customer->email) {
                $items[] = [
                    'id' => "contact-portal-{$customer->id}",
                    'severity' => 'recommendation',
                    'module' => 'contacts',
                    'title' => "Enable Client Portal for Customer: {$customer->name}",
                    'description' => "{$customer->name} ({$customer->email}) is a confirmed customer without active Client Portal access.",
                    'href' => "/contacts/{$customer->id}",
                    'action' => [
                        'action_type' => 'contact.enable_portal',
                        'target_id' => $customer->id,
                        'label' => 'Enable Portal Access',
                    ],
                ];
            }
        }

        // 5. DELIVERY: TASKS, PROJECTS & SUPPORT TICKETS
        $tasks = Task::withoutGlobalScopes()
            ->where('org_id', $org->id)
            ->where('status', '!=', 'done')
            ->with('project:id,name')
            ->get();

        foreach ($tasks as $task) {
            if ($task->due_date && $task->due_date->isPast()) {
                $items[] = [
                    'id' => "task-overdue-{$task->id}",
                    'severity' => 'overdue',
                    'module' => 'delivery',
                    'title' => "Overdue Task: {$task->title}",
                    'description' => ($task->project?->name ?? 'Workspace Task')." · Due {$task->due_date->toDateString()} ({$task->priority} priority).",
                    'href' => '/tasks',
                    'action' => [
                        'action_type' => 'task.reschedule',
                        'target_id' => $task->id,
                        'label' => 'Reschedule +3d & Start',
                    ],
                ];
            }
        }

        $tickets = Ticket::withoutGlobalScopes()
            ->where('org_id', $org->id)
            ->whereIn('status', ['open', 'in_progress', 'waiting_customer'])
            ->with('company:id,name')
            ->get();

        foreach ($tickets as $ticket) {
            if (in_array($ticket->priority, ['urgent', 'high'], true) && $ticket->status === 'open') {
                $items[] = [
                    'id' => "ticket-urgent-{$ticket->id}",
                    'severity' => 'attention',
                    'module' => 'delivery',
                    'title' => "Urgent Support Ticket {$ticket->number}: {$ticket->subject}",
                    'description' => ($ticket->company?->name ?? 'Customer')." · Priority: {$ticket->priority} · Status: {$ticket->status}.",
                    'href' => "/tickets/{$ticket->id}",
                    'action' => [
                        'action_type' => 'ticket.triage',
                        'target_id' => $ticket->id,
                        'label' => 'Assign to Me & In Progress',
                    ],
                ];
            }
        }

        // 6. MARKETING (Email Campaigns, Ads, Sequences, Segments)
        $emailCampaigns = EmailCampaign::withoutGlobalScopes()
            ->where('org_id', $org->id)
            ->latest('id')
            ->get();

        foreach ($emailCampaigns->where('status', 'draft')->take(4) as $camp) {
            $items[] = [
                'id' => "campaign-draft-{$camp->id}",
                'severity' => 'pending',
                'module' => 'marketing',
                'title' => "Draft Email Broadcast: {$camp->name}",
                'description' => "Subject: \"{$camp->subject}\" is saved as draft and ready to schedule or send.",
                'href' => "/email-marketing/campaigns/{$camp->id}/edit",
                'action' => [
                    'action_type' => 'marketing.schedule_campaign',
                    'target_id' => $camp->id,
                    'label' => 'Schedule for Tomorrow',
                ],
            ];
        }

        $sequences = Sequence::withoutGlobalScopes()
            ->where('org_id', $org->id)
            ->get();

        foreach ($sequences->where('status', '!=', 'active')->take(3) as $seq) {
            $items[] = [
                'id' => "sequence-paused-{$seq->id}",
                'severity' => 'recommendation',
                'module' => 'marketing',
                'title' => "Paused Outbound Sequence: {$seq->name}",
                'description' => "Sequence is currently '{$seq->status}'. Activate to resume automated multi-step outreach.",
                'href' => '/sequences',
                'action' => [
                    'action_type' => 'marketing.activate_sequence',
                    'target_id' => $seq->id,
                    'label' => 'Activate Sequence',
                ],
            ];
        }

        // 7. WORKSPACE & SETTINGS RECOMMENDATIONS
        if (empty($settings['ai_auto_score_deals']) || empty($settings['ai_weekly_digest'])) {
            $items[] = [
                'id' => 'settings-ai-automation',
                'severity' => 'recommendation',
                'module' => 'settings',
                'title' => 'Enable Autonomous Deal Scoring & Weekly Digest in Settings',
                'description' => 'Turn on automatic AI Win Scoring and Weekly Executive Digests in Workspace Settings.',
                'href' => '/settings',
                'action' => [
                    'action_type' => 'settings.update',
                    'target_id' => $org->id,
                    'payload' => ['ai_auto_score_deals' => true, 'ai_weekly_digest' => true],
                    'label' => 'Enable Both in Settings',
                ],
            ];
        }

        if (empty($settings['company_address']) || empty($settings['billing_email'])) {
            $items[] = [
                'id' => 'settings-billing-profile',
                'severity' => 'attention',
                'module' => 'settings',
                'title' => 'Complete Workspace Billing Address & Sender Email',
                'description' => 'Invoices and Quotations display your workspace address and billing email on A4 documents.',
                'href' => '/settings',
                'action' => [
                    'action_type' => 'settings.update',
                    'target_id' => $org->id,
                    'payload' => [
                        'billing_email' => $settings['billing_email'] ?: ('billing@'.Str::slug($org->name).'.com'),
                        'company_address' => $settings['company_address'] ?: "{$org->name} Headquarters",
                    ],
                    'label' => 'Auto-Fill Billing Profile',
                ],
            ];
        }

        $overdueCount = count(array_filter($items, fn (array $i) => $i['severity'] === 'overdue'));
        $pendingCount = count(array_filter($items, fn (array $i) => $i['severity'] === 'pending'));
        $attentionCount = count(array_filter($items, fn (array $i) => $i['severity'] === 'attention'));
        $recommendationCount = count(array_filter($items, fn (array $i) => $i['severity'] === 'recommendation'));

        $companiesCount = Company::withoutGlobalScopes()->where('org_id', $org->id)->count();
        $totalArr = (float) Company::withoutGlobalScopes()->where('org_id', $org->id)->sum('arr');
        $adCampaignsCount = AdCampaign::withoutGlobalScopes()->where('org_id', $org->id)->count();
        $automationsCount = Automation::withoutGlobalScopes()->where('org_id', $org->id)->where('is_active', true)->count();

        return [
            'summary' => [
                'overdue_count' => $overdueCount,
                'pending_count' => $pendingCount,
                'attention_count' => $attentionCount,
                'recommendation_count' => $recommendationCount,
                'total_actionable' => count($items),
                'overdue_invoices_total' => round($overdueInvoiceTotal, 2),
                'pending_invoices_total' => round($pendingInvoiceTotal, 2),
                'pending_quotes_total' => round($pendingQuoteTotal, 2),
                'at_risk_deals_value' => round($atRiskDealsValue, 2),
                'uncontacted_leads_count' => $uncontactedLeadsCount,
                'currency' => $currency,
            ],
            'modules_snapshot' => [
                'deals' => [
                    'open_count' => $openDeals->count(),
                    'open_value' => round((float) $openDeals->sum('value'), 2),
                    'won_value' => round((float) $deals->where('stage', 'won')->sum('value'), 2),
                ],
                'leads' => [
                    'total' => $leads->count(),
                    'uncontacted' => $uncontactedLeadsCount,
                    'qualified' => $leads->where('lead_status', 'qualified')->count(),
                ],
                'contacts' => [
                    'total' => $contacts->count(),
                    'customers' => $contacts->where('lead_status', 'customer')->count(),
                    'companies' => $companiesCount,
                    'total_arr' => round($totalArr, 2),
                ],
                'invoices' => [
                    'total_count' => $invoices->count(),
                    'overdue_total' => round($overdueInvoiceTotal, 2),
                    'pending_total' => round($pendingInvoiceTotal, 2),
                    'paid_total' => round((float) $invoices->where('status', 'paid')->sum('total'), 2),
                ],
                'quotes' => [
                    'total_count' => $quotes->count(),
                    'pending_total' => round($pendingQuoteTotal, 2),
                    'accepted_count' => $quotes->where('status', 'accepted')->count(),
                ],
                'marketing' => [
                    'email_campaigns' => $emailCampaigns->count(),
                    'ad_campaigns' => $adCampaignsCount,
                    'sequences' => $sequences->count(),
                    'active_automations' => $automationsCount,
                ],
                'delivery' => [
                    'open_tasks' => $tasks->count(),
                    'open_tickets' => $tickets->count(),
                ],
                'settings' => [
                    'currency' => $currency,
                    'tax_rate' => (float) ($settings['default_tax_rate'] ?? 0),
                    'payment_terms' => (int) ($settings['invoice_payment_terms'] ?? 30),
                    'ai_auto_score_deals' => (bool) ($settings['ai_auto_score_deals'] ?? false),
                    'ai_weekly_digest' => (bool) ($settings['ai_weekly_digest'] ?? false),
                ],
            ],
            'items' => array_values($items),
        ];
    }

    /**
     * Execute a one-click AI modification or batch action across workspace records and settings.
     *
     * @param  array<string, mixed>  $payload
     * @return array<string, mixed>
     */
    public function executeWorkspaceAction(
        Organization $org,
        User $user,
        string $actionType,
        ?int $targetId = null,
        array $payload = []
    ): array {
        $message = 'Workspace modification applied.';

        switch ($actionType) {
            case 'invoice.mark_sent':
                $inv = Invoice::withoutGlobalScopes()->where('org_id', $org->id)->findOrFail($targetId);
                $inv->update([
                    'status' => 'sent',
                    'sent_at' => $inv->sent_at ?? now(),
                ]);
                $message = "Invoice {$inv->number} marked as Sent and issued.";
                break;

            case 'invoice.send_reminder':
                $inv = Invoice::withoutGlobalScopes()->where('org_id', $org->id)->findOrFail($targetId);
                $newDue = ($inv->due_date && $inv->due_date->isPast())
                    ? now()->addDays(7)->toDateString()
                    : ($inv->due_date?->toDateString() ?? now()->addDays(7)->toDateString());
                $inv->update([
                    'status' => 'sent',
                    'due_date' => $newDue,
                    'reminder_count' => ((int) $inv->reminder_count) + 1,
                    'last_reminder_at' => now(),
                ]);
                $message = "Payment reminder logged for Invoice {$inv->number} and due date updated to {$newDue}.";
                break;

            case 'quote.mark_sent':
                $quote = Quote::withoutGlobalScopes()->where('org_id', $org->id)->findOrFail($targetId);
                $quote->update(['status' => 'sent']);
                $message = "Quotation {$quote->number} marked as Sent.";
                break;

            case 'quote.extend_validity':
                $quote = Quote::withoutGlobalScopes()->where('org_id', $org->id)->findOrFail($targetId);
                $newValid = now()->addDays(14)->toDateString();
                $quote->update([
                    'status' => 'sent',
                    'valid_until' => $newValid,
                ]);
                $message = "Quotation {$quote->number} validity extended to {$newValid} and marked Sent.";
                break;

            case 'deal.extend_close_date':
                $deal = Deal::withoutGlobalScopes()->where('org_id', $org->id)->findOrFail($targetId);
                $newClose = now()->addDays(14)->toDateString();
                $deal->update([
                    'expected_close_date' => $newClose,
                    'ai_win_score' => min(95, max(35, ((int) $deal->ai_win_score) + 8)),
                ]);
                Activity::withoutGlobalScopes()->create([
                    'org_id' => $org->id,
                    'deal_id' => $deal->id,
                    'contact_id' => $deal->contact_id,
                    'user_id' => $user->id,
                    'type' => 'note',
                    'subject' => 'AI Copilot: Close Date Extended & Pipeline Refreshed',
                    'body' => "Target close date extended to {$newClose} and AI win score refreshed.",
                ]);
                $message = "Deal \"{$deal->title}\" close date extended to {$newClose} and follow-up logged.";
                break;

            case 'deal.rescore_and_followup':
                $deal = Deal::withoutGlobalScopes()->where('org_id', $org->id)->findOrFail($targetId);
                $newScore = min(95, max(40, ((int) ($deal->ai_win_score ?? 50)) + 6));
                $deal->update(['ai_win_score' => $newScore]);
                Activity::withoutGlobalScopes()->create([
                    'org_id' => $org->id,
                    'deal_id' => $deal->id,
                    'contact_id' => $deal->contact_id,
                    'user_id' => $user->id,
                    'type' => 'call',
                    'subject' => 'AI Copilot: Executive Check-In Scheduled',
                    'body' => "Automated AI pipeline check-in logged to re-engage {$deal->title} (Win Score {$newScore}%).",
                ]);
                $message = "Deal \"{$deal->title}\" re-scored to {$newScore}% and follow-up touchpoint logged.";
                break;

            case 'deal.advance_stage':
                $deal = Deal::withoutGlobalScopes()->where('org_id', $org->id)->findOrFail($targetId);
                $nextStage = match (strtolower((string) $deal->stage)) {
                    'lead' => 'qualified',
                    'qualified' => 'proposal',
                    'proposal' => 'negotiation',
                    'negotiation' => 'won',
                    default => 'negotiation',
                };
                $prob = match ($nextStage) {
                    'qualified' => 40,
                    'proposal' => 60,
                    'negotiation' => 80,
                    'won' => 100,
                    default => 50,
                };
                $deal->update([
                    'stage' => $nextStage,
                    'probability' => $prob,
                ]);
                $message = "Deal \"{$deal->title}\" advanced to '{$nextStage}' ({$prob}% probability).";
                break;

            case 'lead.mark_contacted':
                $lead = Contact::withoutGlobalScopes()->where('org_id', $org->id)->findOrFail($targetId);
                $lead->update([
                    'lead_status' => 'contacted',
                    'last_contacted_at' => now(),
                    'lead_score' => min(100, ((int) $lead->lead_score) + 5),
                ]);
                Activity::withoutGlobalScopes()->create([
                    'org_id' => $org->id,
                    'contact_id' => $lead->id,
                    'user_id' => $user->id,
                    'type' => 'call',
                    'subject' => 'AI Copilot: Initial Lead Discovery Outreach',
                    'body' => "Marked {$lead->name} as Contacted and logged initial outreach.",
                ]);
                $message = "Lead \"{$lead->name}\" marked as Contacted and outreach logged.";
                break;

            case 'lead.qualify':
                $lead = Contact::withoutGlobalScopes()->where('org_id', $org->id)->findOrFail($targetId);
                $lead->update([
                    'lead_status' => 'qualified',
                    'last_contacted_at' => now(),
                    'lead_score' => max(80, (int) $lead->lead_score),
                ]);
                $message = "Lead \"{$lead->name}\" promoted to Qualified (Ready for Deal).";
                break;

            case 'contact.enable_portal':
                $contact = Contact::withoutGlobalScopes()->where('org_id', $org->id)->findOrFail($targetId);
                $contact->update(['portal_enabled' => true]);
                $message = "Client Portal access enabled for customer \"{$contact->name}\".";
                break;

            case 'task.reschedule':
                $task = Task::withoutGlobalScopes()->where('org_id', $org->id)->findOrFail($targetId);
                $newDue = now()->addDays(3)->toDateString();
                $task->update([
                    'due_date' => $newDue,
                    'status' => $task->status === 'todo' ? 'in_progress' : $task->status,
                ]);
                $message = "Task \"{$task->title}\" rescheduled to {$newDue} and moved to In Progress.";
                break;

            case 'task.complete':
                $task = Task::withoutGlobalScopes()->where('org_id', $org->id)->findOrFail($targetId);
                $task->update(['status' => 'done']);
                $message = "Task \"{$task->title}\" marked as Done.";
                break;

            case 'ticket.triage':
                $ticket = Ticket::withoutGlobalScopes()->where('org_id', $org->id)->findOrFail($targetId);
                $ticket->update([
                    'status' => 'in_progress',
                    'assigned_to' => $user->id,
                ]);
                $message = "Support Ticket {$ticket->number} assigned to {$user->name} and moved to In Progress.";
                break;

            case 'expense.approve':
                $expense = Expense::withoutGlobalScopes()->where('org_id', $org->id)->findOrFail($targetId);
                $expense->update(['status' => 'approved']);
                $message = "Expense \"{$expense->title}\" approved.";
                break;

            case 'marketing.schedule_campaign':
                $camp = EmailCampaign::withoutGlobalScopes()->where('org_id', $org->id)->findOrFail($targetId);
                $camp->update([
                    'status' => 'scheduled',
                    'scheduled_at' => now()->addDay(),
                ]);
                $message = "Email Campaign \"{$camp->name}\" scheduled for tomorrow.";
                break;

            case 'marketing.activate_sequence':
                $seq = Sequence::withoutGlobalScopes()->where('org_id', $org->id)->findOrFail($targetId);
                $seq->update(['status' => 'active']);
                $message = "Outbound Sequence \"{$seq->name}\" activated.";
                break;

            case 'settings.update':
                $currentSettings = $org->resolvedSettings();
                $allowedKeys = [
                    'default_currency',
                    'timezone',
                    'date_format',
                    'default_tax_rate',
                    'quote_prefix',
                    'invoice_prefix',
                    'invoice_payment_terms',
                    'company_address',
                    'billing_email',
                    'ai_auto_score_deals',
                    'ai_weekly_digest',
                ];
                $updates = array_intersect_key($payload, array_flip($allowedKeys));
                $org->update([
                    'settings' => array_merge($currentSettings, $updates),
                ]);
                $updatedLabels = implode(', ', array_keys($updates));
                $message = "Workspace settings updated ({$updatedLabels}).";
                break;

            case 'batch.fix_all_overdue':
                $fixedCount = 0;

                // 1. Overdue tasks -> reschedule +3 days
                $overdueTasks = Task::withoutGlobalScopes()
                    ->where('org_id', $org->id)
                    ->where('status', '!=', 'done')
                    ->whereNotNull('due_date')
                    ->whereDate('due_date', '<', now()->toDateString())
                    ->get();
                foreach ($overdueTasks as $t) {
                    $t->update([
                        'due_date' => now()->addDays(3)->toDateString(),
                        'status' => $t->status === 'todo' ? 'in_progress' : $t->status,
                    ]);
                    $fixedCount++;
                }

                // 2. Expired quotes -> extend +14 days
                $expiredQuotes = Quote::withoutGlobalScopes()
                    ->where('org_id', $org->id)
                    ->whereIn('status', ['draft', 'sent'])
                    ->whereNotNull('valid_until')
                    ->whereDate('valid_until', '<', now()->toDateString())
                    ->get();
                foreach ($expiredQuotes as $q) {
                    $q->update([
                        'status' => 'sent',
                        'valid_until' => now()->addDays(14)->toDateString(),
                    ]);
                    $fixedCount++;
                }

                // 3. Overdue invoices -> send reminder & extend +7 days
                $overdueInvoices = Invoice::withoutGlobalScopes()
                    ->where('org_id', $org->id)
                    ->whereNotIn('status', ['paid', 'void'])
                    ->whereNotNull('due_date')
                    ->whereDate('due_date', '<', now()->toDateString())
                    ->get();
                foreach ($overdueInvoices as $inv) {
                    $inv->update([
                        'status' => 'sent',
                        'due_date' => now()->addDays(7)->toDateString(),
                        'reminder_count' => ((int) $inv->reminder_count) + 1,
                        'last_reminder_at' => now(),
                    ]);
                    $fixedCount++;
                }

                // 4. Past-due deals -> extend close date +14 days
                $overdueDeals = Deal::withoutGlobalScopes()
                    ->where('org_id', $org->id)
                    ->whereNotIn('stage', ['won', 'lost'])
                    ->whereNotNull('expected_close_date')
                    ->whereDate('expected_close_date', '<', now()->toDateString())
                    ->get();
                foreach ($overdueDeals as $d) {
                    $d->update([
                        'expected_close_date' => now()->addDays(14)->toDateString(),
                    ]);
                    $fixedCount++;
                }

                $message = "AI Batch Remedy complete: updated {$fixedCount} overdue invoice(s), quote(s), deal(s), and task(s).";
                break;

            default:
                throw new DomainException("Unsupported AI workspace action: {$actionType}");
        }

        $this->audit->record('ai.action_executed', 'organization', $org->id, [
            'action_type' => $actionType,
            'target_id' => $targetId,
            'message' => $message,
        ], $user->id);

        return [
            'ok' => true,
            'message' => $message,
            'action_type' => $actionType,
            'target_id' => $targetId,
            'radar' => $this->buildAttentionRadar($org->fresh()),
        ];
    }

    /**
     * Match relevant one-click executable actions from the workspace radar based on the user's chat prompt.
     *
     * @return list<array<string, mixed>>
     */
    private function matchSuggestedActionsForPrompt(
        Organization $org,
        string $message,
        ?string $contextType = null,
        ?int $contextId = null
    ): array {
        $radar = $this->buildAttentionRadar($org);
        $items = $radar['items'] ?? [];
        $lower = Str::lower($message);
        $matched = [];

        // When scoped to a specific Contact, Company, Deal, Project, Invoice, Quote, or Task:
        // ONLY return actions that directly belong to that specific record (never global workspace actions).
        if ($contextType !== null && $contextId !== null) {
            $allowedTargets = [
                'contact' => [$contextId],
                'lead' => [$contextId],
                'company' => [],
                'deal' => [],
                'project' => [],
                'task' => [],
                'invoice' => [],
                'quote' => [],
            ];

            if (in_array($contextType, ['contact', 'lead'], true)) {
                $allowedTargets['deal'] = Deal::withoutGlobalScopes()
                    ->where('org_id', $org->id)
                    ->where('contact_id', $contextId)
                    ->pluck('id')
                    ->all();
                $allowedTargets['invoice'] = Invoice::withoutGlobalScopes()
                    ->where('org_id', $org->id)
                    ->where('contact_id', $contextId)
                    ->pluck('id')
                    ->all();
                $allowedTargets['quote'] = Quote::withoutGlobalScopes()
                    ->where('org_id', $org->id)
                    ->where('contact_id', $contextId)
                    ->pluck('id')
                    ->all();
            } elseif ($contextType === 'company') {
                $allowedTargets['company'] = [$contextId];
                $allowedTargets['contact'] = Contact::withoutGlobalScopes()
                    ->where('org_id', $org->id)
                    ->where('company_id', $contextId)
                    ->pluck('id')
                    ->all();
                $allowedTargets['lead'] = $allowedTargets['contact'];
                $allowedTargets['deal'] = Deal::withoutGlobalScopes()
                    ->where('org_id', $org->id)
                    ->where('company_id', $contextId)
                    ->pluck('id')
                    ->all();
                $allowedTargets['project'] = Project::withoutGlobalScopes()
                    ->where('org_id', $org->id)
                    ->where('company_id', $contextId)
                    ->pluck('id')
                    ->all();
                $allowedTargets['invoice'] = Invoice::withoutGlobalScopes()
                    ->where('org_id', $org->id)
                    ->where('company_id', $contextId)
                    ->pluck('id')
                    ->all();
                $allowedTargets['quote'] = Quote::withoutGlobalScopes()
                    ->where('org_id', $org->id)
                    ->where('company_id', $contextId)
                    ->pluck('id')
                    ->all();
            } else {
                $allowedTargets[$contextType] = [$contextId];
            }

            foreach ($items as $item) {
                if (empty($item['action'])) {
                    continue;
                }
                $actType = (string) ($item['action']['action_type'] ?? '');
                $targetId = isset($item['action']['target_id']) ? (int) $item['action']['target_id'] : 0;
                $entityPrefix = Str::before($actType, '.');

                if ($targetId > 0 && in_array($targetId, $allowedTargets[$entityPrefix] ?? [], true)) {
                    $matched[] = [
                        'id' => $item['id'],
                        'title' => $item['title'],
                        'description' => $item['description'],
                        'severity' => $item['severity'],
                        'module' => $item['module'] ?? $contextType,
                        'href' => $item['href'] ?? null,
                        'action_type' => $actType,
                        'target_id' => $targetId,
                        'payload' => $item['action']['payload'] ?? [],
                        'label' => $item['action']['label'],
                    ];
                }
            }

            return array_slice($matched, 0, 5);
        }

        if (($radar['summary']['overdue_count'] ?? 0) > 0 && Str::contains($lower, ['overdue', 'pending', 'attention', 'scan', 'fix', 'everything', 'all'])) {
            $matched[] = [
                'id' => 'batch-fix-overdue',
                'title' => "Fix All {$radar['summary']['overdue_count']} Overdue Items Across Workspace",
                'description' => 'Extend expired quotes (+14d), send reminders on overdue invoices (+7d), and reschedule overdue tasks (+3d).',
                'severity' => 'overdue',
                'module' => 'workspace',
                'action_type' => 'batch.fix_all_overdue',
                'target_id' => $org->id,
                'label' => 'Apply Batch Remedy',
            ];
        }

        foreach ($items as $item) {
            if (empty($item['action'])) {
                continue;
            }
            $mod = $item['module'] ?? '';
            $matchesContext = ($contextType && $mod === $contextType.'s')
                || ($contextType === 'contact' && in_array($mod, ['contacts', 'leads'], true));

            $matchesKeyword = Str::contains($lower, ['overdue', 'pending', 'attention', 'scan', 'everything', 'recommend', 'modify', 'help'])
                || ($mod === 'invoices' && Str::contains($lower, ['invoice', 'bill', 'payment', 'overdue']))
                || ($mod === 'quotes' && Str::contains($lower, ['quote', 'quotation', 'proposal', 'expire']))
                || ($mod === 'deals' && Str::contains($lower, ['deal', 'pipeline', 'sales', 'stale', 'win']))
                || ($mod === 'leads' && Str::contains($lower, ['lead', 'prospect', 'qualify', 'contact']))
                || ($mod === 'contacts' && Str::contains($lower, ['contact', 'customer', 'portal']))
                || ($mod === 'marketing' && Str::contains($lower, ['marketing', 'campaign', 'email', 'sequence', 'ad']))
                || ($mod === 'delivery' && Str::contains($lower, ['task', 'project', 'ticket', 'delivery', 'support']))
                || ($mod === 'settings' && Str::contains($lower, ['setting', 'config', 'currency', 'tax', 'workspace']));

            if ($matchesContext || $matchesKeyword) {
                $matched[] = [
                    'id' => $item['id'],
                    'title' => $item['title'],
                    'description' => $item['description'],
                    'severity' => $item['severity'],
                    'module' => $mod,
                    'href' => $item['href'] ?? null,
                    'action_type' => $item['action']['action_type'],
                    'target_id' => $item['action']['target_id'] ?? null,
                    'payload' => $item['action']['payload'] ?? [],
                    'label' => $item['action']['label'],
                ];
            }

            if (count($matched) >= 6) {
                break;
            }
        }

        if ($matched === [] && count($items) > 0) {
            foreach (array_slice($items, 0, 3) as $item) {
                if (! empty($item['action'])) {
                    $matched[] = [
                        'id' => $item['id'],
                        'title' => $item['title'],
                        'description' => $item['description'],
                        'severity' => $item['severity'],
                        'module' => $item['module'] ?? 'workspace',
                        'href' => $item['href'] ?? null,
                        'action_type' => $item['action']['action_type'],
                        'target_id' => $item['action']['target_id'] ?? null,
                        'payload' => $item['action']['payload'] ?? [],
                        'label' => $item['action']['label'],
                    ];
                }
            }
        }

        return $matched;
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

            if (in_array($contextType, ['contact', 'lead'], true)) {
                $contact = Contact::withoutGlobalScopes()
                    ->where('org_id', $org->id)
                    ->with(['company', 'deals', 'owner', 'contactLists'])
                    ->find($contextId);
                if ($contact) {
                    $activities = Activity::withoutGlobalScopes()
                        ->where('org_id', $org->id)
                        ->where('contact_id', $contact->id)
                        ->latest('id')
                        ->limit(10)
                        ->get();
                    $invoices = Invoice::withoutGlobalScopes()
                        ->where('org_id', $org->id)
                        ->where('contact_id', $contact->id)
                        ->latest('id')
                        ->limit(5)
                        ->get();
                    $quotes = Quote::withoutGlobalScopes()
                        ->where('org_id', $org->id)
                        ->where('contact_id', $contact->id)
                        ->latest('id')
                        ->limit(5)
                        ->get();
                    $tickets = Ticket::withoutGlobalScopes()
                        ->where('org_id', $org->id)
                        ->where('contact_id', $contact->id)
                        ->latest('id')
                        ->limit(5)
                        ->get();

                    $companyLabel = $contact->company?->name ?? ($contact->company_name ?: 'Unassigned');
                    $tagsLabel = is_array($contact->tags) && $contact->tags !== []
                        ? implode(', ', $contact->tags)
                        : 'None';
                    $listsLabel = $contact->contactLists->isNotEmpty()
                        ? $contact->contactLists->pluck('name')->implode(', ')
                        : 'None';

                    $timelineLines = $activities->isNotEmpty()
                        ? $activities->map(function (Activity $a) {
                            $date = $a->created_at?->format('M j, Y') ?? '';
                            $bodySnippet = $a->body ? ' — '.Str::limit(preg_replace('/\s+/', ' ', trim($a->body)), 160) : '';
                            return "[".ucfirst((string) $a->type).($date ? " · {$date}" : '')."] {$a->subject}{$bodySnippet}";
                        })->implode(' | ')
                        : 'No timeline activities logged yet';

                    $dealsSummary = $contact->deals->isNotEmpty()
                        ? $contact->deals->map(fn (Deal $d) => "{$d->title} (\$".number_format((float) $d->value, 2).", stage: {$d->stage})")->implode('; ')
                        : 'No linked deals';

                    $billingSummary = [];
                    if ($invoices->isNotEmpty()) {
                        $billingSummary[] = 'Invoices: '.$invoices->map(fn (Invoice $i) => "{$i->number} ({$i->status}, {$i->currency} ".number_format((float) $i->total, 2).')')->implode(', ');
                    }
                    if ($quotes->isNotEmpty()) {
                        $billingSummary[] = 'Quotes: '.$quotes->map(fn (Quote $q) => "{$q->number} ({$q->status}, {$q->currency} ".number_format((float) $q->total, 2).')')->implode(', ');
                    }

                    $facts = [
                        "Contact Person: {$contact->name} (Role: ".($contact->role_title ?: 'Stakeholder').')',
                        "Company: {$companyLabel} | Owner: ".($contact->owner?->name ?? 'Unassigned'),
                        'Email: '.($contact->email ?: 'None').' | Phone: '.($contact->phone ?: 'None').' | Email Opt-Out: '.($contact->email_unsubscribed ? 'Yes' : 'No'),
                        "Lead Status: {$contact->lead_status} | Lead Score: {$contact->lead_score}/100 | Portal Access: ".($contact->portal_enabled ? 'Active' : 'Disabled'),
                        "Tags: {$tagsLabel} | Lists: {$listsLabel}",
                        'Description / Notes: '.($contact->notes ? Str::limit(trim($contact->notes), 300) : 'None'),
                        "Pipeline Deals ({$contact->deals->count()}): {$dealsSummary}",
                        'Billing & Proposals: '.($billingSummary !== [] ? implode(' | ', $billingSummary) : 'No linked invoices or quotes'),
                        'Support Tickets: '.($tickets->isNotEmpty() ? $tickets->map(fn (Ticket $t) => "{$t->number} ({$t->subject} - {$t->status})")->implode('; ') : 'None'),
                        "Timeline History ({$activities->count()} entries): {$timelineLines}",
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
                    $invoices = Invoice::withoutGlobalScopes()
                        ->where('org_id', $org->id)
                        ->where('company_id', $company->id)
                        ->get();
                    $quotes = Quote::withoutGlobalScopes()
                        ->where('org_id', $org->id)
                        ->where('company_id', $company->id)
                        ->get();
                    $tickets = Ticket::withoutGlobalScopes()
                        ->where('org_id', $org->id)
                        ->where('company_id', $company->id)
                        ->get();

                    $contactIds = $company->contacts->pluck('id')->all();
                    $dealIds = $company->deals->pluck('id')->all();
                    $activities = ($contactIds !== [] || $dealIds !== [])
                        ? Activity::withoutGlobalScopes()
                            ->where('org_id', $org->id)
                            ->where(function ($q) use ($contactIds, $dealIds) {
                                if ($contactIds !== []) {
                                    $q->whereIn('contact_id', $contactIds);
                                }
                                if ($dealIds !== []) {
                                    $q->orWhereIn('deal_id', $dealIds);
                                }
                            })
                            ->latest('id')
                            ->limit(8)
                            ->get()
                        : collect();

                    $totalInvoiced = (float) $invoices->where('status', '!=', 'void')->sum('total');
                    $totalPaid = (float) $invoices->where('status', '!=', 'void')->sum('amount_paid');
                    $balanceDue = max(0, $totalInvoiced - $totalPaid);

                    $contactsList = $company->contacts->isNotEmpty()
                        ? $company->contacts->take(6)->map(fn (Contact $c) => "{$c->name} (".($c->role_title ?: $c->lead_status).')')->implode(', ')
                        : 'No contacts linked';
                    $dealsList = $company->deals->isNotEmpty()
                        ? $company->deals->take(6)->map(fn (Deal $d) => "{$d->title} (\$".number_format((float) $d->value, 2).", {$d->stage})")->implode('; ')
                        : 'No deals linked';
                    $projectsList = $company->projects->isNotEmpty()
                        ? $company->projects->take(5)->map(fn (Project $p) => "{$p->name} ({$p->status})")->implode(', ')
                        : 'No projects linked';
                    $timelineList = $activities->isNotEmpty()
                        ? $activities->map(fn (Activity $a) => "[".ucfirst((string) $a->type)."] {$a->subject}".($a->body ? ' — '.Str::limit(trim($a->body), 120) : ''))->implode(' | ')
                        : 'No timeline activities logged yet';

                    $facts = [
                        "Company Account: {$company->name} (Industry: ".($company->industry ?: 'General').' | Size: '.($company->size ?: 'N/A').')',
                        'ARR: $'.number_format((float) $company->arr, 2).' | Domain/Website: '.($company->website ?: ($company->domain ?: 'N/A')).' | Phone: '.($company->phone ?: 'N/A'),
                        'Location: '.($company->location ?: ($company->city ?: 'N/A')).' | Tax ID: '.($company->tax_id ?: 'N/A'),
                        'Description: '.($company->description ? Str::limit(trim($company->description), 280) : 'None'),
                        "Contacts ({$company->contacts->count()}): {$contactsList}",
                        "Pipeline Deals ({$company->deals->count()}): {$dealsList}",
                        "Projects ({$company->projects->count()}): {$projectsList}",
                        'Billing & Invoices: Total Invoiced $'.number_format($totalInvoiced, 2).' | Paid $'.number_format($totalPaid, 2).' | Balance Due $'.number_format($balanceDue, 2)." ({$invoices->count()} invoices, {$quotes->count()} quotes)",
                        "Open Support Tickets: ".$tickets->whereNotIn('status', ['resolved', 'closed'])->count()." of {$tickets->count()}",
                        "Timeline History: {$timelineList}",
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
            if ($contextType === 'invoice') {
                $invoice = Invoice::withoutGlobalScopes()
                    ->where('org_id', $org->id)
                    ->with(['company', 'contact'])
                    ->find($contextId);
                if ($invoice) {
                    $balance = max(0, (float) $invoice->total - (float) $invoice->amount_paid);
                    $facts = [
                        "Invoice: {$invoice->number} (Status: {$invoice->status})",
                        'Client: '.($invoice->company?->name ?? $invoice->contact?->name ?? 'Unassigned'),
                        "Total: {$invoice->currency} ".number_format((float) $invoice->total, 2).' | Balance Due: '.number_format($balance, 2),
                        'Due Date: '.($invoice->due_date?->toDateString() ?? 'Not set'),
                    ];

                    return [
                        'label' => "Invoice: {$invoice->number}",
                        'facts' => $facts,
                        'summary' => implode("\n", $facts),
                    ];
                }
            }

            if ($contextType === 'quote') {
                $quote = Quote::withoutGlobalScopes()
                    ->where('org_id', $org->id)
                    ->with(['company', 'contact'])
                    ->find($contextId);
                if ($quote) {
                    $facts = [
                        "Quotation: {$quote->number} (Status: {$quote->status})",
                        'Client: '.($quote->company?->name ?? $quote->contact?->name ?? 'Unassigned'),
                        "Total: {$quote->currency} ".number_format((float) $quote->total, 2),
                        'Valid Until: '.($quote->valid_until?->toDateString() ?? 'Not set'),
                    ];

                    return [
                        'label' => "Quotation: {$quote->number}",
                        'facts' => $facts,
                        'summary' => implode("\n", $facts),
                    ];
                }
            }
        }

        // Full-Workspace Omniscient Summary across Deals, Leads, Contacts, Companies, Invoices, Quotes, Marketing, Delivery & Settings
        $radar = $this->buildAttentionRadar($org);
        $snap = $radar['modules_snapshot'];
        $sum = $radar['summary'];
        $cur = $sum['currency'];

        $openDeals = Deal::withoutGlobalScopes()
            ->where('org_id', $org->id)
            ->whereNotIn('stage', ['won', 'lost'])
            ->orderByDesc('value')
            ->limit(4)
            ->get();
        $topDealSummary = $openDeals
            ->map(fn (Deal $d) => "{$d->title} ({$cur} ".number_format((float) $d->value).", {$d->stage})")
            ->implode('; ');

        $urgentList = array_slice($radar['items'], 0, 6);
        $urgentBulletText = implode(
            '; ',
            array_map(fn (array $it) => "[".strtoupper($it['severity'])."/{$it['module']}] {$it['title']}", $urgentList)
        );

        $facts = [
            "Workspace: {$org->name} (Plan: {$org->plan} | Currency: {$cur} | Tax Rate: {$snap['settings']['tax_rate']}% | Terms: Net {$snap['settings']['payment_terms']})",
            "Attention Radar: {$sum['overdue_count']} Overdue, {$sum['pending_count']} Pending, {$sum['attention_count']} Require Attention, {$sum['recommendation_count']} Recommendations",
            "Sales & Deals: {$snap['deals']['open_count']} open deals worth {$cur} ".number_format($snap['deals']['open_value'])." | Won Revenue: {$cur} ".number_format($snap['deals']['won_value'])." | Top Deals: ".($topDealSummary ?: 'None'),
            "Leads & Contacts: {$snap['leads']['total']} Leads ({$snap['leads']['uncontacted']} uncontacted, {$snap['leads']['qualified']} qualified) | {$snap['contacts']['total']} Contacts ({$snap['contacts']['customers']} Customers) across {$snap['contacts']['companies']} Companies (ARR {$cur} ".number_format($snap['contacts']['total_arr']).')',
            "Invoices & Quotations: {$snap['invoices']['total_count']} Invoices (Overdue: {$cur} ".number_format($snap['invoices']['overdue_total'], 2).", Pending: {$cur} ".number_format($snap['invoices']['pending_total'], 2).", Paid: {$cur} ".number_format($snap['invoices']['paid_total'], 2).") | {$snap['quotes']['total_count']} Quotes (Pending/Open: {$cur} ".number_format($snap['quotes']['pending_total'], 2).')',
            "Marketing & Automations: {$snap['marketing']['email_campaigns']} Email Campaigns, {$snap['marketing']['ad_campaigns']} Ad Campaigns, {$snap['marketing']['sequences']} Sequences, {$snap['marketing']['active_automations']} Active Workflow Rules",
            "Delivery & Support: {$snap['delivery']['open_tasks']} Open Tasks | {$snap['delivery']['open_tickets']} Open Support Tickets",
            'Top Priority Items Requiring Action: '.($urgentBulletText ?: 'No overdue or pending blockers detected.'),
        ];

        return [
            'label' => "Full Workspace: {$org->name}",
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
        array $history,
        ?string $contextType = null
    ): array {
        $resolved = $this->resolveWorkspaceAiConfig($org);

        if ($resolved['mode'] === 'disabled') {
            return [
                'content' => $this->localChatIntelligence($message, $contextSummary, $contextType),
                'provider' => 'disabled',
                'model' => 'deterministic-crm-v1',
            ];
        }

        if ($resolved['api_key'] !== '') {
            $prefix = trim($resolved['system_prompt_prefix']);
            $scopeInstruction = $contextType !== null
                ? "STRICT RECORD SCOPE: You are summarizing and assisting EXCLUSIVELY with {$contextSummary['label']}. Only use the facts, timeline history, notes, emails, deals, and billing records listed below for {$contextSummary['label']}. Do NOT mention unrelated contacts, companies, or global workspace items."
                : "You are the General Workspace AI Copilot for '{$org->name}'. Use the live workspace context below to give concise, accurate, actionable advice across the workspace.";

            $systemPrompt = ($prefix !== '' ? "{$prefix}\n\n" : '')
                ."{$scopeInstruction}\n\n"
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
            'content' => $this->localChatIntelligence($message, $contextSummary, $contextType),
            'provider' => 'modrix-local',
            'model' => 'deterministic-crm-v1',
        ];
    }

    /**
     * @param  array{label: string, facts: list<string>, summary: string}  $contextSummary
     */
    private function localChatIntelligence(string $message, array $contextSummary, ?string $contextType = null): string
    {
        $lower = Str::lower($message);
        $bullets = implode("\n", array_map(fn (string $f) => "- {$f}", $contextSummary['facts']));

        if (Str::contains($lower, ['email', 'draft', 'follow up', 'follow-up', 'outreach', 'write'])) {
            return "**AI Summary Snapshot ({$contextSummary['label']})**\n{$bullets}\n\n"
                ."**Suggested Follow-Up Draft for {$contextSummary['label']}**\n"
                ."Subject: Next steps & follow-up — {$contextSummary['label']}\n\n"
                ."Hi there,\n\n"
                ."Following up on our recent timeline activity and notes for {$contextSummary['label']}. Let's schedule a quick checkpoint this week to align on open deliverables and next steps.\n\n"
                .'Best regards,';
        }

        if ($contextType !== null) {
            return "**AI Summary — {$contextSummary['label']}**\n{$bullets}\n\n"
                ."**Key Takeaways & Next Step**\n"
                ."- This summary includes only the profile, timeline history, notes, emails, deals, and billing records on **{$contextSummary['label']}**.\n"
                .'- Ask me to *draft a follow-up email*, *prepare call talking points*, or *recommend the next action* for this record.';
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

    /**
     * Generate either a full multi-block website page or rewrite a single block's copy.
     *
     * @param  array<string, mixed>  $input
     * @return array<string, mixed>
     */
    public function generateWebsitePageContent(?Organization $org, array $input): array
    {
        $mode = (string) ($input['mode'] ?? 'full_page');
        $brandName = trim((string) ($input['brand_name'] ?? ($org?->name ?: 'ModrixCRM'))) ?: 'ModrixCRM';
        $tone = trim((string) ($input['tone'] ?? 'Professional & Persuasive')) ?: 'Professional & Persuasive';
        $resolved = $org ? $this->resolveWorkspaceAiConfig($org) : ['mode' => 'disabled', 'api_key' => ''];

        if ($mode === 'rewrite_block') {
            $blockType = (string) ($input['block_type'] ?? 'hero_centered');
            $currentProps = is_array($input['current_props'] ?? null) ? $input['current_props'] : [];
            $instruction = trim((string) ($input['instruction'] ?? 'Make this section clearer, punchier, and higher-converting.'));

            if (($resolved['mode'] ?? 'disabled') !== 'disabled' && ! empty($resolved['api_key'])) {
                $sys = "You are a conversion-focused website copywriter for '{$brandName}'. "
                    .'Return strictly valid JSON containing updated string/array properties to merge into the website block props. '
                    .'Preserve the exact structure and array keys of any items/tiers/bullets/links arrays present. Do not wrap in markdown fences.';

                $usr = "Block type: {$blockType}\n"
                    ."Desired tone: {$tone}\n"
                    ."Instruction: {$instruction}\n"
                    .'Current block props JSON: '.json_encode($currentProps, JSON_UNESCAPED_UNICODE);

                $res = $this->callLlm(
                    $resolved,
                    $sys,
                    [['role' => 'user', 'content' => $usr]],
                    ['timeout' => 22, 'temperature' => 0.65, 'max_tokens' => 1100, 'json_mode' => true]
                );

                if ($res['ok'] && is_string($res['content']) && $res['content'] !== '') {
                    $clean = preg_replace('/^```(?:json)?\s*|\s*```$/m', '', trim($res['content'])) ?? $res['content'];
                    $decoded = json_decode(trim($clean), true);
                    if (is_array($decoded) && ! empty($decoded)) {
                        $unwrapped = isset($decoded['props']) && is_array($decoded['props']) ? $decoded['props'] : $decoded;

                        return [
                            'props' => array_replace($currentProps, $unwrapped),
                            'source' => 'ai',
                            'provider' => (string) $res['provider'],
                            'model' => (string) $res['model'],
                        ];
                    }
                }
            }

            return $this->localRewriteWebsiteBlock($brandName, $blockType, $currentProps, $instruction, $tone);
        }

        // Full page generation
        $industry = strtolower(trim((string) ($input['industry'] ?? 'saas'))) ?: 'saas';
        $goal = strtolower(trim((string) ($input['goal'] ?? 'leads'))) ?: 'leads';
        $prompt = trim((string) ($input['prompt'] ?? ''));

        $copyPack = null;
        $source = 'template';
        $provider = 'smart-copy-engine';
        $model = 'conversion-architect-v2';

        if (($resolved['mode'] ?? 'disabled') !== 'disabled' && ! empty($resolved['api_key'])) {
            $sys = "You are a senior conversion rate optimization architect designing a landing page for '{$brandName}'. "
                .'Output strictly valid JSON with keys: '
                .'"page_title" (string), "meta_description" (string), '
                .'"hero_badge" (string), "hero_headline" (string), "hero_subheadline" (string), "primary_cta" (string), "secondary_cta" (string), "trust_note" (string), '
                .'"stats" (array of 4 objects with "value" and "label"), '
                .'"features_headline" (string), "features_subheadline" (string), "features" (array of 3 objects with "icon" in [sparkles,briefcase,layers,shield,zap,globe], "title", "description"), '
                .'"steps_headline" (string), "steps" (array of 3 objects with "step", "title", "description"), '
                .'"testimonials" (array of 3 objects with "quote", "author", "role"), '
                .'"faqs" (array of 3 objects with "question", "answer"), '
                .'"form_headline" (string), "form_subheadline" (string), "form_cta" (string). '
                .'No markdown fences.';

            $usr = "Brand: {$brandName}\nIndustry: {$industry}\nPrimary Goal: {$goal}\nTone: {$tone}\n"
                .'Business / Offer Description: '.($prompt !== '' ? $prompt : "High-converting {$industry} website for {$brandName}.");

            $res = $this->callLlm(
                $resolved,
                $sys,
                [['role' => 'user', 'content' => $usr]],
                ['timeout' => 28, 'temperature' => 0.65, 'max_tokens' => 1800, 'json_mode' => true]
            );

            if ($res['ok'] && is_string($res['content']) && $res['content'] !== '') {
                $clean = preg_replace('/^```(?:json)?\s*|\s*```$/m', '', trim($res['content'])) ?? $res['content'];
                $decoded = json_decode(trim($clean), true);
                if (is_array($decoded) && ! empty($decoded['hero_headline'])) {
                    $copyPack = $decoded;
                    $source = 'ai';
                    $provider = (string) $res['provider'];
                    $model = (string) $res['model'];
                }
            }
        }

        return $this->assembleGeneratedWebsitePage($brandName, $industry, $goal, $tone, $prompt, $copyPack, $source, $provider, $model);
    }

    /**
     * @param  array<string, mixed>  $currentProps
     * @return array<string, mixed>
     */
    private function localRewriteWebsiteBlock(
        string $brandName,
        string $blockType,
        array $currentProps,
        string $instruction,
        string $tone
    ): array {
        $next = $currentProps;
        $lower = Str::lower($instruction.' '.$tone);
        $isShort = Str::contains($lower, ['short', 'concise', 'punch', 'minimal', 'brief']);
        $isUrgent = Str::contains($lower, ['urgent', 'scarcity', 'promo', 'offer', 'fast', 'now']);
        $isLuxury = Str::contains($lower, ['luxury', 'executive', 'enterprise', 'premium', 'editorial']);

        if (isset($next['headline']) && is_string($next['headline'])) {
            $base = trim($next['headline']);
            if ($isShort) {
                $words = preg_split('/\s+/', $base) ?: [];
                $next['headline'] = count($words) > 7
                    ? implode(' ', array_slice($words, 0, 7))
                    : "Accelerate growth with {$brandName}";
            } elseif ($isUrgent) {
                $next['headline'] = "Claim your competitive edge with {$brandName} today";
            } elseif ($isLuxury) {
                $next['headline'] = "Precision-engineered excellence for modern leaders — {$brandName}";
            } else {
                $next['headline'] = $instruction !== '' && strlen($instruction) > 18 && ! Str::startsWith($lower, ['make', 'rewrite', 'improve'])
                    ? ucfirst(rtrim($instruction, '.'))." with {$brandName}"
                    : "Unlock measurable revenue and effortless execution with {$brandName}";
            }
        }

        if (isset($next['subheadline']) && is_string($next['subheadline'])) {
            if ($isShort) {
                $next['subheadline'] = 'Streamline operations, capture qualified demand, and close deals faster in one unified platform.';
            } elseif ($isUrgent) {
                $next['subheadline'] = 'Join fast-moving teams already converting 42% more pipeline. Limited onboarding slots available this month.';
            } elseif ($isLuxury) {
                $next['subheadline'] = 'Designed for discerning organizations demanding white-glove reliability, governance, and measurable ROI.';
            } else {
                $next['subheadline'] = "Everything {$brandName} customers need to attract high-intent prospects, automate follow-ups, and deliver standout experiences.";
            }
        }

        if (isset($next['badge']) && is_string($next['badge'])) {
            $next['badge'] = $isUrgent
                ? 'Limited-Time Release • Priority Access Open'
                : ($isLuxury ? "Signature Edition • {$brandName}" : "Trusted by Industry Leaders • {$brandName}");
        }

        if (isset($next['eyebrow']) && is_string($next['eyebrow'])) {
            $next['eyebrow'] = $isUrgent ? 'Act Now' : ($isLuxury ? 'Bespoke Capabilities' : 'Proven Impact');
        }

        if (isset($next['primaryCtaText']) && is_string($next['primaryCtaText'])) {
            $next['primaryCtaText'] = $isUrgent ? 'Claim Your Spot Now' : ($isLuxury ? 'Schedule Private Briefing' : 'Get Started Free');
        }

        if (isset($next['ctaText']) && is_string($next['ctaText'])) {
            $next['ctaText'] = $isUrgent ? 'Start Today' : ($isLuxury ? 'Request Consultation' : 'Book a Walkthrough');
        }

        if (isset($next['submitText']) && is_string($next['submitText'])) {
            $next['submitText'] = $isUrgent ? 'Lock In Priority Access' : 'Request Personalized Demo';
        }

        return [
            'props' => $next,
            'source' => 'template',
            'provider' => 'smart-copy-engine',
            'model' => 'conversion-rewriter-v2',
        ];
    }

    /**
     * @param  array<string, mixed>|null  $aiCopy
     * @return array<string, mixed>
     */
    private function assembleGeneratedWebsitePage(
        string $brandName,
        string $industry,
        string $goal,
        string $tone,
        string $prompt,
        ?array $aiCopy,
        string $source,
        string $provider,
        string $model
    ): array {
        $palettes = [
            'saas' => ['primaryColor' => '#102D84', 'accentColor' => '#2563EB', 'fontFamily' => 'inter', 'buttonRadius' => 'rounded-xl'],
            'agency' => ['primaryColor' => '#0F766E', 'accentColor' => '#14B8A6', 'fontFamily' => 'poppins', 'buttonRadius' => 'rounded-full'],
            'real_estate' => ['primaryColor' => '#78350F', 'accentColor' => '#D97706', 'fontFamily' => 'serif', 'buttonRadius' => 'rounded-lg'],
            'ecommerce' => ['primaryColor' => '#BE123C', 'accentColor' => '#F43F5E', 'fontFamily' => 'poppins', 'buttonRadius' => 'rounded-full'],
            'healthcare' => ['primaryColor' => '#0369A1', 'accentColor' => '#0EA5E9', 'fontFamily' => 'inter', 'buttonRadius' => 'rounded-xl'],
            'finance' => ['primaryColor' => '#0F172A', 'accentColor' => '#10B981', 'fontFamily' => 'inter', 'buttonRadius' => 'rounded-lg'],
            'event' => ['primaryColor' => '#5B21B6', 'accentColor' => '#8B5CF6', 'fontFamily' => 'poppins', 'buttonRadius' => 'rounded-full'],
        ];
        $theme = array_merge([
            'backgroundColor' => '#FFFFFF',
            'textColor' => '#0F172A',
        ], $palettes[$industry] ?? $palettes['saas']);

        $ctaLabel = match ($goal) {
            'demo' => 'Book a Live Demo',
            'booking' => 'Schedule Appointment',
            'sales' => 'Claim Launch Offer',
            'newsletter' => 'Join Early Access',
            default => 'Get Started Today',
        };

        $topicSummary = $prompt !== ''
            ? rtrim($prompt, '.')
            : "Unify customer acquisition, automated workflows, and measurable outcomes with {$brandName}";

        $idSuffix = fn () => Str::lower(Str::random(6));

        $heroHeadline = $aiCopy['hero_headline'] ?? match ($industry) {
            'real_estate' => "Discover signature properties & seamless advisory with {$brandName}",
            'agency' => "Scale predictable pipeline and revenue velocity with {$brandName}",
            'healthcare' => "Modern, patient-first care & effortless scheduling at {$brandName}",
            'ecommerce' => "Crafted for everyday performance — explore the new {$brandName} collection",
            'finance' => "Institutional-grade clarity and wealth strategy from {$brandName}",
            'event' => "Join industry pioneers live at the {$brandName} Executive Summit",
            default => "Accelerate revenue, automate workflows, and delight clients with {$brandName}",
        };

        $heroSub = $aiCopy['hero_subheadline'] ?? "{$topicSummary}. Built for teams that value speed, transparency, and measurable ROI.";
        $primaryCta = $aiCopy['primary_cta'] ?? $ctaLabel;
        $secondaryCta = $aiCopy['secondary_cta'] ?? 'See How It Works';

        $stats = is_array($aiCopy['stats'] ?? null) && count($aiCopy['stats']) >= 3
            ? $aiCopy['stats']
            : [
                ['value' => '3.6x', 'label' => 'Faster Time to Value'],
                ['value' => '98.4%', 'label' => 'Client Satisfaction'],
                ['value' => '42%', 'label' => 'Conversion Lift'],
                ['value' => '24/7', 'label' => 'Dedicated Support'],
            ];

        $features = is_array($aiCopy['features'] ?? null) && count($aiCopy['features']) >= 3
            ? $aiCopy['features']
            : [
                [
                    'icon' => 'sparkles',
                    'title' => 'Intelligent Automation',
                    'description' => 'Eliminate repetitive manual handoffs so your team focuses on high-value relationships.',
                ],
                [
                    'icon' => 'briefcase',
                    'title' => 'End-to-End Visibility',
                    'description' => 'Track every inquiry, milestone, and revenue opportunity in real time from one hub.',
                ],
                [
                    'icon' => 'shield',
                    'title' => 'Enterprise-Ready Trust',
                    'description' => 'Built with granular permissions, auditability, and white-glove onboarding support.',
                ],
            ];

        $steps = is_array($aiCopy['steps'] ?? null) && count($aiCopy['steps']) >= 3
            ? $aiCopy['steps']
            : [
                [
                    'step' => '01',
                    'title' => 'Share Your Goals',
                    'description' => 'Tell us about your objectives, timeline, and current workflow bottlenecks.',
                ],
                [
                    'step' => '02',
                    'title' => 'Tailored Blueprint',
                    'description' => "Our {$brandName} specialists configure a turnkey setup aligned to your KPIs.",
                ],
                [
                    'step' => '03',
                    'title' => 'Launch & Scale',
                    'description' => 'Go live with confidence and track conversions, pipeline, and ROI from day one.',
                ],
            ];

        $testimonials = is_array($aiCopy['testimonials'] ?? null) && count($aiCopy['testimonials']) >= 2
            ? $aiCopy['testimonials']
            : [
                [
                    'quote' => "Partnering with {$brandName} transformed our inbound conversion rate within the first 30 days.",
                    'author' => 'Sarah Jenkins',
                    'role' => 'VP of Growth, Northstar Ventures',
                ],
                [
                    'quote' => 'The onboarding was effortless and the measurable impact on our team productivity has been remarkable.',
                    'author' => 'David Alverez',
                    'role' => 'Managing Director, Horizon Group',
                ],
                [
                    'quote' => 'Clear pricing, responsive specialists, and results that exceeded every forecast we set.',
                    'author' => 'Nadia Rahman',
                    'role' => 'Chief Operating Officer, Kestrel Labs',
                ],
            ];

        $faqs = is_array($aiCopy['faqs'] ?? null) && count($aiCopy['faqs']) >= 2
            ? $aiCopy['faqs']
            : [
                [
                    'question' => "How quickly can we get started with {$brandName}?",
                    'answer' => 'Most clients complete onboarding and launch live within 48 hours with guided support from our team.',
                ],
                [
                    'question' => 'Can you tailor the solution to our existing workflow?',
                    'answer' => 'Yes — every engagement is configured around your branding, team roles, and commercial goals.',
                ],
                [
                    'question' => 'What happens after I submit the inquiry form?',
                    'answer' => 'A dedicated specialist reviews your request immediately and reaches out with tailored next steps.',
                ],
            ];

        $blocks = [
            [
                'id' => 'navbar_'.$idSuffix(),
                'type' => 'navbar',
                'variant' => 'light',
                'visible' => true,
                'props' => [
                    'brand' => $brandName,
                    'links' => [
                        ['label' => 'Capabilities', 'href' => '#features'],
                        ['label' => 'How It Works', 'href' => '#how-it-works'],
                        ['label' => 'Reviews', 'href' => '#reviews'],
                        ['label' => 'FAQ', 'href' => '#faq'],
                    ],
                    'secondaryText' => 'Contact',
                    'secondaryHref' => '#lead-capture',
                    'ctaText' => $primaryCta,
                    'ctaHref' => '#lead-capture',
                ],
            ],
            [
                'id' => 'hero_'.$idSuffix(),
                'type' => $industry === 'real_estate' || $industry === 'agency' ? 'hero_split' : 'hero_centered',
                'variant' => $industry === 'real_estate' || $industry === 'healthcare' ? 'light' : 'brand_gradient',
                'visible' => true,
                'style' => ['animation' => 'fade-up'],
                'props' => [
                    'badge' => $aiCopy['hero_badge'] ?? ucfirst(str_replace('_', ' ', $industry))." Excellence • {$brandName}",
                    'headline' => $heroHeadline,
                    'subheadline' => $heroSub,
                    'bullets' => [
                        'Fast, guided onboarding with zero disruption',
                        'Built-in analytics & direct CRM lead routing',
                        'Dedicated support from experienced specialists',
                    ],
                    'primaryCtaText' => $primaryCta,
                    'primaryCtaHref' => '#lead-capture',
                    'secondaryCtaText' => $secondaryCta,
                    'secondaryCtaHref' => '#how-it-works',
                    'trustNote' => $aiCopy['trust_note'] ?? 'No obligation • Fast response • Trusted by growing organizations',
                    'cardMetricLabel' => 'Client ROI Impact',
                    'cardMetricValue' => '+148%',
                    'cardMetricTrend' => 'Verified average growth',
                ],
            ],
            [
                'id' => 'stats_'.$idSuffix(),
                'type' => 'stats_bar',
                'variant' => 'light',
                'visible' => true,
                'props' => ['items' => $stats],
            ],
            [
                'id' => 'feat_'.$idSuffix(),
                'type' => 'features_grid',
                'variant' => 'light',
                'visible' => true,
                'style' => ['hoverEffect' => 'lift'],
                'props' => [
                    'anchor' => 'features',
                    'eyebrow' => 'Core Advantages',
                    'headline' => $aiCopy['features_headline'] ?? "Why leading organizations choose {$brandName}",
                    'subheadline' => $aiCopy['features_subheadline'] ?? 'Purpose-built capabilities engineered to convert visitors into lifelong clients.',
                    'columns' => 3,
                    'items' => $features,
                ],
            ],
            [
                'id' => 'steps_'.$idSuffix(),
                'type' => 'timeline_steps',
                'variant' => 'muted',
                'visible' => true,
                'props' => [
                    'anchor' => 'how-it-works',
                    'eyebrow' => 'Simple 3-Step Process',
                    'headline' => $aiCopy['steps_headline'] ?? 'From first conversation to measurable results',
                    'subheadline' => 'A streamlined path designed for clarity and rapid execution.',
                    'items' => $steps,
                ],
            ],
            [
                'id' => 'testi_'.$idSuffix(),
                'type' => 'testimonials',
                'variant' => 'light',
                'visible' => true,
                'props' => [
                    'anchor' => 'reviews',
                    'eyebrow' => 'Client Stories',
                    'headline' => "Trusted by teams working with {$brandName}",
                    'items' => $testimonials,
                ],
            ],
            [
                'id' => 'form_'.$idSuffix(),
                'type' => 'lead_form',
                'variant' => 'muted',
                'visible' => true,
                'props' => [
                    'anchor' => 'lead-capture',
                    'eyebrow' => 'Get Started',
                    'headline' => $aiCopy['form_headline'] ?? "Connect with the {$brandName} team",
                    'subheadline' => $aiCopy['form_subheadline'] ?? 'Complete the brief form below and we will follow up promptly.',
                    'submitText' => $aiCopy['form_cta'] ?? $primaryCta,
                    'successMessage' => "Thank you! Your message has been received by {$brandName}.",
                    'collectPhone' => true,
                    'collectCompany' => $industry !== 'healthcare' && $industry !== 'ecommerce',
                    'collectMessage' => true,
                ],
            ],
            [
                'id' => 'faq_'.$idSuffix(),
                'type' => 'faq',
                'variant' => 'light',
                'visible' => true,
                'props' => [
                    'anchor' => 'faq',
                    'eyebrow' => 'Common Questions',
                    'headline' => 'Frequently Asked Questions',
                    'items' => $faqs,
                ],
            ],
            [
                'id' => 'footer_'.$idSuffix(),
                'type' => 'footer',
                'variant' => 'dark',
                'visible' => true,
                'props' => [
                    'brand' => $brandName,
                    'tagline' => Str::limit($topicSummary, 110),
                    'copyright' => '© '.date('Y')." {$brandName}. All rights reserved.",
                    'links' => [
                        ['label' => 'Capabilities', 'href' => '#features'],
                        ['label' => 'Process', 'href' => '#how-it-works'],
                        ['label' => 'FAQ', 'href' => '#faq'],
                        ['label' => 'Contact', 'href' => '#lead-capture'],
                    ],
                ],
            ],
        ];

        $pageTitle = $aiCopy['page_title'] ?? "{$brandName} — ".ucfirst(str_replace('_', ' ', $industry));

        return [
            'title' => $pageTitle,
            'seo' => [
                'meta_title' => $pageTitle,
                'meta_description' => $aiCopy['meta_description'] ?? Str::limit($heroSub, 155),
            ],
            'theme' => $theme,
            'blocks' => $blocks,
            'source' => $source,
            'provider' => $provider,
            'model' => $model,
        ];
    }
}

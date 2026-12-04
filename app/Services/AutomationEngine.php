<?php

namespace App\Services;

use App\Models\Activity;
use App\Models\Automation;
use App\Models\AutomationRun;
use App\Models\Contact;
use App\Models\Deal;
use App\Models\Organization;
use App\Models\PlatformSetting;
use App\Models\Project;
use App\Models\Task;
use App\Support\TenantContext;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Throwable;

class AutomationEngine
{
    private static int $depth = 0;

    public function __construct(
        private readonly NotificationService $notifications,
        private readonly AuditService $audit,
    ) {}

    public function evaluate(string $event, array $payload): int
    {
        if (self::$depth >= 2) {
            return 0;
        }

        $orgId = TenantContext::id() ?? (isset($payload['org_id']) ? (int) $payload['org_id'] : null);

        if ($orgId === null) {
            return 0;
        }

        self::$depth++;
        $executed = 0;

        try {
            $automations = Automation::withoutGlobalScopes()
                ->where('org_id', $orgId)
                ->where('active', true)
                ->where('trigger_event', $event)
                ->orderBy('id')
                ->get();

            foreach ($automations as $automation) {
                $run = $this->runAutomation($automation, $event, $payload, $orgId, false);
                if ($run->status === 'success') {
                    $executed++;
                }
            }

            return $executed;
        } finally {
            self::$depth--;
        }
    }

    public function testRun(Automation $automation, array $samplePayload = []): AutomationRun
    {
        $orgId = (int) ($automation->org_id ?? TenantContext::id());
        $payload = $samplePayload !== []
            ? $samplePayload
            : $this->buildSamplePayload($automation, $orgId);

        return $this->runAutomation($automation, $automation->trigger_event, $payload, $orgId, true);
    }

    private function runAutomation(
        Automation $automation,
        string $event,
        array $payload,
        int $orgId,
        bool $isTestRun
    ): AutomationRun {
        $data = $this->normalizePayload($payload);
        [$entityType, $entityId] = $this->resolveEntity($event, $payload, $data);

        $conditions = is_array($automation->conditions) ? $automation->conditions : [];
        $check = $this->matchesConditions($conditions, $data);

        if (! $check['matched']) {
            return AutomationRun::withoutGlobalScopes()->create([
                'org_id' => $orgId,
                'automation_id' => $automation->id,
                'trigger_event' => $event,
                'entity_type' => $entityType,
                'entity_id' => $entityId,
                'status' => 'skipped',
                'summary' => ($isTestRun ? '[Test Run] ' : '').($check['reason'] ?? 'Conditions not met'),
                'executed_at' => now(),
            ]);
        }

        try {
            $summaries = [];
            $actions = is_array($automation->actions) ? $automation->actions : [];

            foreach ($actions as $action) {
                if (! is_array($action) || empty($action['type'])) {
                    continue;
                }

                $summaries[] = $this->executeAction($action, $automation, $event, $data, $entityType, $entityId, $orgId);
            }

            $summaryText = $summaries !== []
                ? implode('; ', array_filter($summaries))
                : 'Executed with no actions';

            if ($isTestRun) {
                $summaryText = '[Test Run] '.$summaryText;
            }

            $now = now();
            $automation->newQueryWithoutScopes()
                ->where('id', $automation->id)
                ->increment('runs_count', 1, ['last_run_at' => $now]);
            $automation->refresh();

            $run = AutomationRun::withoutGlobalScopes()->create([
                'org_id' => $orgId,
                'automation_id' => $automation->id,
                'trigger_event' => $event,
                'entity_type' => $entityType,
                'entity_id' => $entityId,
                'status' => 'success',
                'summary' => $summaryText,
                'executed_at' => $now,
            ]);

            $this->audit->record(
                $isTestRun ? 'automation.test_run' : 'automation.executed',
                'automation',
                $automation->id,
                [
                    'org_id' => $orgId,
                    'name' => $automation->name,
                    'trigger_event' => $event,
                    'run_id' => $run->id,
                    'summary' => $summaryText,
                ]
            );

            return $run;
        } catch (Throwable $e) {
            Log::warning('Automation execution failed', [
                'automation_id' => $automation->id,
                'event' => $event,
                'org_id' => $orgId,
                'error' => $e->getMessage(),
            ]);

            $run = AutomationRun::withoutGlobalScopes()->create([
                'org_id' => $orgId,
                'automation_id' => $automation->id,
                'trigger_event' => $event,
                'entity_type' => $entityType,
                'entity_id' => $entityId,
                'status' => 'failed',
                'summary' => ($isTestRun ? '[Test Run] ' : '').$e->getMessage(),
                'executed_at' => now(),
            ]);

            $this->audit->record('automation.failed', 'automation', $automation->id, [
                'org_id' => $orgId,
                'name' => $automation->name,
                'trigger_event' => $event,
                'error' => $e->getMessage(),
            ]);

            return $run;
        }
    }

    private function normalizePayload(array $payload): array
    {
        $merged = $payload;

        foreach (['deal', 'contact', 'task', 'invoice', 'ticket'] as $nestedKey) {
            if (isset($payload[$nestedKey]) && is_array($payload[$nestedKey])) {
                $merged = array_merge($payload[$nestedKey], $merged);
            }
        }

        return $merged;
    }

    /**
     * @return array{0: ?string, 1: ?int}
     */
    private function resolveEntity(string $event, array $rawPayload, array $normalized): array
    {
        $prefix = explode('.', $event)[0] ?? null;
        $entityType = in_array($prefix, ['deal', 'contact', 'task', 'invoice', 'ticket'], true)
            ? $prefix
            : null;

        $id = null;
        if ($entityType && isset($rawPayload[$entityType]['id']) && is_numeric($rawPayload[$entityType]['id'])) {
            $id = (int) $rawPayload[$entityType]['id'];
        } elseif (isset($normalized['id']) && is_numeric($normalized['id'])) {
            $id = (int) $normalized['id'];
        }

        return [$entityType, $id];
    }

    /**
     * @return array{matched: bool, reason: ?string}
     */
    private function matchesConditions(array $conditions, array $data): array
    {
        if (isset($conditions['min_value']) && $conditions['min_value'] !== '' && $conditions['min_value'] !== null) {
            $min = (float) $conditions['min_value'];
            $actual = $data['value'] ?? $data['total'] ?? $data['amount'] ?? null;
            if ($actual === null || (float) $actual < $min) {
                $actualDisplay = $actual === null ? 'none' : number_format((float) $actual, 0);

                return [
                    'matched' => false,
                    'reason' => "Skipped: value ({$actualDisplay}) below min_value ({$min})",
                ];
            }
        }

        if (isset($conditions['max_value']) && $conditions['max_value'] !== '' && $conditions['max_value'] !== null) {
            $max = (float) $conditions['max_value'];
            $actual = $data['value'] ?? $data['total'] ?? $data['amount'] ?? null;
            if ($actual !== null && (float) $actual > $max) {
                return [
                    'matched' => false,
                    'reason' => "Skipped: value ({$actual}) above max_value ({$max})",
                ];
            }
        }

        if (! empty($conditions['stage'])) {
            $expected = (string) $conditions['stage'];
            $actual = (string) ($data['stage'] ?? '');
            if (strcasecmp($actual, $expected) !== 0) {
                return [
                    'matched' => false,
                    'reason' => "Skipped: stage '{$actual}' != '{$expected}'",
                ];
            }
        }

        if (! empty($conditions['lead_status'])) {
            $expected = (string) $conditions['lead_status'];
            $actual = (string) ($data['lead_status'] ?? '');
            if (strcasecmp($actual, $expected) !== 0) {
                return [
                    'matched' => false,
                    'reason' => "Skipped: lead_status '{$actual}' != '{$expected}'",
                ];
            }
        }

        if (! empty($conditions['priority'])) {
            $expected = (string) $conditions['priority'];
            $actual = (string) ($data['priority'] ?? '');
            if (strcasecmp($actual, $expected) !== 0) {
                return [
                    'matched' => false,
                    'reason' => "Skipped: priority '{$actual}' != '{$expected}'",
                ];
            }
        }

        if (isset($conditions['min_lead_score']) && $conditions['min_lead_score'] !== '' && $conditions['min_lead_score'] !== null) {
            $minScore = (int) $conditions['min_lead_score'];
            $actualScore = isset($data['lead_score']) ? (int) $data['lead_score'] : null;
            if ($actualScore === null || $actualScore < $minScore) {
                return [
                    'matched' => false,
                    'reason' => "Skipped: lead_score below {$minScore}",
                ];
            }
        }

        if (! empty($conditions['form_id'])) {
            $expectedFormId = (int) $conditions['form_id'];
            $actualFormId = isset($data['form_id']) ? (int) $data['form_id'] : 0;
            if ($actualFormId !== $expectedFormId) {
                return [
                    'matched' => false,
                    'reason' => "Skipped: form_id ({$actualFormId}) != {$expectedFormId}",
                ];
            }
        }

        return ['matched' => true, 'reason' => null];
    }

    private function executeAction(
        array $action,
        Automation $automation,
        string $event,
        array $data,
        ?string $entityType,
        ?int $entityId,
        int $orgId
    ): string {
        return match ($action['type']) {
            'create_task' => $this->actionCreateTask($action, $automation, $data, $entityType, $entityId, $orgId),
            'send_notification' => $this->actionSendNotification($action, $automation, $event, $data, $entityType, $entityId, $orgId),
            'send_email' => $this->actionSendEmail($action, $automation, $data, $orgId),
            'update_lead_score' => $this->actionUpdateLeadScore($action, $data, $entityType, $entityId, $orgId),
            'create_activity' => $this->actionCreateActivity($action, $automation, $data, $entityType, $entityId, $orgId),
            default => "Ignored unknown action '{$action['type']}'",
        };
    }

    private function actionSendEmail(
        array $action,
        Automation $automation,
        array $data,
        int $orgId
    ): string {
        $demoUrl = trim($this->interpolate((string) ($action['demo_url'] ?? ''), $data));
        $mergedData = $demoUrl !== '' ? [...$data, 'demo_url' => $demoUrl] : $data;

        $recipientRaw = trim($this->interpolate((string) ($action['to'] ?? '{{email}}'), $mergedData));
        $recipientEmail = filter_var($recipientRaw, FILTER_VALIDATE_EMAIL)
            ? $recipientRaw
            : (filter_var((string) ($data['email'] ?? ''), FILTER_VALIDATE_EMAIL) ? (string) $data['email'] : '');

        if ($recipientEmail === '') {
            return 'Skipped send_email: no valid recipient email address';
        }

        $subject = trim($this->interpolate((string) ($action['subject'] ?? 'Your Demo Link'), $mergedData));
        if ($subject === '') {
            $subject = 'Your Demo Link';
        }

        $body = trim($this->interpolate((string) ($action['body'] ?? "Hi {{name}},\n\nHere is your demo link:\n{{demo_url}}"), $mergedData));
        if ($demoUrl !== '' && ! str_contains($body, $demoUrl)) {
            $body .= "\n\nAccess your demo here: {$demoUrl}";
        }

        $orgName = Organization::find($orgId)?->name ?? 'ModrixCRM';
        $recipientName = is_string($data['name'] ?? null) ? $data['name'] : null;

        PlatformSetting::applyRuntimeConfig();

        Mail::raw($body, function ($message) use ($recipientEmail, $recipientName, $subject, $orgName): void {
            $message->to($recipientEmail, $recipientName ?: null)
                ->subject("{$subject} — {$orgName}");
        });

        return "Sent email \"{$subject}\" to {$recipientEmail}";
    }

    private function actionCreateTask(
        array $action,
        Automation $automation,
        array $data,
        ?string $entityType,
        ?int $entityId,
        int $orgId
    ): string {
        $projectId = $this->resolveProjectId($action, $data, $entityType, $entityId, $orgId);

        $assigneeId = ! empty($action['assignee_id'])
            ? (int) $action['assignee_id']
            : (! empty($data['owner_id']) ? (int) $data['owner_id'] : (! empty($data['assignee_id']) ? (int) $data['assignee_id'] : null));

        if ($assigneeId && ! $this->isOrgMember($orgId, $assigneeId)) {
            $assigneeId = null;
        }

        $fallbackLabel = $data['title'] ?? $data['name'] ?? $data['number'] ?? $automation->name;
        $title = $this->interpolate((string) ($action['title'] ?? "Follow up: {$fallbackLabel}"), $data);
        $description = isset($action['description']) && $action['description'] !== ''
            ? $this->interpolate((string) $action['description'], $data)
            : "Automatically created by workflow \"{$automation->name}\".";

        $priorityCandidate = $action['priority'] ?? 'medium';
        $priority = in_array($priorityCandidate, ['low', 'medium', 'high', 'urgent'], true)
            ? $priorityCandidate
            : 'medium';

        $statusCandidate = $action['status'] ?? 'todo';
        $status = in_array($statusCandidate, ['backlog', 'todo', 'in_progress', 'review', 'done'], true)
            ? $statusCandidate
            : 'todo';

        $dueDays = isset($action['due_days']) && is_numeric($action['due_days'])
            ? (int) $action['due_days']
            : 2;

        $dueDate = ! empty($action['due_date'])
            ? $action['due_date']
            : now()->addDays(max(0, $dueDays))->toDateString();

        $task = Task::withoutGlobalScopes()->create([
            'org_id' => $orgId,
            'project_id' => $projectId,
            'assignee_id' => $assigneeId,
            'title' => mb_substr($title, 0, 255),
            'description' => $description,
            'status' => $status,
            'priority' => $priority,
            'due_date' => $dueDate,
        ]);

        return "Created task \"{$task->title}\" (#{$task->id})";
    }

    private function actionSendNotification(
        array $action,
        Automation $automation,
        string $event,
        array $data,
        ?string $entityType,
        ?int $entityId,
        int $orgId
    ): string {
        $title = $this->interpolate(
            (string) ($action['title'] ?? "Automation: {$automation->name}"),
            $data
        );
        $body = isset($action['body']) && $action['body'] !== ''
            ? $this->interpolate((string) $action['body'], $data)
            : (isset($action['message']) && $action['message'] !== ''
                ? $this->interpolate((string) $action['message'], $data)
                : "Triggered by {$event}");
        $url = $action['url'] ?? $this->resolveEntityUrl($entityType, $entityId);

        $recipientIds = $this->resolveNotificationRecipients($action, $data, $orgId);

        if ($recipientIds === []) {
            return 'No recipient available for notification';
        }

        $sent = 0;
        foreach ($recipientIds as $userId) {
            if ($this->notifications->notify($userId, 'automation.triggered', $title, $body, $url, $orgId)) {
                $sent++;
            }
        }

        return "Sent notification \"{$title}\" to {$sent} user(s)";
    }

    private function actionUpdateLeadScore(
        array $action,
        array $data,
        ?string $entityType,
        ?int $entityId,
        int $orgId
    ): string {
        $contactId = $entityType === 'contact' && $entityId
            ? $entityId
            : (! empty($data['contact_id']) ? (int) $data['contact_id'] : null);

        $contact = $contactId
            ? Contact::withoutGlobalScopes()->where('org_id', $orgId)->find($contactId)
            : null;

        if (! $contact) {
            return 'Skipped lead score update (no matching contact)';
        }

        $previousScore = (int) $contact->lead_score;

        if (isset($action['lead_score']) && is_numeric($action['lead_score'])) {
            $newScore = (int) $action['lead_score'];
        } else {
            $delta = (int) ($action['score_delta'] ?? $action['delta'] ?? $action['points'] ?? 15);
            $newScore = $previousScore + $delta;
        }

        $newScore = max(0, min(100, $newScore));
        $updates = ['lead_score' => $newScore];

        if (! empty($action['lead_status']) && in_array($action['lead_status'], ['new', 'contacted', 'qualified', 'customer', 'churned'], true)) {
            $updates['lead_status'] = $action['lead_status'];
        }

        $contact->update($updates);

        return "Updated {$contact->name} lead score ({$previousScore} → {$newScore})";
    }

    private function actionCreateActivity(
        array $action,
        Automation $automation,
        array $data,
        ?string $entityType,
        ?int $entityId,
        int $orgId
    ): string {
        $typeCandidate = $action['activity_type'] ?? 'note';
        $type = in_array($typeCandidate, ['call', 'email', 'meeting', 'note'], true)
            ? $typeCandidate
            : 'note';

        $subject = $this->interpolate(
            (string) ($action['subject'] ?? "Automated log: {$automation->name}"),
            $data
        );
        $body = isset($action['body']) && $action['body'] !== ''
            ? $this->interpolate((string) $action['body'], $data)
            : "Logged automatically by workflow \"{$automation->name}\".";

        $contactId = $entityType === 'contact' ? $entityId : (! empty($data['contact_id']) ? (int) $data['contact_id'] : null);
        $dealId = $entityType === 'deal' ? $entityId : (! empty($data['deal_id']) ? (int) $data['deal_id'] : null);
        $projectId = $entityType === 'project' ? $entityId : (! empty($data['project_id']) ? (int) $data['project_id'] : null);

        if ($contactId && ! Contact::withoutGlobalScopes()->where('org_id', $orgId)->where('id', $contactId)->exists()) {
            $contactId = null;
        }
        if ($dealId && ! Deal::withoutGlobalScopes()->where('org_id', $orgId)->where('id', $dealId)->exists()) {
            $dealId = null;
        }
        if ($projectId && ! Project::withoutGlobalScopes()->where('org_id', $orgId)->where('id', $projectId)->exists()) {
            $projectId = null;
        }

        $actorId = Auth::id() ?? (! empty($data['owner_id']) ? (int) $data['owner_id'] : null);
        if ($actorId && ! $this->isOrgMember($orgId, $actorId)) {
            $actorId = null;
        }

        $activity = Activity::withoutGlobalScopes()->create([
            'org_id' => $orgId,
            'actor_id' => $actorId,
            'contact_id' => $contactId,
            'deal_id' => $dealId,
            'project_id' => $projectId,
            'type' => $type,
            'subject' => mb_substr($subject, 0, 255),
            'body' => $body,
        ]);

        return "Created {$activity->type} activity \"{$activity->subject}\"";
    }

    private function resolveProjectId(
        array $action,
        array $data,
        ?string $entityType,
        ?int $entityId,
        int $orgId
    ): int {
        if (! empty($action['project_id'])) {
            $project = Project::withoutGlobalScopes()
                ->where('org_id', $orgId)
                ->find((int) $action['project_id']);
            if ($project) {
                return $project->id;
            }
        }

        if (! empty($data['project_id'])) {
            $project = Project::withoutGlobalScopes()
                ->where('org_id', $orgId)
                ->find((int) $data['project_id']);
            if ($project) {
                return $project->id;
            }
        }

        if ($entityType === 'deal' && $entityId) {
            $dealProject = Project::withoutGlobalScopes()
                ->where('org_id', $orgId)
                ->where('deal_id', $entityId)
                ->first();
            if ($dealProject) {
                return $dealProject->id;
            }
        }

        $existing = Project::withoutGlobalScopes()
            ->where('org_id', $orgId)
            ->orderBy('id')
            ->first();

        if ($existing) {
            return $existing->id;
        }

        $fallback = Project::withoutGlobalScopes()->create([
            'org_id' => $orgId,
            'name' => 'CRM Automation Tasks',
            'description' => 'Default project for workflow automation tasks.',
            'status' => 'active',
            'priority' => 'medium',
            'budget' => 0,
        ]);

        return $fallback->id;
    }

    /**
     * @return int[]
     */
    private function resolveNotificationRecipients(array $action, array $data, int $orgId): array
    {
        if (! empty($action['user_id'])) {
            $userId = (int) $action['user_id'];
            if ($this->isOrgMember($orgId, $userId)) {
                return [$userId];
            }
        }

        $target = $action['target'] ?? 'owner';

        if ($target === 'admins') {
            $org = Organization::find($orgId);
            if ($org) {
                $adminIds = $org->users()
                    ->wherePivotIn('role', ['owner', 'admin'])
                    ->pluck('users.id')
                    ->map(fn ($id) => (int) $id)
                    ->all();
                if ($adminIds !== []) {
                    return $adminIds;
                }
            }
        }

        $ownerId = $data['owner_id'] ?? $data['assignee_id'] ?? Auth::id();
        if ($ownerId && $this->isOrgMember($orgId, (int) $ownerId)) {
            return [(int) $ownerId];
        }

        $org = Organization::find($orgId);
        if ($org) {
            $firstUserId = $org->users()->orderBy('users.id')->value('users.id');
            if ($firstUserId) {
                return [(int) $firstUserId];
            }
        }

        return [];
    }

    private function isOrgMember(int $orgId, int $userId): bool
    {
        return DB::table('organization_user')
            ->where('org_id', $orgId)
            ->where('user_id', $userId)
            ->exists();
    }

    private function resolveEntityUrl(?string $entityType, ?int $entityId): string
    {
        return match ($entityType) {
            'contact' => $entityId ? "/contacts/{$entityId}" : '/contacts',
            'deal' => '/deals',
            'task' => '/tasks',
            'invoice' => $entityId ? "/invoices/{$entityId}" : '/invoices',
            default => '/automations',
        };
    }

    private function interpolate(string $template, array $data): string
    {
        return (string) preg_replace_callback('/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/', function (array $matches) use ($data): string {
            $key = $matches[1];
            $value = data_get($data, $key);

            if ($value === null && str_contains($key, '.')) {
                $shortKey = explode('.', $key, 2)[1];
                $value = $data[$shortKey] ?? null;
            }

            if (is_scalar($value)) {
                return (string) $value;
            }

            return $matches[0];
        }, $template);
    }

    private function buildSamplePayload(Automation $automation, int $orgId): array
    {
        $conditions = is_array($automation->conditions) ? $automation->conditions : [];
        $ownerId = Auth::id() ?? Organization::find($orgId)?->users()->value('users.id');
        $contact = Contact::withoutGlobalScopes()->where('org_id', $orgId)->first();
        $deal = Deal::withoutGlobalScopes()->where('org_id', $orgId)->first();

        $sampleValue = isset($conditions['min_value']) && is_numeric($conditions['min_value'])
            ? max(25000, (float) $conditions['min_value'])
            : 25000;

        return match ($automation->trigger_event) {
            'deal.won', 'deal.stage_changed', 'deal.created' => [
                'id' => $deal?->id ?? 1,
                'org_id' => $orgId,
                'title' => $deal?->title ?? 'Sample Enterprise Expansion',
                'value' => $sampleValue,
                'stage' => $conditions['stage'] ?? ($automation->trigger_event === 'deal.won' ? 'won' : 'negotiation'),
                'priority' => $conditions['priority'] ?? 'high',
                'contact_id' => $deal?->contact_id ?? $contact?->id,
                'owner_id' => $deal?->owner_id ?? $ownerId,
            ],
            'contact.created' => [
                'id' => $contact?->id ?? 1,
                'org_id' => $orgId,
                'name' => $contact?->name ?? 'Jordan Vance',
                'email' => $contact?->email ?? 'jordan@example.com',
                'lead_status' => $conditions['lead_status'] ?? 'qualified',
                'lead_score' => $contact?->lead_score ?? 65,
                'priority' => $conditions['priority'] ?? 'high',
                'owner_id' => $contact?->owner_id ?? $ownerId,
            ],
            'lead_form.submitted' => [
                'id' => $contact?->id ?? 1,
                'org_id' => $orgId,
                'contact_id' => $contact?->id ?? 1,
                'form_id' => ! empty($conditions['form_id']) ? (int) $conditions['form_id'] : 1,
                'form_name' => 'Enterprise Demo Request',
                'form_slug' => 'enterprise-demo',
                'name' => $contact?->name ?? 'Jordan Vance',
                'title' => 'Enterprise Demo Request: '.($contact?->name ?? 'Jordan Vance'),
                'email' => $contact?->email ?? 'jordan@example.com',
                'lead_status' => $conditions['lead_status'] ?? 'new',
                'lead_score' => $contact?->lead_score ?? 65,
                'owner_id' => $contact?->owner_id ?? $ownerId,
            ],
            'task.completed' => [
                'id' => 1,
                'org_id' => $orgId,
                'title' => 'Sample Onboarding Milestone',
                'status' => 'done',
                'priority' => $conditions['priority'] ?? 'high',
                'assignee_id' => $ownerId,
                'owner_id' => $ownerId,
            ],
            'invoice.paid' => [
                'id' => 1,
                'org_id' => $orgId,
                'number' => 'INV-SAMPLE-001',
                'total' => $sampleValue,
                'value' => $sampleValue,
                'status' => 'paid',
                'contact_id' => $contact?->id,
                'owner_id' => $ownerId,
            ],
            default => [
                'id' => 1,
                'org_id' => $orgId,
                'title' => 'Sample Ticket #1042',
                'priority' => $conditions['priority'] ?? 'urgent',
                'contact_id' => $contact?->id,
                'owner_id' => $ownerId,
            ],
        };
    }
}

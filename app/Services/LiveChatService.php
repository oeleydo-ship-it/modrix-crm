<?php

namespace App\Services;

use App\Events\LiveChatAgentEvent;
use App\Events\LiveChatWidgetEvent;
use App\Models\Activity;
use App\Models\ChatAgentPresence;
use App\Models\ChatAutomation;
use App\Models\ChatBusinessHour;
use App\Models\ChatCannedResponse;
use App\Models\ChatConversation;
use App\Models\ChatConversationAssignment;
use App\Models\ChatConversationEvent;
use App\Models\ChatConversationMessage;
use App\Models\ChatConversationParticipant;
use App\Models\ChatDepartment;
use App\Models\ChatKbArticle;
use App\Models\ChatMessageAttachment;
use App\Models\ChatVisitor;
use App\Models\ChatWebsite;
use App\Models\ChatWidgetSetting;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Deal;
use App\Models\Organization;
use App\Models\Product;
use App\Models\Project;
use App\Models\Task;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

class LiveChatService
{
    public const BLOCKED_EXTENSIONS = [
        'php', 'phtml', 'phar', 'exe', 'bat', 'cmd', 'com', 'msi', 'sh', 'bash',
        'ps1', 'vbs', 'js', 'mjs', 'cjs', 'html', 'htm', 'svg', 'jar', 'py', 'rb', 'pl',
    ];

    public function __construct(
        private readonly NotificationService $notifications,
        private readonly AiService $ai,
    ) {}

    /**
     * Provision default departments, canned responses, automations, and starter website if empty.
     */
    public function ensureWorkspaceDefaults(Organization $org, ?User $actor = null): void
    {
        $hasDept = ChatDepartment::withoutGlobalScopes()->where('org_id', $org->id)->exists();
        if (! $hasDept) {
            $defaultDepts = [
                ['name' => 'General Enquiries', 'slug' => 'general', 'description' => 'General visitor inquiries and routing.', 'is_default' => true],
                ['name' => 'Sales', 'slug' => 'sales', 'description' => 'Pricing, demos, quotes, and new business.', 'is_default' => false],
                ['name' => 'Customer Support', 'slug' => 'support', 'description' => 'Account assistance and customer care.', 'is_default' => false],
                ['name' => 'Technical Support', 'slug' => 'technical', 'description' => 'Product troubleshooting and technical help.', 'is_default' => false],
                ['name' => 'Billing', 'slug' => 'billing', 'description' => 'Invoices, subscriptions, and payments.', 'is_default' => false],
            ];

            $memberIds = $org->users()->pluck('users.id')->all();
            foreach ($defaultDepts as $d) {
                $dept = ChatDepartment::withoutGlobalScopes()->create([
                    'org_id' => $org->id,
                    'name' => $d['name'],
                    'slug' => $d['slug'],
                    'description' => $d['description'],
                    'routing_mode' => 'round_robin',
                    'allow_offline_assignment' => false,
                    'is_default' => $d['is_default'],
                    'is_active' => true,
                ]);

                foreach ($memberIds as $uid) {
                    DB::table('chat_agent_departments')->insertOrIgnore([
                        'org_id' => $org->id,
                        'department_id' => $dept->id,
                        'user_id' => $uid,
                        'role' => 'agent',
                        'created_at' => now(),
                        'updated_at' => now(),
                    ]);
                }
            }
        }

        $hasCanned = ChatCannedResponse::withoutGlobalScopes()->where('org_id', $org->id)->exists();
        if (! $hasCanned) {
            $canned = [
                ['shortcut' => 'greeting', 'title' => 'Greeting', 'category' => 'General', 'body' => 'Hi {{visitor_name}}! Thank you for reaching out to {{company_name}}. How can I help you today?'],
                ['shortcut' => 'hours', 'title' => 'Business Hours', 'category' => 'General', 'body' => 'Our support team is available Monday through Friday, 9:00 AM to 6:00 PM. Feel free to leave your question and email anytime!'],
                ['shortcut' => 'pricing', 'title' => 'Pricing Information', 'category' => 'Sales', 'body' => 'I would be happy to walk you through our plans and pricing! Are you looking for a specific team size or feature set?'],
                ['shortcut' => 'refund', 'title' => 'Refund Policy', 'category' => 'Billing', 'body' => 'Refund requests are reviewed within 2 business days. Could you share your invoice number or account email so I can check this right away?'],
                ['shortcut' => 'support', 'title' => 'Technical Support', 'category' => 'Technical', 'body' => 'Let us get this sorted out for you. Could you share the steps you took or attach a quick screenshot of what you are seeing?'],
                ['shortcut' => 'thanks', 'title' => 'Thank You', 'category' => 'General', 'body' => 'Thank you for chatting with {{company_name}}, {{visitor_name}}! Please let us know if there is anything else we can assist you with.'],
            ];

            foreach ($canned as $item) {
                ChatCannedResponse::withoutGlobalScopes()->create([
                    'org_id' => $org->id,
                    'created_by' => $actor?->id,
                    'shortcut' => $item['shortcut'],
                    'title' => $item['title'],
                    'category' => $item['category'],
                    'body' => $item['body'],
                    'is_shared' => true,
                ]);
            }
        }

        $hasAuto = ChatAutomation::withoutGlobalScopes()->where('org_id', $org->id)->exists();
        if (! $hasAuto) {
            $autos = [
                [
                    'name' => 'Welcome Greeting',
                    'trigger_type' => 'widget_opened',
                    'conditions' => ['first_visit_only' => true],
                    'action_type' => 'send_message',
                    'message_body' => 'Hello! Welcome to our website. How can we help you today?',
                    'cooldown_minutes' => 120,
                    'is_active' => true,
                ],
                [
                    'name' => 'Returning Visitor Greeting',
                    'trigger_type' => 'returning_visitor',
                    'conditions' => ['min_visits' => 2],
                    'action_type' => 'send_message',
                    'message_body' => 'Welcome back! Would you like assistance with anything?',
                    'cooldown_minutes' => 240,
                    'is_active' => true,
                ],
                [
                    'name' => 'Agent Waiting Reassurance',
                    'trigger_type' => 'wait_timeout',
                    'conditions' => ['seconds_threshold' => 60],
                    'action_type' => 'send_message',
                    'message_body' => 'Thank you for contacting us. An available agent will be with you shortly.',
                    'cooldown_minutes' => 60,
                    'is_active' => true,
                ],
            ];

            foreach ($autos as $a) {
                ChatAutomation::withoutGlobalScopes()->create([
                    'org_id' => $org->id,
                    ...$a,
                ]);
            }
        }

        $hasKb = ChatKbArticle::withoutGlobalScopes()->where('org_id', $org->id)->exists();
        if (! $hasKb) {
            ChatKbArticle::withoutGlobalScopes()->create([
                'org_id' => $org->id,
                'created_by' => $actor?->id,
                'title' => 'Getting Started & Support Hours',
                'slug' => 'getting-started-support-hours',
                'category' => 'General',
                'summary' => 'Overview of live support availability, response times, and account assistance.',
                'content' => "Welcome to {$org->name} Live Support.\n\nOur agents respond in real time during business hours. Outside business hours, you can leave a message via the chat widget and our team will follow up by email.",
                'status' => 'published',
                'is_public' => true,
            ]);
        }

        if ($actor) {
            $this->ensureAgentPresence($org->id, $actor->id);
        }
    }

    public function ensureAgentPresence(int $orgId, int $userId): ChatAgentPresence
    {
        return ChatAgentPresence::withoutGlobalScopes()->firstOrCreate(
            ['org_id' => $orgId, 'user_id' => $userId],
            [
                'status' => 'online',
                'max_concurrent_chats' => 5,
                'active_chats_count' => 0,
                'auto_accept' => true,
                'notification_prefs' => [
                    'in_app' => true,
                    'browser' => true,
                    'sound' => true,
                    'email' => false,
                ],
                'last_seen_at' => now(),
            ]
        );
    }

    public function touchAgentHeartbeat(int $orgId, int $userId, ?string $status = null): ChatAgentPresence
    {
        $presence = $this->ensureAgentPresence($orgId, $userId);
        $updates = ['last_seen_at' => now()];
        if ($status !== null && in_array($status, ['online', 'away', 'offline'], true)) {
            $updates['status'] = $status;
        }
        $presence->update($updates);
        $this->recalculateAgentWorkload($orgId, $userId);

        $this->broadcastToAgents($orgId, 'presence.updated', [
            'user_id' => $userId,
            'status' => $presence->status,
            'active_chats_count' => $presence->active_chats_count,
            'last_seen_at' => $presence->last_seen_at?->toIso8601String(),
        ]);

        return $presence;
    }

    public function recalculateAgentWorkload(int $orgId, int $userId): void
    {
        $activeCount = ChatConversation::withoutGlobalScopes()
            ->where('org_id', $orgId)
            ->where('assigned_agent_id', $userId)
            ->whereIn('status', ['new', 'open', 'waiting', 'pending'])
            ->count();

        ChatAgentPresence::withoutGlobalScopes()
            ->where('org_id', $orgId)
            ->where('user_id', $userId)
            ->update(['active_chats_count' => $activeCount]);
    }

    public function createWebsiteWithDefaults(Organization $org, array $data): ChatWebsite
    {
        return DB::transaction(function () use ($org, $data): ChatWebsite {
            $defaultDeptId = $data['default_department_id']
                ?? ChatDepartment::withoutGlobalScopes()
                    ->where('org_id', $org->id)
                    ->where('is_default', true)
                    ->value('id');

            $domain = $this->extractCleanDomain((string) ($data['domain'] ?? $data['url'] ?? ''));

            $website = ChatWebsite::withoutGlobalScopes()->create([
                'org_id' => $org->id,
                'name' => trim((string) $data['name']),
                'url' => trim((string) ($data['url'] ?? "https://{$domain}")),
                'domain' => $domain,
                'allowed_domains' => $this->normalizeAllowedDomains($data['allowed_domains'] ?? [$domain]),
                'description' => $data['description'] ?? null,
                'widget_name' => trim((string) ($data['widget_name'] ?? "{$data['name']} Support")),
                'public_key' => 'wkey_'.Str::random(36),
                'verification_token' => 'modrix-chat-verify='.Str::random(28),
                'is_verified' => (bool) ($data['is_verified'] ?? false),
                'verified_at' => ! empty($data['is_verified']) ? now() : null,
                'installation_status' => 'not_installed',
                'status' => ($data['status'] ?? 'active') === 'disabled' ? 'disabled' : 'active',
                'default_department_id' => $defaultDeptId,
                'assigned_team' => $data['assigned_team'] ?? null,
                'default_language' => $data['default_language'] ?? 'en',
                'timezone' => $data['timezone'] ?? ($org->resolvedSettings()['timezone'] ?? 'UTC'),
                'welcome_message' => $data['welcome_message'] ?? 'Hello! Welcome to our website. How can we help you today?',
                'offline_message' => $data['offline_message'] ?? 'Our team is currently offline. Leave us a message and we will get back to you.',
                'routing_mode' => $data['routing_mode'] ?? 'round_robin',
                'allow_offline_assignment' => (bool) ($data['allow_offline_assignment'] ?? false),
                'ai_enabled' => (bool) ($data['ai_enabled'] ?? false),
                'ai_bot_name' => $data['ai_bot_name'] ?? 'Modrix AI Assistant',
                'ai_system_prompt' => $data['ai_system_prompt'] ?? null,
                'ai_handover_keywords' => $data['ai_handover_keywords'] ?? ['human', 'agent', 'person', 'representative', 'manager', 'complaint'],
                'csat_enabled' => (bool) ($data['csat_enabled'] ?? true),
                'require_consent' => (bool) ($data['require_consent'] ?? false),
                'consent_text' => $data['consent_text'] ?? 'By chatting with us, you agree to our privacy policy.',
                'track_ip' => (bool) ($data['track_ip'] ?? true),
                'track_page_views' => (bool) ($data['track_page_views'] ?? true),
                'retention_days' => (int) ($data['retention_days'] ?? 365),
            ]);

            ChatWidgetSetting::withoutGlobalScopes()->create([
                'org_id' => $org->id,
                'website_id' => $website->id,
                'primary_color' => $data['primary_color'] ?? '#008060',
                'secondary_color' => $data['secondary_color'] ?? '#0F172A',
                'launcher_icon' => $data['launcher_icon'] ?? 'chat',
                'logo_url' => $org->resolvedLogoUrl(),
                'widget_title' => $website->widget_name ?: $website->name,
                'welcome_message' => $website->welcome_message ?: 'Hello! Welcome to our website. How can we help you today?',
                'offline_greeting' => $website->offline_message ?: 'Our team is currently offline. Leave us a message and we will get back to you.',
                'prechat_fields' => ChatWidgetSetting::defaultPrechatFields(),
                'allowed_file_types' => ChatWidgetSetting::defaultAllowedFileTypes(),
            ]);

            ChatBusinessHour::withoutGlobalScopes()->create([
                'org_id' => $org->id,
                'website_id' => $website->id,
                'timezone' => $website->timezone,
                'is_enabled' => false,
                'schedule' => ChatBusinessHour::defaultSchedule(),
                'holidays' => [],
                'special_hours' => [],
            ]);

            return $website->load(['widgetSettings', 'businessHours', 'defaultDepartment']);
        });
    }

    public function extractCleanDomain(string $raw): string
    {
        $trimmed = strtolower(trim($raw));
        if ($trimmed === '') {
            return 'localhost';
        }
        if (str_contains($trimmed, '://')) {
            $host = parse_url($trimmed, PHP_URL_HOST);
            if (is_string($host) && $host !== '') {
                return preg_replace('/^www\./', '', $host) ?: $host;
            }
        }
        $host = explode('/', $trimmed)[0];
        $host = preg_replace('/:\d+$/', '', $host) ?? $host;

        return preg_replace('/^www\./', '', $host) ?: 'localhost';
    }

    /**
     * @param  mixed  $domains
     * @return list<string>
     */
    public function normalizeAllowedDomains(mixed $domains): array
    {
        if (is_string($domains)) {
            $domains = preg_split('/[\r\n,]+/', $domains) ?: [];
        }
        if (! is_array($domains)) {
            return [];
        }

        return array_values(array_unique(array_filter(array_map(
            fn ($d) => $this->extractCleanDomain((string) $d),
            $domains
        ))));
    }

    /**
     * Determine whether support is currently online for a website/department.
     */
    public function isSupportOnline(ChatWebsite $website, ?int $departmentId = null): bool
    {
        // Check department business hours if enabled, otherwise website business hours
        if ($departmentId) {
            $deptHours = ChatBusinessHour::withoutGlobalScopes()
                ->where('org_id', $website->org_id)
                ->where('department_id', $departmentId)
                ->first();
            if ($deptHours && $deptHours->is_enabled && ! $deptHours->isCurrentlyOpen()) {
                return false;
            }
        }

        $siteHours = ChatBusinessHour::withoutGlobalScopes()
            ->where('org_id', $website->org_id)
            ->where('website_id', $website->id)
            ->whereNull('department_id')
            ->first();

        if ($siteHours && $siteHours->is_enabled && ! $siteHours->isCurrentlyOpen()) {
            return false;
        }

        if ($website->ai_enabled) {
            return true;
        }

        $onlineAgentExists = ChatAgentPresence::withoutGlobalScopes()
            ->where('org_id', $website->org_id)
            ->where('status', 'online')
            ->where(function ($q) {
                $q->whereNull('last_seen_at')
                    ->orWhere('last_seen_at', '>=', now()->subMinutes(15));
            })
            ->exists();

        return $onlineAgentExists;
    }

    public function nextConversationNumber(int $orgId): string
    {
        $maxId = (int) ChatConversation::withoutGlobalScopes()
            ->withTrashed()
            ->where('org_id', $orgId)
            ->count();

        return 'LC-'.str_pad((string) ($maxId + 1), 4, '0', STR_PAD_LEFT);
    }

    /**
     * Automatically route & assign a conversation based on website/department rules.
     */
    public function autoAssignConversation(ChatConversation $conversation): ?User
    {
        $website = $conversation->website ?? ChatWebsite::withoutGlobalScopes()->find($conversation->website_id);
        if (! $website) {
            return null;
        }

        $dept = $conversation->department_id
            ? ChatDepartment::withoutGlobalScopes()->find($conversation->department_id)
            : ($website->default_department_id ? ChatDepartment::withoutGlobalScopes()->find($website->default_department_id) : null);

        if ($dept && ! $conversation->department_id) {
            $conversation->update(['department_id' => $dept->id]);
        }

        if ($website->routing_mode === 'manual') {
            return null;
        }

        $routingMode = $dept?->routing_mode ?: ($website->routing_mode ?: 'round_robin');
        if ($routingMode === 'manual') {
            return null;
        }

        $allowOffline = (bool) ($dept?->allow_offline_assignment || $website->allow_offline_assignment);

        $candidateUserIds = null;
        if ($dept) {
            $deptAgentIds = DB::table('chat_agent_departments')
                ->where('department_id', $dept->id)
                ->pluck('user_id')
                ->all();
            if (! empty($deptAgentIds)) {
                $candidateUserIds = $deptAgentIds;
            }
        }

        $presenceQuery = ChatAgentPresence::withoutGlobalScopes()
            ->where('org_id', $conversation->org_id)
            ->where('auto_accept', true)
            ->whereColumn('active_chats_count', '<', 'max_concurrent_chats');

        if ($candidateUserIds !== null) {
            $presenceQuery->whereIn('user_id', $candidateUserIds);
        }

        if (! $allowOffline) {
            $presenceQuery->where('status', 'online')
                ->where(function ($q) {
                    $q->whereNull('last_seen_at')
                        ->orWhere('last_seen_at', '>=', now()->subMinutes(15));
                });
        }

        if ($routingMode === 'least_busy') {
            $presenceQuery->orderBy('active_chats_count')->orderBy('last_assigned_at');
        } else {
            // round_robin / availability
            $presenceQuery->orderByRaw('CASE WHEN last_assigned_at IS NULL THEN 0 ELSE 1 END')
                ->orderBy('last_assigned_at');
        }

        $chosenPresence = $presenceQuery->first();
        if (! $chosenPresence) {
            return null;
        }

        $agent = User::find($chosenPresence->user_id);
        if (! $agent) {
            return null;
        }

        $this->assignConversation(
            $conversation,
            $agent->id,
            null,
            $routingMode === 'least_busy' ? 'auto_workload' : 'auto_round_robin',
            'Automatically routed to available agent'
        );

        $chosenPresence->update(['last_assigned_at' => now()]);

        return $agent;
    }

    public function assignConversation(
        ChatConversation $conversation,
        ?int $toAgentId,
        ?int $actorUserId = null,
        string $assignmentType = 'manual',
        ?string $note = null,
        ?int $toDepartmentId = null
    ): ChatConversation {
        $prevAgentId = $conversation->assigned_agent_id;
        $prevDeptId = $conversation->department_id;
        $nextDeptId = $toDepartmentId ?? $prevDeptId;

        $nextStatus = $conversation->status;
        if ($toAgentId && in_array($nextStatus, ['new', 'waiting'], true)) {
            $nextStatus = 'open';
        } elseif (! $toAgentId && $nextStatus === 'open') {
            $nextStatus = 'waiting';
        }

        $conversation->update([
            'assigned_agent_id' => $toAgentId,
            'department_id' => $nextDeptId,
            'status' => $nextStatus,
        ]);

        ChatConversationAssignment::withoutGlobalScopes()->create([
            'org_id' => $conversation->org_id,
            'conversation_id' => $conversation->id,
            'from_agent_id' => $prevAgentId,
            'to_agent_id' => $toAgentId,
            'from_department_id' => $prevDeptId,
            'to_department_id' => $nextDeptId,
            'assigned_by_user_id' => $actorUserId,
            'assignment_type' => $toAgentId ? $assignmentType : 'unassigned',
            'note' => $note,
        ]);

        if ($toAgentId) {
            ChatConversationParticipant::withoutGlobalScopes()->updateOrCreate(
                ['conversation_id' => $conversation->id, 'user_id' => $toAgentId],
                ['org_id' => $conversation->org_id, 'role' => 'assignee', 'joined_at' => now()]
            );
        }

        $agentName = $toAgentId ? (User::find($toAgentId)?->name ?? 'Agent') : 'Unassigned';
        $desc = $toAgentId
            ? "Assigned to {$agentName}"
            : 'Marked as unassigned';

        $this->recordEvent($conversation, $actorUserId ? 'agent' : 'system', $actorUserId, 'assigned', $desc, [
            'from_agent_id' => $prevAgentId,
            'to_agent_id' => $toAgentId,
            'assignment_type' => $assignmentType,
        ]);

        if ($prevAgentId) {
            $this->recalculateAgentWorkload($conversation->org_id, $prevAgentId);
        }
        if ($toAgentId) {
            $this->recalculateAgentWorkload($conversation->org_id, $toAgentId);
            if ($toAgentId !== $actorUserId) {
                $this->notifications->notify(
                    $toAgentId,
                    'livechat.assigned',
                    "Live Chat {$conversation->conversation_number} assigned to you",
                    $conversation->last_message_preview ?: 'Open Live Chat to respond.',
                    "/livechat?conversation={$conversation->id}",
                    $conversation->org_id
                );
            }
        }

        $fresh = $conversation->fresh(['visitor', 'assignedAgent', 'department', 'website']);
        $this->broadcastToAgents($conversation->org_id, 'conversation.updated', [
            'conversation' => $this->serializeConversationSummary($fresh),
        ]);
        if ($fresh->visitor) {
            $this->broadcastToVisitor($fresh->visitor->visitor_token, 'conversation.updated', [
                'conversation_id' => $fresh->id,
                'status' => $fresh->status,
                'assigned_agent' => $fresh->assignedAgent ? [
                    'id' => $fresh->assignedAgent->id,
                    'name' => $fresh->assignedAgent->name,
                ] : null,
            ]);
        }

        return $fresh;
    }

    /**
     * Take over a conversation from the AI Assistant and/or another Live Agent, assigning it to $actor.
     */
    public function takeOverConversation(
        ChatConversation $conversation,
        User $actor,
        ?string $note = null
    ): ChatConversation {
        $wasAiActive = (bool) $conversation->ai_active;
        $prevAgentId = $conversation->assigned_agent_id ? (int) $conversation->assigned_agent_id : null;
        $prevAgent = ($prevAgentId && $prevAgentId !== (int) $actor->id)
            ? User::find($prevAgentId)
            : null;

        $summary = $conversation->ai_summary;
        if ($wasAiActive && empty($summary)) {
            $summary = $this->summarizeConversation($conversation);
        }

        $nextStatus = in_array($conversation->status, ['new', 'waiting', 'snoozed'], true)
            ? 'open'
            : $conversation->status;

        $conversation->update([
            'assigned_agent_id' => $actor->id,
            'ai_active' => false,
            'ai_handover_requested' => false,
            'ai_summary' => $summary,
            'status' => $nextStatus,
            'snoozed_until' => $nextStatus === 'snoozed' ? $conversation->snoozed_until : null,
        ]);

        $assignmentType = $wasAiActive && ! $prevAgent
            ? 'takeover_ai'
            : ($prevAgent ? 'takeover_agent' : 'manual');

        ChatConversationAssignment::withoutGlobalScopes()->create([
            'org_id' => $conversation->org_id,
            'conversation_id' => $conversation->id,
            'from_agent_id' => $prevAgentId,
            'to_agent_id' => $actor->id,
            'from_department_id' => $conversation->department_id,
            'to_department_id' => $conversation->department_id,
            'assigned_by_user_id' => $actor->id,
            'assignment_type' => $assignmentType,
            'note' => $note ?: ($wasAiActive ? 'Took over from AI Assistant' : 'Took over conversation'),
        ]);

        ChatConversationParticipant::withoutGlobalScopes()->updateOrCreate(
            ['conversation_id' => $conversation->id, 'user_id' => $actor->id],
            ['org_id' => $conversation->org_id, 'role' => 'assignee', 'joined_at' => now()]
        );

        if ($wasAiActive && $prevAgent) {
            $systemBody = "{$actor->name} took over the conversation from AI Assistant & {$prevAgent->name}.";
        } elseif ($wasAiActive) {
            $systemBody = "{$actor->name} took over the conversation from AI Assistant.";
        } elseif ($prevAgent) {
            $systemBody = "{$actor->name} took over the conversation from {$prevAgent->name}.";
        } else {
            $systemBody = "{$actor->name} assigned the conversation to themselves.";
        }

        $this->recordEvent($conversation, 'agent', $actor->id, 'takeover', $systemBody, [
            'from_agent_id' => $prevAgentId,
            'to_agent_id' => $actor->id,
            'was_ai_active' => $wasAiActive,
        ]);

        $sysMsg = ChatConversationMessage::withoutGlobalScopes()->create([
            'org_id' => $conversation->org_id,
            'conversation_id' => $conversation->id,
            'sender_type' => 'system',
            'sender_user_id' => $actor->id,
            'body' => $systemBody,
            'is_internal_note' => false,
            'delivery_status' => 'sent',
            'metadata' => [
                'takeover' => true,
                'was_ai_active' => $wasAiActive,
                'from_agent_id' => $prevAgentId,
            ],
        ]);

        if ($prevAgentId && $prevAgentId !== (int) $actor->id) {
            $this->recalculateAgentWorkload($conversation->org_id, $prevAgentId);
            $this->notifications->notify(
                $prevAgentId,
                'livechat.takeover',
                "Live Chat {$conversation->conversation_number} taken over by {$actor->name}",
                $conversation->last_message_preview ?: 'Another agent took over this conversation.',
                "/livechat/conversations?conversation={$conversation->id}",
                $conversation->org_id
            );
        }

        $this->recalculateAgentWorkload($conversation->org_id, $actor->id);

        $fresh = $conversation->fresh(['visitor', 'assignedAgent', 'department', 'website']);
        $serializedSys = $this->serializeMessage($sysMsg);
        $serializedConv = $this->serializeConversationSummary($fresh);

        $this->broadcastToAgents($conversation->org_id, 'message.created', [
            'conversation_id' => $fresh->id,
            'message' => $serializedSys,
            'conversation' => $serializedConv,
        ]);

        if ($fresh->visitor) {
            $this->broadcastToVisitor($fresh->visitor->visitor_token, 'conversation.updated', [
                'conversation_id' => $fresh->id,
                'status' => $fresh->status,
                'ai_active' => false,
                'assigned_agent' => [
                    'id' => $actor->id,
                    'name' => $actor->name,
                ],
            ]);
        }

        return $fresh;
    }

    public function recordEvent(
        ChatConversation $conversation,
        string $actorType,
        ?int $actorUserId,
        string $eventType,
        string $description,
        array $meta = []
    ): ChatConversationEvent {
        return ChatConversationEvent::withoutGlobalScopes()->create([
            'org_id' => $conversation->org_id,
            'conversation_id' => $conversation->id,
            'actor_type' => $actorType,
            'actor_user_id' => $actorUserId,
            'event_type' => $eventType,
            'description' => $description,
            'meta' => $meta,
        ]);
    }

    /**
     * Validate and store attachments for visitor or agent messages.
     *
     * @param  array<int, UploadedFile>  $files
     * @return list<ChatMessageAttachment>
     */
    public function storeAttachments(
        ChatConversation $conversation,
        ChatConversationMessage $message,
        array $files,
        string $uploadedByType,
        ?ChatWidgetSetting $settings = null
    ): array {
        if (empty($files)) {
            return [];
        }

        $allowedExts = array_map(
            'strtolower',
            $settings?->allowed_file_types ?: ChatWidgetSetting::defaultAllowedFileTypes()
        );
        $maxSizeKb = $settings?->max_file_size_kb ?: 5120;
        $stored = [];

        foreach ($files as $file) {
            if (! $file instanceof UploadedFile || ! $file->isValid()) {
                continue;
            }

            $ext = strtolower($file->getClientOriginalExtension() ?: $file->extension() ?: '');
            if ($ext === '' || in_array($ext, self::BLOCKED_EXTENSIONS, true) || ! in_array($ext, $allowedExts, true)) {
                throw ValidationException::withMessages([
                    'attachments' => "File type .{$ext} is not allowed.",
                ]);
            }

            $sizeBytes = (int) $file->getSize();
            if ($sizeBytes > ($maxSizeKb * 1024)) {
                throw ValidationException::withMessages([
                    'attachments' => "Attachment exceeds maximum size of {$maxSizeKb} KB.",
                ]);
            }

            $safeOriginal = preg_replace('/[^A-Za-z0-9._-]/', '_', $file->getClientOriginalName()) ?: "file.{$ext}";
            $path = $file->storeAs(
                "livechat/{$conversation->org_id}/{$conversation->id}",
                Str::random(10).'_'.$safeOriginal,
                'public'
            );

            $mime = (string) ($file->getMimeType() ?: 'application/octet-stream');
            $isImage = in_array($ext, ['jpg', 'jpeg', 'png', 'webp', 'gif'], true) || str_starts_with($mime, 'image/');

            $stored[] = ChatMessageAttachment::withoutGlobalScopes()->create([
                'org_id' => $conversation->org_id,
                'conversation_id' => $conversation->id,
                'message_id' => $message->id,
                'file_name' => $file->getClientOriginalName(),
                'file_path' => $path,
                'disk' => 'public',
                'mime_type' => $mime,
                'extension' => $ext,
                'size_bytes' => $sizeBytes,
                'is_image' => $isImage,
                'uploaded_by_type' => $uploadedByType,
            ]);
        }

        return $stored;
    }

    /**
     * Handle AI assistant reply & human handover triggers when AI is active on the conversation.
     */
    public function handleAiAssistantTurn(ChatConversation $conversation, string $visitorMessage): ?ChatConversationMessage
    {
        if (! $conversation->ai_active || $conversation->ai_handover_requested) {
            return null;
        }

        $website = $conversation->website ?? ChatWebsite::withoutGlobalScopes()->find($conversation->website_id);
        $org = Organization::find($conversation->org_id);
        if (! $website || ! $org || ! $website->ai_enabled) {
            return null;
        }

        $lower = mb_strtolower($visitorMessage);
        $keywords = $website->ai_handover_keywords ?: ['human', 'agent', 'person', 'representative', 'manager', 'complaint', 'escalate'];
        foreach ($keywords as $kw) {
            $kwClean = trim(mb_strtolower((string) $kw));
            if ($kwClean !== '' && str_contains($lower, $kwClean)) {
                return $this->triggerHumanHandover($conversation, "Visitor requested human assistance (keyword: \"{$kwClean}\").");
            }
        }

        // Gather relevance-ranked KB articles (manual + scanned website pages) & Products for context
        $kbSnippets = $this->retrieveRelevantKbSnippets($org->id, $website->id, $visitorMessage, 8);

        $productSnippets = Product::withoutGlobalScopes()
            ->where('org_id', $org->id)
            ->limit(8)
            ->get(['name', 'price', 'currency', 'description'])
            ->map(fn ($p) => "- {$p->name} ({$p->currency} {$p->price}): ".Str::limit((string) $p->description, 140))
            ->implode("\n");

        $history = ChatConversationMessage::withoutGlobalScopes()
            ->where('conversation_id', $conversation->id)
            ->where('is_internal_note', false)
            ->latest('id')
            ->limit(8)
            ->get()
            ->reverse()
            ->map(fn ($m) => strtoupper($m->sender_type).': '.$m->body)
            ->implode("\n");

        $botName = $website->ai_bot_name ?: 'Modrix AI Assistant';
        $customInstructions = trim((string) ($website->ai_system_prompt ?? ''));

        $systemPrompt = <<<PROMPT
You are {$botName}, an AI support assistant for {$org->name} ({$website->name}).
CRITICAL RULES:
1. NEVER pretend to be a human agent. Always be transparent that you are an AI assistant if asked.
2. Answer concisely, helpfully, and accurately using ONLY the Knowledge Base & Product Catalog below.
3. If the visitor has a complaint, complex account issue, or you cannot confidently answer from the context, start your response with "[HANDOVER]" followed by a brief polite note that you are transferring them to a human specialist.
{$customInstructions}

KNOWLEDGE BASE:
{$kbSnippets}

PRODUCTS & SERVICES:
{$productSnippets}
PROMPT;

        $res = $this->ai->promptForWorkspace(
            $org,
            $systemPrompt,
            "Recent conversation:\n{$history}\n\nVisitor message: {$visitorMessage}\n\nProvide your helpful response:"
        );

        if (! $res['ok'] || empty($res['content'])) {
            return $this->triggerHumanHandover($conversation, 'AI provider unavailable; escalated to human support.');
        }

        $replyText = trim((string) $res['content']);
        if (str_starts_with($replyText, '[HANDOVER]')) {
            $cleanNote = trim(substr($replyText, strlen('[HANDOVER]')));

            return $this->triggerHumanHandover(
                $conversation,
                'AI assistant escalated inquiry to a human specialist.',
                $cleanNote !== '' ? $cleanNote : null
            );
        }

        $botMsg = ChatConversationMessage::withoutGlobalScopes()->create([
            'org_id' => $conversation->org_id,
            'conversation_id' => $conversation->id,
            'sender_type' => 'bot',
            'body' => $replyText,
            'is_internal_note' => false,
            'delivery_status' => 'sent',
            'metadata' => [
                'bot_name' => $botName,
                'provider' => $res['provider'],
                'model' => $res['model'],
            ],
        ]);

        $conversation->update([
            'last_message_at' => now(),
            'last_message_preview' => Str::limit($replyText, 180),
            'unread_for_visitor' => $conversation->unread_for_visitor + 1,
            'first_response_at' => $conversation->first_response_at ?? now(),
            'first_response_seconds' => $conversation->first_response_seconds
                ?? ($conversation->first_message_at ? max(1, (int) $conversation->first_message_at->diffInSeconds(now())) : 1),
        ]);

        $serialized = $this->serializeMessage($botMsg);
        $this->broadcastToAgents($conversation->org_id, 'message.created', [
            'conversation_id' => $conversation->id,
            'message' => $serialized,
        ]);
        if ($conversation->visitor) {
            $this->broadcastToVisitor($conversation->visitor->visitor_token, 'message.created', [
                'conversation_id' => $conversation->id,
                'message' => $serialized,
            ]);
        }

        return $botMsg;
    }

    /**
     * Retrieve and rank published Knowledge Base articles (manual + scanned website pages) relevant to a query.
     */
    public function retrieveRelevantKbSnippets(
        int $orgId,
        ?int $websiteId,
        string $visitorQuery,
        int $limit = 8
    ): string {
        $candidates = ChatKbArticle::withoutGlobalScopes()
            ->where('org_id', $orgId)
            ->where('status', 'published')
            ->where(function ($q) use ($websiteId) {
                if ($websiteId) {
                    $q->whereNull('website_id')->orWhere('website_id', $websiteId);
                }
            })
            ->limit(80)
            ->get(['id', 'title', 'category', 'summary', 'content', 'source_url', 'website_id']);

        if ($candidates->isEmpty()) {
            return 'No knowledge base articles available.';
        }

        $stopWords = [
            'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'what', 'when', 'where',
            'which', 'your', 'about', 'can', 'you', 'how', 'are', 'our', 'will', 'would', 'could',
            'please', 'help', 'need', 'want', 'tell', 'know', 'does', 'is', 'in', 'on', 'to', 'of',
        ];

        $tokens = array_values(array_unique(array_filter(
            preg_split('/[^a-z0-9]+/i', mb_strtolower($visitorQuery)) ?: [],
            static fn (string $t): bool => strlen($t) >= 3 && ! in_array($t, $stopWords, true)
        )));

        $scored = $candidates->map(function (ChatKbArticle $art) use ($tokens, $websiteId): array {
            $score = ($websiteId && $art->website_id === $websiteId) ? 2 : 0;
            if ($tokens !== []) {
                $titleLow = mb_strtolower($art->title.' '.$art->category);
                $summaryLow = mb_strtolower((string) $art->summary);
                $contentLow = mb_strtolower(Str::limit($art->content, 4000, ''));
                foreach ($tokens as $tk) {
                    if (str_contains($titleLow, $tk)) {
                        $score += 8;
                    }
                    if ($summaryLow !== '' && str_contains($summaryLow, $tk)) {
                        $score += 4;
                    }
                    if (str_contains($contentLow, $tk)) {
                        $score += 2;
                    }
                }
            }

            return ['article' => $art, 'score' => $score];
        })->sortByDesc('score')->take($limit);

        return $scored->map(function (array $row): string {
            /** @var ChatKbArticle $a */
            $a = $row['article'];
            $src = $a->source_url ? " (URL: {$a->source_url})" : '';
            $excerpt = Str::limit(preg_replace('/\s+/', ' ', $a->content) ?? $a->content, 480);

            return "- [{$a->category}] {$a->title}{$src}: {$excerpt}";
        })->implode("\n");
    }

    public function triggerHumanHandover(
        ChatConversation $conversation,
        string $reason,
        ?string $customHandoverMessage = null
    ): ChatConversationMessage {
        $summary = $this->summarizeConversation($conversation);

        $conversation->update([
            'ai_active' => false,
            'ai_handover_requested' => true,
            'ai_summary' => $summary,
            'status' => $conversation->assigned_agent_id ? 'open' : 'waiting',
        ]);

        $this->recordEvent($conversation, 'ai', null, 'ai_handover', $reason, [
            'summary' => $summary,
        ]);

        $handoverBody = $customHandoverMessage
            ?: 'I am connecting you with a human support specialist now. A team member will be with you shortly.';

        $msg = ChatConversationMessage::withoutGlobalScopes()->create([
            'org_id' => $conversation->org_id,
            'conversation_id' => $conversation->id,
            'sender_type' => 'bot',
            'body' => $handoverBody,
            'is_internal_note' => false,
            'delivery_status' => 'sent',
            'metadata' => ['handover' => true],
        ]);

        $conversation->update([
            'last_message_at' => now(),
            'last_message_preview' => Str::limit($handoverBody, 180),
            'unread_for_agents' => $conversation->unread_for_agents + 1,
        ]);

        if (! $conversation->assigned_agent_id) {
            $this->autoAssignConversation($conversation);
        }

        // Notify online agents if still unassigned
        $conversation->refresh();
        if (! $conversation->assigned_agent_id) {
            $orgUsers = Organization::find($conversation->org_id)?->users()->pluck('users.id')->all() ?? [];
            foreach ($orgUsers as $uid) {
                $this->notifications->notify(
                    (int) $uid,
                    'livechat.handover',
                    "AI Handover Requested ({$conversation->conversation_number})",
                    $reason,
                    "/livechat?conversation={$conversation->id}",
                    $conversation->org_id
                );
            }
        }

        $serialized = $this->serializeMessage($msg);
        $this->broadcastToAgents($conversation->org_id, 'message.created', [
            'conversation_id' => $conversation->id,
            'message' => $serialized,
            'conversation' => $this->serializeConversationSummary($conversation->fresh(['visitor', 'assignedAgent', 'department', 'website'])),
        ]);
        if ($conversation->visitor) {
            $this->broadcastToVisitor($conversation->visitor->visitor_token, 'message.created', [
                'conversation_id' => $conversation->id,
                'message' => $serialized,
            ]);
        }

        return $msg;
    }

    public function summarizeConversation(ChatConversation $conversation): string
    {
        $messages = ChatConversationMessage::withoutGlobalScopes()
            ->where('conversation_id', $conversation->id)
            ->where('is_internal_note', false)
            ->orderBy('id')
            ->limit(25)
            ->get();

        if ($messages->isEmpty()) {
            return 'No messages exchanged yet.';
        }

        $transcript = $messages
            ->map(fn ($m) => strtoupper($m->sender_type).': '.$m->body)
            ->implode("\n");

        $org = Organization::find($conversation->org_id);
        if ($org) {
            $res = $this->ai->promptForWorkspace(
                $org,
                'Summarize this customer live chat conversation in 2-3 concise bullet points covering visitor intent, key details, and next steps.',
                $transcript
            );
            if ($res['ok'] && ! empty($res['content'])) {
                return trim((string) $res['content']);
            }
        }

        $firstVisitor = $messages->firstWhere('sender_type', 'visitor');
        $count = $messages->count();

        return "Conversation ({$count} messages). Initial inquiry: ".Str::limit((string) ($firstVisitor?->body ?? 'Support request'), 180);
    }

    /**
     * Convert or link a visitor to a CRM Contact or Lead without creating duplicates.
     */
    public function convertVisitorToCrm(
        ChatVisitor $visitor,
        ?ChatConversation $conversation,
        bool $asLead,
        array $input,
        ?int $actorUserId = null
    ): Contact {
        return DB::transaction(function () use ($visitor, $conversation, $asLead, $input, $actorUserId): Contact {
            $orgId = $visitor->org_id;
            $email = strtolower(trim((string) ($input['email'] ?? $visitor->email ?? '')));
            $name = trim((string) ($input['name'] ?? $visitor->name ?? '')) ?: $visitor->displayName();
            $phone = trim((string) ($input['phone'] ?? $visitor->phone ?? '')) ?: null;
            $companyName = trim((string) ($input['company_name'] ?? $visitor->company_name ?? '')) ?: null;

            $existing = null;
            if ($visitor->contact_id) {
                $existing = Contact::withoutGlobalScopes()->where('org_id', $orgId)->find($visitor->contact_id);
            }
            if (! $existing && $email !== '') {
                $existing = Contact::withoutGlobalScopes()
                    ->where('org_id', $orgId)
                    ->whereRaw('LOWER(email) = ?', [$email])
                    ->first();
            }

            $companyId = $input['company_id'] ?? $visitor->company_id;
            if (! $companyId && $companyName) {
                $matchedCompany = Company::withoutGlobalScopes()
                    ->where('org_id', $orgId)
                    ->whereRaw('LOWER(name) = ?', [strtolower($companyName)])
                    ->first();
                $companyId = $matchedCompany?->id;
            }

            $websiteName = $visitor->website?->name ?? 'Website Live Chat';

            if ($existing) {
                $existing->update([
                    'name' => $existing->name ?: $name,
                    'phone' => $existing->phone ?: $phone,
                    'company_id' => $existing->company_id ?: $companyId,
                    'company_name' => $existing->company_name ?: $companyName,
                    'last_contacted_at' => now(),
                ]);
                $contact = $existing;
            } else {
                $contact = Contact::withoutGlobalScopes()->create([
                    'org_id' => $orgId,
                    'is_lead' => $asLead,
                    'company_id' => $companyId,
                    'company_name' => $companyName,
                    'owner_id' => $input['owner_id'] ?? $conversation?->assigned_agent_id ?? $actorUserId,
                    'name' => $name,
                    'email' => $email !== '' ? $email : null,
                    'phone' => $phone,
                    'lead_status' => $asLead ? 'new' : 'customer',
                    'source' => "Live Chat ({$websiteName})",
                    'notes' => $input['notes'] ?? ($conversation?->ai_summary ?: null),
                    'last_contacted_at' => now(),
                ]);
            }

            $visitor->update([
                'name' => $name,
                'email' => $email !== '' ? $email : $visitor->email,
                'phone' => $phone ?: $visitor->phone,
                'company_name' => $companyName ?: $visitor->company_name,
                'contact_id' => $contact->id,
                'company_id' => $contact->company_id,
            ]);

            ChatConversation::withoutGlobalScopes()
                ->where('org_id', $orgId)
                ->where('visitor_id', $visitor->id)
                ->update([
                    'contact_id' => $contact->id,
                    'company_id' => $contact->company_id,
                ]);

            if ($conversation) {
                $this->recordEvent(
                    $conversation,
                    'agent',
                    $actorUserId,
                    $asLead ? 'lead_converted' : 'contact_linked',
                    ($asLead ? 'Converted visitor to Lead: ' : 'Linked visitor to Contact: ').$contact->name,
                    ['contact_id' => $contact->id]
                );

                Activity::withoutGlobalScopes()->create([
                    'org_id' => $orgId,
                    'actor_id' => $actorUserId,
                    'contact_id' => $contact->id,
                    'type' => 'note',
                    'subject' => "Live Chat Conversation {$conversation->conversation_number}",
                    'body' => $conversation->ai_summary ?: ($conversation->last_message_preview ?: 'Live chat conversation linked from website widget.'),
                ]);
            }

            return $contact;
        });
    }

    public function createFollowupTask(
        ChatConversation $conversation,
        array $data,
        int $actorUserId
    ): Task {
        $orgId = $conversation->org_id;
        $projectId = $data['project_id'] ?? null;

        if (! $projectId) {
            $supportProject = Project::withoutGlobalScopes()
                ->where('org_id', $orgId)
                ->where('name', 'Live Chat & Customer Support')
                ->first();

            if (! $supportProject) {
                $supportProject = Project::withoutGlobalScopes()->create([
                    'org_id' => $orgId,
                    'owner_id' => $actorUserId,
                    'company_id' => $conversation->company_id,
                    'name' => 'Live Chat & Customer Support',
                    'description' => 'Follow-up tasks created from Live Chat visitor conversations.',
                    'status' => 'active',
                ]);
            }
            $projectId = $supportProject->id;
        }

        $task = Task::withoutGlobalScopes()->create([
            'org_id' => $orgId,
            'project_id' => $projectId,
            'assignee_id' => $data['assignee_id'] ?? $conversation->assigned_agent_id ?? $actorUserId,
            'title' => trim((string) $data['title']),
            'description' => $data['description'] ?? "Follow-up from Live Chat {$conversation->conversation_number}",
            'status' => 'todo',
            'priority' => $data['priority'] ?? 'medium',
            'due_date' => $data['due_date'] ?? now()->addDay()->toDateString(),
        ]);

        $this->recordEvent($conversation, 'agent', $actorUserId, 'task_created', "Created follow-up task: {$task->title}", [
            'task_id' => $task->id,
        ]);

        return $task;
    }

    /**
     * Expand canned response variables like {{visitor_name}}, {{agent_name}}, {{company_name}}, {{website_name}}.
     */
    public function interpolateVariables(string $template, ?ChatConversation $conversation, ?User $agent = null): string
    {
        $orgName = $conversation?->organization?->name ?? 'Our Team';
        $visitorName = $conversation?->visitor?->name ?: 'there';
        $websiteName = $conversation?->website?->name ?: $orgName;
        $agentName = $agent?->name ?: ($conversation?->assignedAgent?->name ?: 'Support');

        return strtr($template, [
            '{{visitor_name}}' => $visitorName,
            '{{agent_name}}' => $agentName,
            '{{company_name}}' => $orgName,
            '{{website_name}}' => $websiteName,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    public function serializeConversationSummary(ChatConversation $c): array
    {
        $visitor = $c->visitor;
        $waitingSeconds = (! $c->first_response_at && $c->first_message_at && in_array($c->status, ['new', 'waiting', 'open'], true))
            ? max(0, (int) $c->first_message_at->diffInSeconds(now()))
            : 0;

        return [
            'id' => $c->id,
            'conversation_number' => $c->conversation_number,
            'website_id' => $c->website_id,
            'website_name' => $c->website?->name,
            'website_domain' => $c->website?->domain,
            'visitor_id' => $c->visitor_id,
            'visitor_name' => $visitor?->displayName() ?? 'Visitor',
            'visitor_email' => $visitor?->email,
            'visitor_online' => (bool) ($visitor?->is_online && $visitor?->last_seen_at && $visitor->last_seen_at->gte(now()->subMinutes(3))),
            'contact_id' => $c->contact_id,
            'company_id' => $c->company_id,
            'deal_id' => $c->deal_id,
            'department_id' => $c->department_id,
            'department_name' => $c->department?->name,
            'assigned_agent_id' => $c->assigned_agent_id,
            'assigned_agent' => $c->assignedAgent ? [
                'id' => $c->assignedAgent->id,
                'name' => $c->assignedAgent->name,
                'avatar_color' => $c->assignedAgent->avatar_color ?? '#008060',
            ] : null,
            'status' => $c->status,
            'priority' => $c->priority,
            'channel_source' => $c->channel_source,
            'ai_active' => (bool) $c->ai_active,
            'ai_handover_requested' => (bool) $c->ai_handover_requested,
            'ai_summary' => $c->ai_summary,
            'current_page_url' => $c->current_page_url ?: $visitor?->current_url,
            'unread_for_agents' => (int) $c->unread_for_agents,
            'unread_for_visitor' => (int) $c->unread_for_visitor,
            'waiting_seconds' => $waitingSeconds,
            'last_message_preview' => $c->last_message_preview,
            'last_message_at' => $c->last_message_at?->toIso8601String(),
            'created_at' => $c->created_at?->toIso8601String(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function serializeMessage(ChatConversationMessage $m): array
    {
        $m->loadMissing(['senderUser:id,name,avatar_color', 'attachments', 'replyTo']);

        return [
            'id' => $m->id,
            'conversation_id' => $m->conversation_id,
            'sender_type' => $m->sender_type,
            'sender_user_id' => $m->sender_user_id,
            'sender_name' => match ($m->sender_type) {
                'agent', 'note' => $m->senderUser?->name ?? 'Agent',
                'bot' => (string) ($m->metadata['bot_name'] ?? 'AI Assistant'),
                'system' => 'System',
                default => $m->visitor?->displayName() ?? 'Visitor',
            },
            'sender_avatar_color' => $m->senderUser?->avatar_color ?? '#008060',
            'visitor_id' => $m->visitor_id,
            'reply_to_id' => $m->reply_to_id,
            'reply_preview' => $m->replyTo ? Str::limit((string) $m->replyTo->body, 90) : null,
            'client_msg_id' => $m->client_msg_id,
            'body' => $m->body,
            'is_internal_note' => (bool) $m->is_internal_note,
            'delivery_status' => $m->delivery_status,
            'read_at' => $m->read_at?->toIso8601String(),
            'metadata' => $m->metadata ?? [],
            'attachments' => $m->attachments->map(fn (ChatMessageAttachment $a) => [
                'id' => $a->id,
                'file_name' => $a->file_name,
                'url' => $a->url,
                'mime_type' => $a->mime_type,
                'extension' => $a->extension,
                'size_bytes' => $a->size_bytes,
                'is_image' => $a->is_image,
            ])->values()->all(),
            'created_at' => $m->created_at?->toIso8601String(),
        ];
    }

    public function broadcastToAgents(int $orgId, string $type, array $payload): void
    {
        try {
            broadcast(new LiveChatAgentEvent($orgId, $type, $payload));
        } catch (Throwable) {
            // Graceful fallback when Reverb/WebSocket server is offline
        }
    }

    public function broadcastToVisitor(string $visitorToken, string $type, array $payload): void
    {
        if ($visitorToken === '') {
            return;
        }
        try {
            broadcast(new LiveChatWidgetEvent($visitorToken, $type, $payload));
        } catch (Throwable) {
            // Graceful fallback when Reverb/WebSocket server is offline
        }
    }
}

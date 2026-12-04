<?php

namespace App\Http\Controllers;

use App\Models\ChatAgentPresence;
use App\Models\ChatAutomation;
use App\Models\ChatBusinessHour;
use App\Models\ChatCannedResponse;
use App\Models\ChatConversation;
use App\Models\ChatConversationEvent;
use App\Models\ChatConversationMessage;
use App\Models\ChatDepartment;
use App\Models\ChatKbArticle;
use App\Models\ChatKbScan;
use App\Models\ChatOfflineMessage;
use App\Models\ChatSatisfactionRating;
use App\Models\ChatVisitor;
use App\Models\ChatVisitorPageView;
use App\Models\ChatWebsite;
use App\Models\ChatWidgetSetting;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Deal;
use App\Models\PlatformSetting;
use App\Models\Project;
use App\Services\AuditService;
use App\Services\KnowledgeBaseScannerService;
use App\Services\LiveChatService;
use App\Support\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class LiveChatController extends Controller
{
    public function __construct(
        private readonly LiveChatService $liveChat,
        private readonly AuditService $audit,
    ) {}

    /**
     * 1. Live Chat Dashboard (/livechat)
     */
    public function dashboard(Request $request): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403);
        $this->liveChat->ensureWorkspaceDefaults($org, $request->user());
        $this->liveChat->touchAgentHeartbeat($org->id, $request->user()->id);

        $websiteId = $request->integer('website_id') ?: null;
        $days = max(1, min(90, (int) $request->query('days', 7)));
        $since = now()->subDays($days);

        $convBase = ChatConversation::query()
            ->when($websiteId, fn ($q) => $q->where('website_id', $websiteId));

        $activeCount = (clone $convBase)->whereIn('status', ['new', 'open', 'waiting', 'pending'])->count();
        $waitingCount = (clone $convBase)->whereIn('status', ['new', 'waiting'])->count();
        $unassignedCount = (clone $convBase)->whereNull('assigned_agent_id')->whereIn('status', ['new', 'open', 'waiting', 'pending'])->count();

        $onlineAgentsCount = ChatAgentPresence::query()
            ->where('status', 'online')
            ->where(function ($q) {
                $q->whereNull('last_seen_at')->orWhere('last_seen_at', '>=', now()->subMinutes(15));
            })
            ->count();

        $activeVisitors = ChatVisitor::query()
            ->with('website:id,name,domain')
            ->when($websiteId, fn ($q) => $q->where('website_id', $websiteId))
            ->where('is_online', true)
            ->where('last_seen_at', '>=', now()->subMinutes(5))
            ->orderByDesc('last_seen_at')
            ->limit(25)
            ->get();

        $avgFirstResponse = (int) round((float) ((clone $convBase)->whereNotNull('first_response_seconds')->where('created_at', '>=', $since)->avg('first_response_seconds') ?? 0));
        $avgResolution = (int) round((float) ((clone $convBase)->whereNotNull('resolution_seconds')->where('created_at', '>=', $since)->avg('resolution_seconds') ?? 0));
        $missedCount = (clone $convBase)
            ->whereNull('first_response_at')
            ->where(function ($q) {
                $q->where('channel_source', 'offline_form')
                    ->orWhere(function ($sub) {
                        $sub->whereIn('status', ['waiting', 'new', 'closed'])
                            ->where('created_at', '<=', now()->subMinutes(15));
                    });
            })
            ->count();

        $activeConversations = (clone $convBase)
            ->with(['visitor', 'assignedAgent:id,name,avatar_color', 'department:id,name', 'website:id,name,domain'])
            ->whereIn('status', ['new', 'open', 'waiting', 'pending'])
            ->orderByDesc('last_message_at')
            ->limit(12)
            ->get()
            ->map(fn (ChatConversation $c) => $this->liveChat->serializeConversationSummary($c));

        $waitingQueue = (clone $convBase)
            ->with(['visitor', 'department:id,name', 'website:id,name,domain'])
            ->whereNull('assigned_agent_id')
            ->whereIn('status', ['new', 'waiting'])
            ->orderBy('first_message_at')
            ->limit(10)
            ->get()
            ->map(fn (ChatConversation $c) => $this->liveChat->serializeConversationSummary($c));

        $recentEvents = ChatConversationEvent::query()
            ->with(['actorUser:id,name'])
            ->latest('id')
            ->limit(15)
            ->get();

        $csatAvg = round((float) (ChatSatisfactionRating::query()
            ->when($websiteId, fn ($q) => $q->where('website_id', $websiteId))
            ->where('created_at', '>=', $since)
            ->avg('rating') ?? 0), 1);

        $performance = [
            'today' => (clone $convBase)->whereDate('created_at', now()->toDateString())->count(),
            'this_week' => (clone $convBase)->where('created_at', '>=', now()->subDays(7))->count(),
            'avg_response_seconds' => $avgFirstResponse,
            'avg_resolution_seconds' => $avgResolution,
            'csat_average' => $csatAvg,
            'resolved_count' => (clone $convBase)->whereIn('status', ['resolved', 'closed'])->where('created_at', '>=', $since)->count(),
            'unanswered_count' => (clone $convBase)->whereNull('first_response_at')->where('created_at', '>=', $since)->count(),
        ];

        return Inertia::render('LiveChat/Dashboard', [
            'stats' => [
                'active_conversations' => $activeCount,
                'waiting_for_agent' => $waitingCount,
                'unassigned_conversations' => $unassignedCount,
                'online_agents' => $onlineAgentsCount,
                'active_visitors' => $activeVisitors->count(),
                'avg_first_response_seconds' => $avgFirstResponse,
                'avg_resolution_seconds' => $avgResolution,
                'missed_conversations' => $missedCount,
            ],
            'activeConversations' => $activeConversations,
            'waitingQueue' => $waitingQueue,
            'onlineVisitors' => $activeVisitors,
            'recentEvents' => $recentEvents,
            'performance' => $performance,
            'websites' => ChatWebsite::query()->orderBy('name')->get(['id', 'name', 'domain', 'status', 'installation_status']),
            'agentPresence' => ChatAgentPresence::query()->where('user_id', $request->user()->id)->first(),
            'filters' => [
                'website_id' => $websiteId,
                'days' => $days,
            ],
            'echoConfig' => $this->echoClientConfig(),
        ]);
    }

    /**
     * 2. Three-Column Live Chat Agent Workspace (/livechat/conversations)
     */
    public function conversations(Request $request): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403);
        $user = $request->user();
        $this->liveChat->ensureWorkspaceDefaults($org, $user);
        $this->liveChat->touchAgentHeartbeat($org->id, $user->id);

        $bucket = (string) $request->query('bucket', 'all'); // all|unassigned|mine|open|pending|resolved|snoozed
        $search = trim((string) $request->query('search', ''));
        $websiteId = $request->integer('website_id') ?: null;
        $departmentId = $request->integer('department_id') ?: null;
        $agentId = $request->integer('agent_id') ?: null;

        // Wake expired snoozed conversations automatically
        ChatConversation::query()
            ->where('status', 'snoozed')
            ->whereNotNull('snoozed_until')
            ->where('snoozed_until', '<=', now())
            ->update(['status' => 'open', 'snoozed_until' => null]);

        $query = ChatConversation::query()
            ->with(['visitor', 'assignedAgent:id,name,avatar_color', 'department:id,name', 'website:id,name,domain'])
            ->when($websiteId, fn ($q) => $q->where('website_id', $websiteId))
            ->when($departmentId, fn ($q) => $q->where('department_id', $departmentId))
            ->when($agentId, fn ($q) => $q->where('assigned_agent_id', $agentId));

        match ($bucket) {
            'unassigned' => $query->whereNull('assigned_agent_id')->whereIn('status', ['new', 'open', 'waiting', 'pending']),
            'mine' => $query->where('assigned_agent_id', $user->id)->whereNotIn('status', ['closed']),
            'open' => $query->whereIn('status', ['new', 'open', 'waiting']),
            'pending' => $query->where('status', 'pending'),
            'resolved' => $query->whereIn('status', ['resolved', 'closed']),
            'snoozed' => $query->where('status', 'snoozed'),
            default => null,
        };

        if ($search !== '') {
            $like = '%'.mb_strtolower($search).'%';
            $query->where(function ($q) use ($like) {
                $q->whereRaw('LOWER(conversation_number) LIKE ?', [$like])
                    ->orWhereRaw("LOWER(COALESCE(last_message_preview, '')) LIKE ?", [$like])
                    ->orWhereHas('visitor', function ($vq) use ($like) {
                        $vq->whereRaw("LOWER(COALESCE(name, '')) LIKE ?", [$like])
                            ->orWhereRaw("LOWER(COALESCE(email, '')) LIKE ?", [$like]);
                    });
            });
        }

        $conversations = $query
            ->orderByDesc('last_message_at')
            ->orderByDesc('id')
            ->limit(80)
            ->get();

        $selectedId = $request->integer('conversation') ?: ($conversations->first()?->id ?? null);
        $activeDetail = null;
        if ($selectedId) {
            $selectedModel = ChatConversation::query()->find($selectedId);
            if ($selectedModel) {
                $activeDetail = $this->buildConversationDetail($selectedModel);
            }
        }

        $counts = [
            'all' => ChatConversation::query()->count(),
            'unassigned' => ChatConversation::query()->whereNull('assigned_agent_id')->whereIn('status', ['new', 'open', 'waiting', 'pending'])->count(),
            'mine' => ChatConversation::query()->where('assigned_agent_id', $user->id)->whereNotIn('status', ['closed'])->count(),
            'open' => ChatConversation::query()->whereIn('status', ['new', 'open', 'waiting'])->count(),
            'pending' => ChatConversation::query()->where('status', 'pending')->count(),
            'resolved' => ChatConversation::query()->whereIn('status', ['resolved', 'closed'])->count(),
            'snoozed' => ChatConversation::query()->where('status', 'snoozed')->count(),
        ];

        $agents = $org->users()->get(['users.id', 'users.name', 'users.email', 'users.avatar_color'])->map(function ($u) use ($org) {
            $p = ChatAgentPresence::withoutGlobalScopes()
                ->where('org_id', $org->id)
                ->where('user_id', $u->id)
                ->first();

            return [
                'id' => $u->id,
                'name' => $u->name,
                'email' => $u->email,
                'avatar_color' => $u->avatar_color ?? '#008060',
                'presence_status' => $p?->isEffectivelyOnline(15) ? 'online' : ($p?->status ?? 'offline'),
                'active_chats_count' => (int) ($p?->active_chats_count ?? 0),
                'max_concurrent_chats' => (int) ($p?->max_concurrent_chats ?? 5),
            ];
        });

        $cannedResponses = ChatCannedResponse::query()
            ->where(function ($q) use ($user) {
                $q->where('is_shared', true)->orWhere('created_by', $user->id);
            })
            ->orderBy('category')
            ->orderBy('shortcut')
            ->get();

        return Inertia::render('LiveChat/Conversations', [
            'conversations' => $conversations->map(fn (ChatConversation $c) => $this->liveChat->serializeConversationSummary($c))->values(),
            'counts' => $counts,
            'activeDetail' => $activeDetail,
            'agents' => $agents,
            'departments' => ChatDepartment::query()->where('is_active', true)->orderBy('name')->get(['id', 'name']),
            'websites' => ChatWebsite::query()->orderBy('name')->get(['id', 'name', 'domain']),
            'cannedResponses' => $cannedResponses,
            'companies' => Company::query()->orderBy('name')->limit(100)->get(['id', 'name']),
            'projects' => Project::query()->orderBy('name')->limit(100)->get(['id', 'name']),
            'currentUserId' => $user->id,
            'myPresence' => ChatAgentPresence::query()->where('user_id', $user->id)->first(),
            'filters' => [
                'bucket' => $bucket,
                'search' => $search,
                'website_id' => $websiteId,
                'department_id' => $departmentId,
                'agent_id' => $agentId,
            ],
            'echoConfig' => $this->echoClientConfig(),
        ]);
    }

    public function conversationDetailJson(ChatConversation $conversation): JsonResponse
    {
        return response()->json([
            'ok' => true,
            'detail' => $this->buildConversationDetail($conversation),
        ]);
    }

    /**
     * Agent sends a reply or internal private note.
     * Must be assigned to the current agent and not actively handled by AI.
     */
    public function sendAgentMessage(Request $request, ChatConversation $conversation): RedirectResponse|JsonResponse
    {
        $user = $request->user();

        if ($conversation->ai_active) {
            $err = 'AI Assistant is currently handling this conversation. Click "Take Over from AI" before sending a message.';

            return $request->wantsJson()
                ? response()->json(['ok' => false, 'error' => $err, 'code' => 'AI_ACTIVE_LOCKED'], 403)
                : back()->with('error', $err);
        }

        if (! $conversation->assigned_agent_id) {
            $err = 'You must assign this conversation to yourself before sending a message.';

            return $request->wantsJson()
                ? response()->json(['ok' => false, 'error' => $err, 'code' => 'UNASSIGNED_LOCKED'], 403)
                : back()->with('error', $err);
        }

        if ((int) $conversation->assigned_agent_id !== (int) $user->id) {
            $ownerName = $conversation->assignedAgent?->name ?? 'another agent';
            $err = "This conversation is assigned to {$ownerName}. Click \"Take Over\" before sending a message.";

            return $request->wantsJson()
                ? response()->json(['ok' => false, 'error' => $err, 'code' => 'ASSIGNED_OTHER_LOCKED'], 403)
                : back()->with('error', $err);
        }

        $validated = $request->validate([
            'body' => ['nullable', 'string', 'max:8000'],
            'is_internal_note' => ['sometimes', 'boolean'],
            'reply_to_id' => ['nullable', 'integer'],
            'canned_response_id' => ['nullable', 'integer'],
        ]);

        $isNote = (bool) ($validated['is_internal_note'] ?? false);
        $files = $request->allFiles()['attachments'] ?? [];
        if ($files instanceof \Illuminate\Http\UploadedFile) {
            $files = [$files];
        }

        $rawBody = trim((string) ($validated['body'] ?? ''));
        if ($rawBody === '' && empty($files)) {
            return $request->wantsJson()
                ? response()->json(['ok' => false, 'error' => 'Message cannot be empty.'], 422)
                : back()->with('error', 'Message cannot be empty.');
        }

        $body = $rawBody !== '' ? $this->liveChat->interpolateVariables($rawBody, $conversation->loadMissing(['visitor', 'website', 'organization']), $user) : null;

        if (! empty($validated['canned_response_id'])) {
            ChatCannedResponse::query()->where('id', $validated['canned_response_id'])->increment('usage_count');
        }

        $msg = ChatConversationMessage::query()->create([
            'org_id' => $conversation->org_id,
            'conversation_id' => $conversation->id,
            'sender_type' => $isNote ? 'note' : 'agent',
            'sender_user_id' => $user->id,
            'reply_to_id' => $validated['reply_to_id'] ?? null,
            'body' => $body,
            'is_internal_note' => $isNote,
            'delivery_status' => 'sent',
        ]);

        $settings = ChatWidgetSetting::query()->where('website_id', $conversation->website_id)->first();
        $this->liveChat->storeAttachments($conversation, $msg, $files, 'agent', $settings);

        if (! $isNote) {
            $updates = [
                'last_message_at' => now(),
                'last_message_preview' => Str::limit($body ?: '[Attachment]', 180),
                'unread_for_visitor' => $conversation->unread_for_visitor + 1,
                'unread_for_agents' => 0,
                'agent_typing_at' => null,
            ];

            if (in_array($conversation->status, ['new', 'waiting'], true)) {
                $updates['status'] = 'open';
            }
            if (! $conversation->first_response_at) {
                $updates['first_response_at'] = now();
                $updates['first_response_seconds'] = $conversation->first_message_at
                    ? max(1, (int) $conversation->first_message_at->diffInSeconds(now()))
                    : 1;
            }

            $conversation->update($updates);
            $this->liveChat->recalculateAgentWorkload($conversation->org_id, $user->id);
        }

        $serialized = $this->liveChat->serializeMessage($msg);

        $this->liveChat->broadcastToAgents($conversation->org_id, 'message.created', [
            'conversation_id' => $conversation->id,
            'message' => $serialized,
            'conversation' => $this->liveChat->serializeConversationSummary($conversation->fresh(['visitor', 'assignedAgent', 'department', 'website'])),
        ]);

        // NEVER broadcast internal notes to website visitors
        if (! $isNote && $conversation->visitor) {
            $this->liveChat->broadcastToVisitor($conversation->visitor->visitor_token, 'message.created', [
                'conversation_id' => $conversation->id,
                'message' => $serialized,
            ]);
        }

        if ($request->wantsJson()) {
            return response()->json([
                'ok' => true,
                'message' => $serialized,
            ]);
        }

        return back();
    }

    public function agentTyping(Request $request, ChatConversation $conversation): JsonResponse
    {
        $user = $request->user();
        if ($conversation->ai_active || (int) $conversation->assigned_agent_id !== (int) $user->id) {
            return response()->json([
                'ok' => false,
                'error' => 'Conversation must be assigned to you before chatting.',
            ], 403);
        }

        $typing = $request->boolean('typing', true);
        $conversation->update(['agent_typing_at' => $typing ? now() : null]);

        if ($conversation->visitor) {
            $this->liveChat->broadcastToVisitor($conversation->visitor->visitor_token, 'typing', [
                'conversation_id' => $conversation->id,
                'typing' => $typing,
                'agent_name' => $user->name,
            ]);
        }

        return response()->json(['ok' => true]);
    }

    public function assignConversation(Request $request, ChatConversation $conversation): RedirectResponse|JsonResponse
    {
        $orgId = TenantContext::id();
        $validated = $request->validate([
            'action' => ['required', 'in:assign_me,take_over,assign_agent,transfer_department,unassign'],
            'agent_id' => ['nullable', 'integer', Rule::exists('organization_user', 'user_id')->where('org_id', $orgId)],
            'department_id' => ['nullable', 'integer', Rule::exists('chat_departments', 'id')->where('org_id', $orgId)],
            'note' => ['nullable', 'string', 'max:255'],
        ]);

        $actor = $request->user();
        $actorId = $actor->id;

        $fresh = match ($validated['action']) {
            'assign_me' => $conversation->ai_active
                ? $this->liveChat->takeOverConversation($conversation, $actor, $validated['note'] ?? null)
                : $this->liveChat->assignConversation($conversation, $actorId, $actorId, 'manual', $validated['note'] ?? null),
            'take_over' => $this->liveChat->takeOverConversation($conversation, $actor, $validated['note'] ?? null),
            'assign_agent' => $this->liveChat->assignConversation($conversation, $validated['agent_id'] ?? null, $actorId, 'transfer', $validated['note'] ?? null),
            'transfer_department' => $this->liveChat->assignConversation($conversation, $validated['agent_id'] ?? null, $actorId, 'transfer', $validated['note'] ?? 'Transferred department', $validated['department_id'] ?? null),
            'unassign' => $this->liveChat->assignConversation($conversation, null, $actorId, 'unassigned', $validated['note'] ?? null),
        };

        if ($request->wantsJson()) {
            return response()->json([
                'ok' => true,
                'conversation' => $this->liveChat->serializeConversationSummary($fresh),
                'detail' => $this->buildConversationDetail($fresh),
            ]);
        }

        return back()->with('success', 'Conversation assignment updated.');
    }

    public function updateConversationLifecycle(Request $request, ChatConversation $conversation): RedirectResponse
    {
        $validated = $request->validate([
            'status' => ['nullable', Rule::in(ChatConversation::STATUSES)],
            'priority' => ['nullable', Rule::in(ChatConversation::PRIORITIES)],
            'snooze_hours' => ['nullable', 'integer', 'min:1', 'max:720'],
        ]);

        $actor = $request->user();
        $updates = [];

        if (! empty($validated['priority']) && $validated['priority'] !== $conversation->priority) {
            $updates['priority'] = $validated['priority'];
            $this->liveChat->recordEvent($conversation, 'agent', $actor->id, 'priority_changed', "Changed priority to {$validated['priority']}");
        }

        if (! empty($validated['status']) && $validated['status'] !== $conversation->status) {
            $next = $validated['status'];
            $updates['status'] = $next;

            if ($next === 'snoozed') {
                $hours = (int) ($validated['snooze_hours'] ?? 4);
                $updates['snoozed_until'] = now()->addHours($hours);
            } else {
                $updates['snoozed_until'] = null;
            }

            if ($next === 'resolved') {
                $updates['resolved_at'] = now();
                $updates['resolution_seconds'] = $conversation->first_message_at
                    ? max(1, (int) $conversation->first_message_at->diffInSeconds(now()))
                    : 1;

                $settings = ChatWidgetSetting::query()->where('website_id', $conversation->website_id)->first();
                if ($settings?->resolved_message) {
                    $resolvedMsg = ChatConversationMessage::query()->create([
                        'org_id' => $conversation->org_id,
                        'conversation_id' => $conversation->id,
                        'sender_type' => 'system',
                        'body' => $settings->resolved_message,
                        'is_internal_note' => false,
                    ]);
                    if ($conversation->visitor) {
                        $this->liveChat->broadcastToVisitor($conversation->visitor->visitor_token, 'message.created', [
                            'conversation_id' => $conversation->id,
                            'message' => $this->liveChat->serializeMessage($resolvedMsg),
                        ]);
                    }
                }
            } elseif ($next === 'closed') {
                $updates['closed_at'] = now();
            }

            $this->liveChat->recordEvent($conversation, 'agent', $actor->id, 'status_changed', "Changed status to {$next}");
        }

        if ($updates !== []) {
            $conversation->update($updates);
            if ($conversation->assigned_agent_id) {
                $this->liveChat->recalculateAgentWorkload($conversation->org_id, $conversation->assigned_agent_id);
            }

            $fresh = $conversation->fresh(['visitor', 'assignedAgent', 'department', 'website']);
            $this->liveChat->broadcastToAgents($conversation->org_id, 'conversation.updated', [
                'conversation' => $this->liveChat->serializeConversationSummary($fresh),
            ]);
            if ($fresh->visitor) {
                $this->liveChat->broadcastToVisitor($fresh->visitor->visitor_token, 'conversation.updated', [
                    'conversation_id' => $fresh->id,
                    'status' => $fresh->status,
                ]);
            }
        }

        return back()->with('success', 'Conversation updated.');
    }

    public function aiAssistAction(Request $request, ChatConversation $conversation): JsonResponse|RedirectResponse
    {
        $validated = $request->validate([
            'action' => ['required', 'in:toggle_ai,summarize,suggest_reply'],
            'ai_active' => ['nullable', 'boolean'],
        ]);

        if ($validated['action'] === 'toggle_ai') {
            $next = (bool) ($validated['ai_active'] ?? ! $conversation->ai_active);
            $conversation->update([
                'ai_active' => $next,
                'ai_handover_requested' => $next ? false : $conversation->ai_handover_requested,
            ]);
            $this->liveChat->recordEvent($conversation, 'agent', $request->user()->id, 'ai_toggled', $next ? 'Re-enabled AI assistant' : 'Paused AI assistant');

            return back()->with('success', $next ? 'AI assistant enabled on conversation.' : 'AI assistant paused.');
        }

        if ($validated['action'] === 'summarize') {
            $summary = $this->liveChat->summarizeConversation($conversation);
            $conversation->update(['ai_summary' => $summary]);

            return $request->wantsJson()
                ? response()->json(['ok' => true, 'summary' => $summary])
                : back()->with('success', 'Conversation summary updated.');
        }

        // suggest_reply
        $org = TenantContext::organization();
        $lastMsgsModel = ChatConversationMessage::query()
            ->where('conversation_id', $conversation->id)
            ->where('is_internal_note', false)
            ->latest('id')
            ->limit(6)
            ->get()
            ->reverse();
        $lastVisitorBody = (string) ($lastMsgsModel->last(fn ($m) => $m->sender_type === 'visitor')?->body ?? '');
        $lastMsgs = $lastMsgsModel
            ->map(fn ($m) => strtoupper($m->sender_type).': '.$m->body)
            ->implode("\n");

        $suggested = "Hi {$conversation->visitor?->displayName()}, thank you for reaching out! Let me check this for you right away.";
        if ($org) {
            $kbContext = $this->liveChat->retrieveRelevantKbSnippets($org->id, $conversation->website_id, $lastVisitorBody, 6);
            $res = app(\App\Services\AiService::class)->promptForWorkspace(
                $org,
                "You are assisting a human support agent at {$org->name}. Draft a concise, empathetic, ready-to-send plain-text reply to the customer's latest message using the Knowledge Base context below when relevant.\n\nKNOWLEDGE BASE:\n{$kbContext}",
                $lastMsgs
            );
            if ($res['ok'] && ! empty($res['content'])) {
                $suggested = trim((string) $res['content']);
            }
        }

        return response()->json([
            'ok' => true,
            'suggested_reply' => $suggested,
        ]);
    }

    /**
     * CRM Integrations: Convert to Contact/Lead, Link Company, Create Deal, Create Follow-up Task.
     */
    public function crmAction(Request $request, ChatConversation $conversation): RedirectResponse
    {
        $orgId = TenantContext::id();
        $validated = $request->validate([
            'action' => ['required', 'in:convert_contact,convert_lead,link_company,create_deal,create_task'],
            'name' => ['nullable', 'string', 'max:160'],
            'email' => ['nullable', 'email', 'max:190'],
            'phone' => ['nullable', 'string', 'max:50'],
            'company_name' => ['nullable', 'string', 'max:190'],
            'company_id' => ['nullable', 'integer', Rule::exists('companies', 'id')->where('org_id', $orgId)],
            'deal_title' => ['nullable', 'string', 'max:255'],
            'deal_value' => ['nullable', 'numeric', 'min:0'],
            'task_title' => ['nullable', 'string', 'max:255'],
            'task_due_date' => ['nullable', 'date'],
            'project_id' => ['nullable', 'integer', Rule::exists('projects', 'id')->where('org_id', $orgId)],
        ]);

        $actorId = $request->user()->id;
        $visitor = $conversation->visitor;
        abort_if(! $visitor, 404);

        if (in_array($validated['action'], ['convert_contact', 'convert_lead'], true)) {
            $contact = $this->liveChat->convertVisitorToCrm(
                $visitor,
                $conversation,
                $validated['action'] === 'convert_lead',
                $validated,
                $actorId
            );

            return back()->with('success', ($contact->is_lead ? 'Lead' : 'Contact')." \"{$contact->name}\" linked without duplicates.");
        }

        if ($validated['action'] === 'link_company' && ! empty($validated['company_id'])) {
            $visitor->update(['company_id' => $validated['company_id']]);
            $conversation->update(['company_id' => $validated['company_id']]);
            $this->liveChat->recordEvent($conversation, 'agent', $actorId, 'company_linked', 'Associated visitor with CRM Company');

            return back()->with('success', 'Linked CRM company.');
        }

        if ($validated['action'] === 'create_deal') {
            $deal = Deal::query()->create([
                'org_id' => $orgId,
                'company_id' => $conversation->company_id ?: ($validated['company_id'] ?? null),
                'contact_id' => $conversation->contact_id,
                'owner_id' => $conversation->assigned_agent_id ?: $actorId,
                'title' => trim((string) ($validated['deal_title'] ?: "Live Chat Opportunity – {$visitor->displayName()}")),
                'value' => (float) ($validated['deal_value'] ?? 0),
                'stage' => 'lead',
                'probability' => 20,
                'notes' => $conversation->ai_summary ?: $conversation->last_message_preview,
            ]);
            $conversation->update(['deal_id' => $deal->id]);
            $this->liveChat->recordEvent($conversation, 'agent', $actorId, 'deal_linked', "Created CRM Deal: {$deal->title}", ['deal_id' => $deal->id]);

            return back()->with('success', "Created CRM Deal \"{$deal->title}\".");
        }

        if ($validated['action'] === 'create_task') {
            $task = $this->liveChat->createFollowupTask($conversation, [
                'title' => $validated['task_title'] ?: "Follow up with {$visitor->displayName()} ({$conversation->conversation_number})",
                'due_date' => $validated['task_due_date'] ?? now()->addDay()->toDateString(),
                'project_id' => $validated['project_id'] ?? null,
            ], $actorId);

            return back()->with('success', "Follow-up task \"{$task->title}\" created.");
        }

        return back();
    }

    /**
     * 3. Visitors Directory & Journey (/livechat/visitors)
     */
    public function visitors(Request $request): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403);
        $this->liveChat->ensureWorkspaceDefaults($org, $request->user());

        $segment = (string) $request->query('segment', 'all'); // all|active|new|returning|leads|customers
        $websiteId = $request->integer('website_id') ?: null;
        $search = trim((string) $request->query('search', ''));

        $query = ChatVisitor::query()
            ->whereNull('merged_into_visitor_id')
            ->with(['website:id,name,domain', 'contact:id,name,email,is_lead', 'assignedAgent:id,name'])
            ->withCount('conversations')
            ->when($websiteId, fn ($q) => $q->where('website_id', $websiteId));

        match ($segment) {
            'active' => $query->where('is_online', true)->where('last_seen_at', '>=', now()->subMinutes(5)),
            'new' => $query->where('total_visits', '<=', 1),
            'returning' => $query->where('total_visits', '>', 1),
            'leads' => $query->whereHas('contact', fn ($cq) => $cq->where('is_lead', true)),
            'customers' => $query->whereHas('contact', fn ($cq) => $cq->where('is_lead', false)),
            default => null,
        };

        if ($search !== '') {
            $like = '%'.mb_strtolower($search).'%';
            $query->where(function ($q) use ($like) {
                $q->whereRaw("LOWER(COALESCE(name, '')) LIKE ?", [$like])
                    ->orWhereRaw("LOWER(COALESCE(email, '')) LIKE ?", [$like])
                    ->orWhereRaw("LOWER(COALESCE(current_url, '')) LIKE ?", [$like]);
            });
        }

        $visitors = $query->orderByDesc('last_seen_at')->paginate(25)->withQueryString();

        return Inertia::render('LiveChat/Visitors', [
            'visitors' => $visitors,
            'websites' => ChatWebsite::query()->orderBy('name')->get(['id', 'name', 'domain']),
            'filters' => [
                'segment' => $segment,
                'website_id' => $websiteId,
                'search' => $search,
            ],
        ]);
    }

    public function mergeVisitors(Request $request, ChatVisitor $visitor): RedirectResponse
    {
        $orgId = TenantContext::id();
        $validated = $request->validate([
            'source_visitor_id' => ['required', 'integer', Rule::exists('chat_visitors', 'id')->where('org_id', $orgId)],
            'confirm_verified' => ['required', 'accepted'],
        ]);

        $source = ChatVisitor::query()->findOrFail($validated['source_visitor_id']);
        if ($source->id === $visitor->id) {
            return back()->with('error', 'Cannot merge a visitor into itself.');
        }

        DB::transaction(function () use ($visitor, $source) {
            ChatConversation::query()->where('visitor_id', $source->id)->update(['visitor_id' => $visitor->id]);
            ChatVisitorPageView::query()->where('visitor_id', $source->id)->update(['visitor_id' => $visitor->id]);
            $visitor->update([
                'total_visits' => $visitor->total_visits + $source->total_visits,
                'email' => $visitor->email ?: $source->email,
                'phone' => $visitor->phone ?: $source->phone,
                'contact_id' => $visitor->contact_id ?: $source->contact_id,
            ]);
            $source->update(['merged_into_visitor_id' => $visitor->id]);
        });

        return back()->with('success', 'Visitor profile and conversation history merged.');
    }

    public function destroyVisitorData(ChatVisitor $visitor): RedirectResponse
    {
        $visitor->update([
            'name' => 'Deleted Visitor',
            'email' => null,
            'phone' => null,
            'ip_address' => null,
            'custom_attributes' => null,
        ]);
        $visitor->delete();

        return back()->with('success', 'Visitor personal data anonymized and removed.');
    }

    /**
     * 4. Agent Presence & Availability
     */
    public function updatePresence(Request $request): RedirectResponse|JsonResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403);

        $validated = $request->validate([
            'status' => ['required', 'in:online,away,offline'],
            'max_concurrent_chats' => ['nullable', 'integer', 'min:1', 'max:50'],
            'auto_accept' => ['nullable', 'boolean'],
            'notification_prefs' => ['nullable', 'array'],
        ]);

        $presence = $this->liveChat->touchAgentHeartbeat($org->id, $request->user()->id, $validated['status']);

        $extra = [];
        if (isset($validated['max_concurrent_chats'])) {
            $extra['max_concurrent_chats'] = (int) $validated['max_concurrent_chats'];
        }
        if (isset($validated['auto_accept'])) {
            $extra['auto_accept'] = (bool) $validated['auto_accept'];
        }
        if (isset($validated['notification_prefs'])) {
            $extra['notification_prefs'] = $validated['notification_prefs'];
        }
        if ($extra !== []) {
            $presence->update($extra);
        }

        return $request->wantsJson()
            ? response()->json(['ok' => true, 'presence' => $presence])
            : back()->with('success', "Availability set to {$presence->status}.");
    }

    /**
     * 5. Canned Responses (/livechat/canned-responses)
     */
    public function cannedResponses(Request $request): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403);
        $this->liveChat->ensureWorkspaceDefaults($org, $request->user());

        $user = $request->user();
        $items = ChatCannedResponse::query()
            ->with('creator:id,name')
            ->where(function ($q) use ($user) {
                $q->where('is_shared', true)->orWhere('created_by', $user->id);
            })
            ->orderBy('category')
            ->orderBy('shortcut')
            ->get();

        return Inertia::render('LiveChat/CannedResponses', [
            'cannedResponses' => $items,
        ]);
    }

    public function storeCannedResponse(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'shortcut' => ['required', 'string', 'max:64'],
            'title' => ['required', 'string', 'max:140'],
            'category' => ['required', 'string', 'max:80'],
            'body' => ['required', 'string', 'max:4000'],
            'is_shared' => ['sometimes', 'boolean'],
        ]);

        ChatCannedResponse::query()->create([
            'org_id' => TenantContext::id(),
            'created_by' => $request->user()->id,
            'shortcut' => ltrim(strtolower(trim($validated['shortcut'])), '/'),
            'title' => trim($validated['title']),
            'category' => trim($validated['category']),
            'body' => trim($validated['body']),
            'is_shared' => (bool) ($validated['is_shared'] ?? true),
        ]);

        return back()->with('success', 'Canned response saved.');
    }

    public function updateCannedResponse(Request $request, ChatCannedResponse $cannedResponse): RedirectResponse
    {
        $validated = $request->validate([
            'shortcut' => ['required', 'string', 'max:64'],
            'title' => ['required', 'string', 'max:140'],
            'category' => ['required', 'string', 'max:80'],
            'body' => ['required', 'string', 'max:4000'],
            'is_shared' => ['sometimes', 'boolean'],
        ]);

        $cannedResponse->update([
            'shortcut' => ltrim(strtolower(trim($validated['shortcut'])), '/'),
            'title' => trim($validated['title']),
            'category' => trim($validated['category']),
            'body' => trim($validated['body']),
            'is_shared' => (bool) ($validated['is_shared'] ?? true),
        ]);

        return back()->with('success', 'Canned response updated.');
    }

    public function destroyCannedResponse(ChatCannedResponse $cannedResponse): RedirectResponse
    {
        $cannedResponse->delete();

        return back()->with('success', 'Canned response deleted.');
    }

    /**
     * 6. Knowledge Base & Website Scanner (/livechat/knowledge-base)
     */
    public function knowledgeBase(Request $request): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403);
        $this->liveChat->ensureWorkspaceDefaults($org, $request->user());

        return Inertia::render('LiveChat/KnowledgeBase', [
            'articles' => ChatKbArticle::query()
                ->with(['website:id,name,domain', 'creator:id,name'])
                ->latest('id')
                ->get(),
            'websites' => ChatWebsite::query()
                ->orderBy('name')
                ->get(['id', 'name', 'url', 'domain']),
            'recentScans' => ChatKbScan::query()
                ->with(['website:id,name,domain', 'creator:id,name'])
                ->latest('id')
                ->limit(12)
                ->get(),
            'initialScanWebsiteId' => $request->integer('scan_website') ?: null,
        ]);
    }

    public function scanWebsiteForKb(
        Request $request,
        KnowledgeBaseScannerService $scanner
    ): RedirectResponse|JsonResponse {
        $org = TenantContext::organization();
        abort_if(! $org, 403);

        $validated = $request->validate([
            'website_id' => ['nullable', 'integer', Rule::exists('chat_websites', 'id')->where('org_id', $org->id)],
            'target_url' => ['nullable', 'string', 'max:500'],
            'scan_mode' => ['required', 'in:crawl,sitemap,single_page'],
            'max_pages' => ['nullable', 'integer', 'min:1', 'max:25'],
            'default_category' => ['nullable', 'string', 'max:80'],
            'auto_publish' => ['sometimes', 'boolean'],
            'is_public' => ['sometimes', 'boolean'],
            'ai_summarize' => ['sometimes', 'boolean'],
        ]);

        $targetUrl = trim((string) ($validated['target_url'] ?? ''));
        if ($targetUrl === '' && ! empty($validated['website_id'])) {
            $site = ChatWebsite::query()->find($validated['website_id']);
            $targetUrl = trim((string) ($site?->url ?? ''));
        }

        if ($targetUrl === '') {
            return $request->wantsJson()
                ? response()->json(['ok' => false, 'error' => 'Please enter a website URL to scan.'], 422)
                : back()->with('error', 'Please enter a website URL to scan.');
        }

        try {
            $scan = $scanner->scanWebsite($org, $request->user(), [
                ...$validated,
                'target_url' => $targetUrl,
            ]);
        } catch (\InvalidArgumentException $e) {
            return $request->wantsJson()
                ? response()->json(['ok' => false, 'error' => $e->getMessage()], 422)
                : back()->with('error', $e->getMessage());
        }

        if ($scan->status === 'failed') {
            $err = $scan->error_message ?: 'Website scan failed.';

            return $request->wantsJson()
                ? response()->json(['ok' => false, 'error' => $err, 'scan' => $scan], 422)
                : back()->with('error', $err);
        }

        $summaryMsg = "Scanned {$scan->pages_scanned} page(s): {$scan->articles_created} created, {$scan->articles_updated} updated, {$scan->articles_unchanged} unchanged.";

        if ($request->wantsJson()) {
            return response()->json([
                'ok' => true,
                'message' => $summaryMsg,
                'scan' => $scan,
                'articles' => ChatKbArticle::query()
                    ->with(['website:id,name,domain', 'creator:id,name'])
                    ->latest('id')
                    ->get(),
            ]);
        }

        return back()->with('success', $summaryMsg);
    }

    public function resyncKbArticle(
        Request $request,
        ChatKbArticle $article,
        KnowledgeBaseScannerService $scanner
    ): RedirectResponse|JsonResponse {
        $result = $scanner->resyncArticle($article, $request->user());

        if ($request->wantsJson()) {
            return response()->json($result, $result['ok'] ? 200 : 422);
        }

        return back()->with($result['ok'] ? 'success' : 'error', $result['message']);
    }

    public function destroyKbScan(ChatKbScan $scan): RedirectResponse
    {
        $scan->delete();

        return back()->with('success', 'Scan log removed.');
    }

    public function storeKbArticle(Request $request): RedirectResponse
    {
        $orgId = TenantContext::id();
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'category' => ['required', 'string', 'max:80'],
            'summary' => ['nullable', 'string', 'max:500'],
            'content' => ['required', 'string'],
            'source_url' => ['nullable', 'url', 'max:500'],
            'website_id' => ['nullable', 'integer', Rule::exists('chat_websites', 'id')->where('org_id', $orgId)],
            'status' => ['required', 'in:published,draft'],
            'is_public' => ['sometimes', 'boolean'],
        ]);

        $plainWords = trim(preg_replace('/\s+/u', ' ', strip_tags($validated['content'])) ?? '');
        $wordCount = $plainWords === '' ? 0 : count(preg_split('/\s+/u', $plainWords) ?: []);

        ChatKbArticle::query()->create([
            'org_id' => $orgId,
            'website_id' => $validated['website_id'] ?? null,
            'created_by' => $request->user()->id,
            'source_type' => ! empty($validated['source_url']) ? 'website_scan' : 'manual',
            'source_url' => $validated['source_url'] ?? null,
            'title' => trim($validated['title']),
            'slug' => Str::slug($validated['title']).'-'.Str::lower(Str::random(4)),
            'category' => trim($validated['category']),
            'summary' => $validated['summary'] ?? null,
            'content' => $validated['content'],
            'content_hash' => hash('sha256', trim($validated['title'])."\n".$validated['content']),
            'word_count' => $wordCount,
            'status' => $validated['status'],
            'is_public' => (bool) ($validated['is_public'] ?? true),
        ]);

        return back()->with('success', 'Knowledge base article published.');
    }

    public function updateKbArticle(Request $request, ChatKbArticle $article): RedirectResponse
    {
        $orgId = TenantContext::id();
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'category' => ['required', 'string', 'max:80'],
            'summary' => ['nullable', 'string', 'max:500'],
            'content' => ['required', 'string'],
            'source_url' => ['nullable', 'url', 'max:500'],
            'website_id' => ['nullable', 'integer', Rule::exists('chat_websites', 'id')->where('org_id', $orgId)],
            'status' => ['required', 'in:published,draft'],
            'is_public' => ['sometimes', 'boolean'],
        ]);

        $plainWords = trim(preg_replace('/\s+/u', ' ', strip_tags($validated['content'])) ?? '');
        $wordCount = $plainWords === '' ? 0 : count(preg_split('/\s+/u', $plainWords) ?: []);

        $article->update([
            'website_id' => $validated['website_id'] ?? null,
            'source_url' => array_key_exists('source_url', $validated) ? ($validated['source_url'] ?: null) : $article->source_url,
            'title' => trim($validated['title']),
            'category' => trim($validated['category']),
            'summary' => $validated['summary'] ?? null,
            'content' => $validated['content'],
            'content_hash' => hash('sha256', trim($validated['title'])."\n".$validated['content']),
            'word_count' => $wordCount,
            'status' => $validated['status'],
            'is_public' => (bool) ($validated['is_public'] ?? true),
        ]);

        return back()->with('success', 'Knowledge base article updated.');
    }

    public function destroyKbArticle(ChatKbArticle $article): RedirectResponse
    {
        $article->delete();

        return back()->with('success', 'Article deleted.');
    }

    /**
     * 7. Chatbots & Automated Triggers (/livechat/automations)
     */
    public function automations(Request $request): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403);
        $this->liveChat->ensureWorkspaceDefaults($org, $request->user());

        return Inertia::render('LiveChat/Automations', [
            'automations' => ChatAutomation::query()->with(['website:id,name', 'department:id,name'])->orderByDesc('id')->get(),
            'websites' => ChatWebsite::query()->orderBy('name')->get(['id', 'name', 'domain', 'ai_enabled', 'ai_bot_name', 'ai_system_prompt', 'ai_handover_keywords']),
            'departments' => ChatDepartment::query()->where('is_active', true)->orderBy('name')->get(['id', 'name']),
        ]);
    }

    public function storeAutomation(Request $request): RedirectResponse
    {
        $orgId = TenantContext::id();
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:160'],
            'website_id' => ['nullable', 'integer', Rule::exists('chat_websites', 'id')->where('org_id', $orgId)],
            'department_id' => ['nullable', 'integer', Rule::exists('chat_departments', 'id')->where('org_id', $orgId)],
            'trigger_type' => ['required', 'in:widget_opened,page_visit,time_on_page,returning_visitor,conversation_started,wait_timeout,after_hours,conversation_resolved'],
            'conditions' => ['nullable', 'array'],
            'action_type' => ['required', 'in:send_message,assign_department,set_priority,tag_conversation'],
            'message_body' => ['nullable', 'string', 'max:2000'],
            'cooldown_minutes' => ['nullable', 'integer', 'min:1', 'max:10080'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        ChatAutomation::query()->create([
            'org_id' => $orgId,
            ...$validated,
            'cooldown_minutes' => (int) ($validated['cooldown_minutes'] ?? 60),
            'is_active' => (bool) ($validated['is_active'] ?? true),
        ]);

        return back()->with('success', 'Chat automation rule saved.');
    }

    public function updateAutomation(Request $request, ChatAutomation $automation): RedirectResponse
    {
        $orgId = TenantContext::id();
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:160'],
            'website_id' => ['nullable', 'integer', Rule::exists('chat_websites', 'id')->where('org_id', $orgId)],
            'department_id' => ['nullable', 'integer', Rule::exists('chat_departments', 'id')->where('org_id', $orgId)],
            'trigger_type' => ['required', 'in:widget_opened,page_visit,time_on_page,returning_visitor,conversation_started,wait_timeout,after_hours,conversation_resolved'],
            'conditions' => ['nullable', 'array'],
            'action_type' => ['required', 'in:send_message,assign_department,set_priority,tag_conversation'],
            'message_body' => ['nullable', 'string', 'max:2000'],
            'cooldown_minutes' => ['nullable', 'integer', 'min:1', 'max:10080'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $automation->update($validated);

        return back()->with('success', 'Chat automation updated.');
    }

    public function destroyAutomation(ChatAutomation $automation): RedirectResponse
    {
        $automation->delete();

        return back()->with('success', 'Chat automation deleted.');
    }

    /**
     * 8. Live Chat Reports & Analytics (/livechat/reports)
     */
    public function reports(Request $request): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403);

        $days = max(1, min(365, (int) $request->query('days', 30)));
        $websiteId = $request->integer('website_id') ?: null;
        $departmentId = $request->integer('department_id') ?: null;
        $agentId = $request->integer('agent_id') ?: null;
        $status = (string) $request->query('status', '');
        $since = now()->subDays($days);

        $convQuery = ChatConversation::query()
            ->where('created_at', '>=', $since)
            ->when($websiteId, fn ($q) => $q->where('website_id', $websiteId))
            ->when($departmentId, fn ($q) => $q->where('department_id', $departmentId))
            ->when($agentId, fn ($q) => $q->where('assigned_agent_id', $agentId))
            ->when($status !== '' && in_array($status, ChatConversation::STATUSES, true), fn ($q) => $q->where('status', $status));

        $totalConv = (clone $convQuery)->count();
        $openConv = (clone $convQuery)->whereIn('status', ['new', 'open', 'waiting', 'pending'])->count();
        $resolvedConv = (clone $convQuery)->whereIn('status', ['resolved', 'closed'])->count();
        $unansweredConv = (clone $convQuery)->whereNull('first_response_at')->count();
        $avgFirstResp = (int) round((float) ((clone $convQuery)->whereNotNull('first_response_seconds')->avg('first_response_seconds') ?? 0));
        $avgResTime = (int) round((float) ((clone $convQuery)->whereNotNull('resolution_seconds')->avg('resolution_seconds') ?? 0));

        // Agent Performance Leaderboard
        $agentStats = $org->users()->get(['users.id', 'users.name', 'users.avatar_color'])->map(function ($u) use ($org, $since, $websiteId) {
            $base = ChatConversation::query()
                ->where('assigned_agent_id', $u->id)
                ->where('created_at', '>=', $since)
                ->when($websiteId, fn ($q) => $q->where('website_id', $websiteId));

            $presence = ChatAgentPresence::withoutGlobalScopes()
                ->where('org_id', $org->id)
                ->where('user_id', $u->id)
                ->first();

            $csat = ChatSatisfactionRating::query()
                ->where('agent_id', $u->id)
                ->where('created_at', '>=', $since)
                ->avg('rating');

            return [
                'id' => $u->id,
                'name' => $u->name,
                'avatar_color' => $u->avatar_color ?? '#008060',
                'handled' => (clone $base)->count(),
                'resolved' => (clone $base)->whereIn('status', ['resolved', 'closed'])->count(),
                'avg_response_seconds' => (int) round((float) ((clone $base)->whereNotNull('first_response_seconds')->avg('first_response_seconds') ?? 0)),
                'avg_resolution_seconds' => (int) round((float) ((clone $base)->whereNotNull('resolution_seconds')->avg('resolution_seconds') ?? 0)),
                'csat_score' => $csat ? round((float) $csat, 2) : null,
                'active_workload' => (int) ($presence?->active_chats_count ?? 0),
            ];
        });

        // Visitor Analytics
        $visQuery = ChatVisitor::query()
            ->whereNull('merged_into_visitor_id')
            ->where('created_at', '>=', $since)
            ->when($websiteId, fn ($q) => $q->where('website_id', $websiteId));

        $totalVisitors = (clone $visQuery)->count();
        $returningVisitors = (clone $visQuery)->where('total_visits', '>', 1)->count();
        $convertedVisitors = (clone $visQuery)->whereNotNull('contact_id')->count();

        $byWebsite = ChatWebsite::query()
            ->withCount([
                'visitors as visitors_count' => fn ($q) => $q->where('created_at', '>=', $since),
                'conversations as conversations_count' => fn ($q) => $q->where('created_at', '>=', $since),
            ])
            ->get(['id', 'name', 'domain']);

        $byPage = ChatConversation::query()
            ->where('created_at', '>=', $since)
            ->whereNotNull('current_page_url')
            ->when($websiteId, fn ($q) => $q->where('website_id', $websiteId))
            ->selectRaw('current_page_url, COUNT(*) as total')
            ->groupBy('current_page_url')
            ->orderByDesc('total')
            ->limit(10)
            ->get();

        return Inertia::render('LiveChat/Reports', [
            'conversationStats' => [
                'total' => $totalConv,
                'open' => $openConv,
                'resolved' => $resolvedConv,
                'unanswered' => $unansweredConv,
                'avg_first_response_seconds' => $avgFirstResp,
                'avg_resolution_seconds' => $avgResTime,
            ],
            'agentPerformance' => $agentStats,
            'visitorAnalytics' => [
                'total_visitors' => $totalVisitors,
                'unique_visitors' => $totalVisitors,
                'returning_visitors' => $returningVisitors,
                'converted_leads' => $convertedVisitors,
                'conversion_rate' => $totalVisitors > 0 ? round(($convertedVisitors / $totalVisitors) * 100, 1) : 0,
                'by_website' => $byWebsite,
                'by_page' => $byPage,
            ],
            'websites' => ChatWebsite::query()->orderBy('name')->get(['id', 'name', 'domain']),
            'departments' => ChatDepartment::query()->orderBy('name')->get(['id', 'name']),
            'agents' => $org->users()->get(['users.id', 'users.name']),
            'filters' => [
                'days' => $days,
                'website_id' => $websiteId,
                'department_id' => $departmentId,
                'agent_id' => $agentId,
                'status' => $status,
            ],
        ]);
    }

    /**
     * 9. Websites & Installation + Chat Settings (/livechat/settings)
     */
    public function settings(Request $request): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403);
        $this->liveChat->ensureWorkspaceDefaults($org, $request->user());

        // Auto-provision a starter website widget on first visit so Chat Settings is immediately ready
        if (ChatWebsite::query()->doesntExist()) {
            $baseUrl = rtrim($request->getSchemeAndHttpHost(), '/');
            $host = $request->getHost() ?: 'localhost';
            $primaryDomain = $org->custom_domain ?: $host;
            $allowedDomains = array_values(array_unique(array_filter([
                $primaryDomain,
                $org->subdomain ? "{$org->subdomain}.modrixcrm.io" : null,
                $host,
                'localhost',
                '127.0.0.1',
            ])));

            $this->liveChat->createWebsiteWithDefaults($org, [
                'name' => "{$org->name} Website",
                'url' => $org->custom_domain ? "https://{$org->custom_domain}" : $baseUrl,
                'domain' => $primaryDomain,
                'allowed_domains' => $allowedDomains,
                'widget_name' => "{$org->name} Live Support",
                'welcome_message' => "Hello! Welcome to {$org->name}. How can we help you today?",
            ]);
        }

        $websites = ChatWebsite::query()
            ->with(['widgetSettings', 'businessHours', 'defaultDepartment:id,name'])
            ->withCount([
                'conversations',
                'visitors as active_visitors_count' => fn ($q) => $q->where('is_online', true)->where('last_seen_at', '>=', now()->subMinutes(5)),
            ])
            ->orderBy('id')
            ->get();

        $departments = ChatDepartment::query()
            ->with('agents:id,name,email')
            ->orderByDesc('is_default')
            ->orderBy('name')
            ->get();

        $agents = $org->users()->get(['users.id', 'users.name', 'users.email', 'users.avatar_color'])->map(function ($u) use ($org) {
            $p = ChatAgentPresence::withoutGlobalScopes()
                ->where('org_id', $org->id)
                ->where('user_id', $u->id)
                ->first();

            return [
                'id' => $u->id,
                'name' => $u->name,
                'email' => $u->email,
                'avatar_color' => $u->avatar_color ?? '#008060',
                'status' => $p?->status ?? 'offline',
                'max_concurrent_chats' => $p?->max_concurrent_chats ?? 5,
                'active_chats_count' => $p?->active_chats_count ?? 0,
                'auto_accept' => (bool) ($p?->auto_accept ?? true),
                'notification_prefs' => $p?->notification_prefs ?? ['in_app' => true, 'browser' => true, 'sound' => true, 'email' => false],
            ];
        });

        $validSections = ['websites', 'general', 'appearance', 'hours', 'agents', 'routing', 'messages', 'notifications', 'security'];
        $requestedSection = strtolower(trim((string) $request->query('section', 'websites')));
        $activeSection = in_array($requestedSection, $validSections, true) ? $requestedSection : 'websites';

        return Inertia::render('LiveChat/Settings', [
            'websites' => $websites,
            'departments' => $departments,
            'agents' => $agents,
            'currentUserId' => $request->user()->id,
            'offlineMessages' => ChatOfflineMessage::query()->with('website:id,name')->latest('id')->limit(25)->get(),
            'appBaseUrl' => rtrim($request->getSchemeAndHttpHost(), '/'),
            'activeSection' => $activeSection,
        ]);
    }

    public function storeWebsite(Request $request): RedirectResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:160'],
            'url' => ['required', 'string', 'max:255'],
            'domain' => ['nullable', 'string', 'max:190'],
            'allowed_domains' => ['nullable'],
            'description' => ['nullable', 'string', 'max:1000'],
            'widget_name' => ['nullable', 'string', 'max:160'],
            'default_department_id' => ['nullable', 'integer', Rule::exists('chat_departments', 'id')->where('org_id', $org->id)],
            'assigned_team' => ['nullable', 'string', 'max:120'],
            'default_language' => ['nullable', 'string', 'max:12'],
            'timezone' => ['nullable', 'string', 'max:64'],
            'welcome_message' => ['nullable', 'string', 'max:500'],
            'primary_color' => ['nullable', 'string', 'max:24'],
        ]);

        $website = $this->liveChat->createWebsiteWithDefaults($org, $validated);

        return back()->with('success', "Website \"{$website->name}\" registered with widget key.");
    }

    public function updateWebsite(Request $request, ChatWebsite $website): RedirectResponse
    {
        $orgId = TenantContext::id();
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:160'],
            'url' => ['required', 'string', 'max:255'],
            'domain' => ['required', 'string', 'max:190'],
            'allowed_domains' => ['nullable'],
            'description' => ['nullable', 'string', 'max:1000'],
            'widget_name' => ['nullable', 'string', 'max:160'],
            'status' => ['required', 'in:active,disabled'],
            'default_department_id' => ['nullable', 'integer', Rule::exists('chat_departments', 'id')->where('org_id', $orgId)],
            'assigned_team' => ['nullable', 'string', 'max:120'],
            'default_language' => ['nullable', 'string', 'max:12'],
            'timezone' => ['nullable', 'string', 'max:64'],
            'welcome_message' => ['nullable', 'string', 'max:500'],
            'offline_message' => ['nullable', 'string', 'max:500'],
            'routing_mode' => ['nullable', 'in:round_robin,least_busy,availability,manual'],
            'allow_offline_assignment' => ['sometimes', 'boolean'],
            'ai_enabled' => ['sometimes', 'boolean'],
            'ai_bot_name' => ['nullable', 'string', 'max:100'],
            'ai_system_prompt' => ['nullable', 'string', 'max:4000'],
            'csat_enabled' => ['sometimes', 'boolean'],
            'require_consent' => ['sometimes', 'boolean'],
            'consent_text' => ['nullable', 'string', 'max:500'],
            'track_ip' => ['sometimes', 'boolean'],
            'track_page_views' => ['sometimes', 'boolean'],
            'retention_days' => ['nullable', 'integer', 'min:7', 'max:3650'],
            'allowed_file_types' => ['nullable'],
            'max_file_size_kb' => ['nullable', 'integer', 'min:256', 'max:25600'],
            'rate_limit_per_minute' => ['nullable', 'integer', 'min:5', 'max:200'],
            'captcha_enabled' => ['sometimes', 'boolean'],
        ]);

        $widgetSecurityKeys = ['allowed_file_types', 'max_file_size_kb', 'rate_limit_per_minute', 'captcha_enabled'];
        $websitePayload = array_diff_key($validated, array_flip($widgetSecurityKeys));

        $domain = $this->liveChat->extractCleanDomain($validated['domain']);
        $allowed = $this->liveChat->normalizeAllowedDomains($validated['allowed_domains'] ?? [$domain]);

        $website->update([
            ...$websitePayload,
            'domain' => $domain,
            'allowed_domains' => $allowed,
        ]);

        $widgetUpdates = array_intersect_key($validated, array_flip($widgetSecurityKeys));
        if ($widgetUpdates !== []) {
            if (array_key_exists('allowed_file_types', $widgetUpdates)) {
                $ft = $widgetUpdates['allowed_file_types'];
                if (is_string($ft)) {
                    $ft = array_values(array_filter(array_map(
                        fn ($ext) => ltrim(strtolower(trim($ext)), '.'),
                        explode(',', $ft)
                    )));
                }
                $widgetUpdates['allowed_file_types'] = $ft ?: ChatWidgetSetting::defaultAllowedFileTypes();
            }

            $existingWidget = ChatWidgetSetting::query()->where('website_id', $website->id)->first();
            if ($existingWidget) {
                $existingWidget->update($widgetUpdates);
            }
        }

        return back()->with('success', "Updated website \"{$website->name}\".");
    }

    public function updateWidgetSettings(Request $request, ChatWebsite $website): RedirectResponse
    {
        $validated = $request->validate([
            'primary_color' => ['required', 'string', 'max:24'],
            'secondary_color' => ['required', 'string', 'max:24'],
            'launcher_icon' => ['required', 'in:chat,message,support,sparkles'],
            'logo_url' => ['nullable', 'string', 'max:500'],
            'widget_title' => ['required', 'string', 'max:140'],
            'welcome_message' => ['required', 'string', 'max:500'],
            'returning_message' => ['nullable', 'string', 'max:500'],
            'waiting_message' => ['nullable', 'string', 'max:500'],
            'offline_greeting' => ['required', 'string', 'max:500'],
            'resolved_message' => ['nullable', 'string', 'max:500'],
            'agent_avatar_url' => ['nullable', 'string', 'max:500'],
            'position' => ['required', 'in:bottom_right,bottom_left'],
            'width' => ['required', 'integer', 'min:300', 'max:520'],
            'height' => ['required', 'integer', 'min:420', 'max:780'],
            'border_radius' => ['required', 'integer', 'min:0', 'max:32'],
            'font_family' => ['required', 'string', 'max:120'],
            'launcher_size' => ['required', 'integer', 'min:44', 'max:76'],
            'show_on_desktop' => ['required', 'boolean'],
            'show_on_mobile' => ['required', 'boolean'],
            'prechat_enabled' => ['required', 'boolean'],
            'prechat_fields' => ['nullable', 'array'],
            'offline_form_enabled' => ['required', 'boolean'],
            'sound_enabled' => ['required', 'boolean'],
            'browser_notifications' => ['required', 'boolean'],
            'allowed_file_types' => ['nullable'],
            'max_file_size_kb' => ['required', 'integer', 'min:256', 'max:25600'],
            'rate_limit_per_minute' => ['required', 'integer', 'min:5', 'max:200'],
            'captcha_enabled' => ['sometimes', 'boolean'],
        ]);

        $fileTypes = $validated['allowed_file_types'] ?? ChatWidgetSetting::defaultAllowedFileTypes();
        if (is_string($fileTypes)) {
            $fileTypes = array_values(array_filter(array_map(
                fn ($ext) => ltrim(strtolower(trim($ext)), '.'),
                explode(',', $fileTypes)
            )));
        }

        ChatWidgetSetting::query()->updateOrCreate(
            ['website_id' => $website->id],
            [
                'org_id' => $website->org_id,
                ...$validated,
                'allowed_file_types' => $fileTypes,
            ]
        );

        return back()->with('success', 'Widget appearance & behavior saved.');
    }

    public function updateBusinessHours(Request $request, ChatWebsite $website): RedirectResponse
    {
        $validated = $request->validate([
            'timezone' => ['required', 'string', 'max:64'],
            'is_enabled' => ['required', 'boolean'],
            'schedule' => ['required', 'array'],
            'holidays' => ['nullable', 'array'],
            'special_hours' => ['nullable', 'array'],
        ]);

        ChatBusinessHour::query()->updateOrCreate(
            ['org_id' => $website->org_id, 'website_id' => $website->id, 'department_id' => null],
            $validated
        );

        return back()->with('success', 'Business hours saved.');
    }

    public function verifyWebsiteConnection(Request $request, ChatWebsite $website): RedirectResponse|JsonResponse
    {
        $detectedScript = false;
        $verifiedDns = false;

        // 1. Check DNS TXT record for domain ownership verification
        try {
            $txtRecords = @dns_get_record($website->domain, DNS_TXT);
            if (is_array($txtRecords)) {
                foreach ($txtRecords as $r) {
                    if (($r['txt'] ?? '') === $website->verification_token) {
                        $verifiedDns = true;
                        break;
                    }
                }
            }
        } catch (\Throwable) {
        }

        // 2. Fetch target URL HTML to verify whether the embed snippet (public_key) is installed on the page
        try {
            if (! in_array($website->domain, ['localhost', '127.0.0.1'], true)) {
                $resp = Http::timeout(6)->get($website->url);
                if ($resp->successful() && str_contains($resp->body(), $website->public_key)) {
                    $detectedScript = true;
                }
            }
        } catch (\Throwable) {
        }

        // Also treat recent genuine widget ping (< 24h) as installed
        $recentPing = $website->last_ping_at && $website->last_ping_at->gte(now()->subHours(24));
        $installed = $detectedScript || $recentPing;

        $website->update([
            'is_verified' => $website->is_verified || $verifiedDns || $detectedScript || in_array($website->domain, ['localhost', '127.0.0.1'], true),
            'verified_at' => ($website->is_verified || $verifiedDns || $detectedScript) ? ($website->verified_at ?? now()) : null,
            'installation_status' => $installed ? 'active' : $website->installation_status,
        ]);

        $msg = $installed
            ? "Connection verified! Widget script is active on {$website->domain}."
            : "Widget script not detected on {$website->url} yet. Paste the snippet before </body> or open the Live Test Page to verify.";

        return $request->wantsJson()
            ? response()->json(['ok' => $installed, 'message' => $msg, 'website' => $website->fresh()])
            : back()->with($installed ? 'success' : 'error', $msg);
    }

    public function destroyWebsite(ChatWebsite $website): RedirectResponse
    {
        $name = $website->name;
        $website->delete();

        return back()->with('success', "Website \"{$name}\" removed.");
    }

    public function storeDepartment(Request $request): RedirectResponse
    {
        $orgId = TenantContext::id();
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:500'],
            'routing_mode' => ['required', 'in:round_robin,least_busy,availability,manual'],
            'allow_offline_assignment' => ['sometimes', 'boolean'],
            'agent_ids' => ['nullable', 'array'],
            'agent_ids.*' => ['integer', Rule::exists('organization_user', 'user_id')->where('org_id', $orgId)],
        ]);

        $dept = ChatDepartment::query()->create([
            'org_id' => $orgId,
            'name' => trim($validated['name']),
            'slug' => Str::slug($validated['name']).'-'.Str::lower(Str::random(3)),
            'description' => $validated['description'] ?? null,
            'routing_mode' => $validated['routing_mode'],
            'allow_offline_assignment' => (bool) ($validated['allow_offline_assignment'] ?? false),
            'is_active' => true,
        ]);

        foreach ($validated['agent_ids'] ?? [] as $uid) {
            DB::table('chat_agent_departments')->insertOrIgnore([
                'org_id' => $orgId,
                'department_id' => $dept->id,
                'user_id' => (int) $uid,
                'role' => 'agent',
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        return back()->with('success', "Department \"{$dept->name}\" created.");
    }

    public function updateDepartment(Request $request, ChatDepartment $department): RedirectResponse
    {
        $orgId = TenantContext::id();
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:500'],
            'routing_mode' => ['required', 'in:round_robin,least_busy,availability,manual'],
            'allow_offline_assignment' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
            'agent_ids' => ['nullable', 'array'],
            'agent_ids.*' => ['integer', Rule::exists('organization_user', 'user_id')->where('org_id', $orgId)],
        ]);

        $department->update([
            'name' => trim($validated['name']),
            'description' => $validated['description'] ?? null,
            'routing_mode' => $validated['routing_mode'],
            'allow_offline_assignment' => (bool) ($validated['allow_offline_assignment'] ?? false),
            'is_active' => (bool) ($validated['is_active'] ?? true),
        ]);

        if (array_key_exists('agent_ids', $validated)) {
            DB::table('chat_agent_departments')->where('department_id', $department->id)->delete();
            foreach ($validated['agent_ids'] ?? [] as $uid) {
                DB::table('chat_agent_departments')->insertOrIgnore([
                    'org_id' => $orgId,
                    'department_id' => $department->id,
                    'user_id' => (int) $uid,
                    'role' => 'agent',
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }
        }

        return back()->with('success', "Department \"{$department->name}\" updated.");
    }

    public function destroyDepartment(ChatDepartment $department): RedirectResponse
    {
        if ($department->is_default) {
            return back()->with('error', 'Cannot delete the default department.');
        }
        $department->delete();

        return back()->with('success', 'Department deleted.');
    }

    /**
     * Build full 3-column conversation detail payload (thread + visitor + journey + CRM matches).
     *
     * @return array<string, mixed>
     */
    private function buildConversationDetail(ChatConversation $conversation): array
    {
        if ($conversation->unread_for_agents > 0) {
            $conversation->update(['unread_for_agents' => 0]);
            ChatConversationMessage::query()
                ->where('conversation_id', $conversation->id)
                ->where('sender_type', 'visitor')
                ->whereNull('read_at')
                ->update(['delivery_status' => 'read', 'read_at' => now()]);

            if ($conversation->visitor) {
                $this->liveChat->broadcastToVisitor($conversation->visitor->visitor_token, 'messages.read', [
                    'conversation_id' => $conversation->id,
                ]);
            }
        }

        $conversation->load([
            'visitor',
            'website:id,name,domain,url,ai_enabled,ai_bot_name',
            'department:id,name',
            'assignedAgent:id,name,email,avatar_color',
            'contact.company',
            'company',
            'deal',
            'satisfactionRating',
        ]);

        $messages = ChatConversationMessage::query()
            ->with(['senderUser:id,name,avatar_color', 'attachments', 'replyTo'])
            ->where('conversation_id', $conversation->id)
            ->orderBy('id')
            ->limit(200)
            ->get()
            ->map(fn (ChatConversationMessage $m) => $this->liveChat->serializeMessage($m))
            ->values();

        $events = ChatConversationEvent::query()
            ->with('actorUser:id,name')
            ->where('conversation_id', $conversation->id)
            ->orderBy('id')
            ->limit(50)
            ->get();

        $visitor = $conversation->visitor;
        $journey = $visitor
            ? ChatVisitorPageView::query()
                ->where('visitor_id', $visitor->id)
                ->orderByDesc('id')
                ->limit(15)
                ->get(['id', 'url', 'page_title', 'viewed_at'])
            : [];

        $previousConversations = $visitor
            ? ChatConversation::query()
                ->where('visitor_id', $visitor->id)
                ->where('id', '!=', $conversation->id)
                ->latest('id')
                ->limit(5)
                ->get(['id', 'conversation_number', 'status', 'last_message_preview', 'created_at'])
            : [];

        $suggestedContacts = [];
        if ($visitor && ! $conversation->contact_id && $visitor->email) {
            $suggestedContacts = Contact::query()
                ->whereRaw('LOWER(email) = ?', [strtolower($visitor->email)])
                ->limit(3)
                ->get(['id', 'name', 'email', 'phone', 'is_lead', 'company_id']);
        }

        $relatedDeals = $conversation->contact_id
            ? Deal::query()->where('contact_id', $conversation->contact_id)->latest('id')->limit(5)->get(['id', 'title', 'value', 'stage'])
            : [];

        return [
            'summary' => $this->liveChat->serializeConversationSummary($conversation),
            'visitor_typing' => (bool) ($conversation->visitor_typing_at && $conversation->visitor_typing_at->gte(now()->subSeconds(6))),
            'visitor' => $visitor,
            'contact' => $conversation->contact,
            'company' => $conversation->company,
            'deal' => $conversation->deal,
            'related_deals' => $relatedDeals,
            'suggested_contacts' => $suggestedContacts,
            'satisfaction_rating' => $conversation->satisfactionRating,
            'messages' => $messages,
            'events' => $events,
            'journey' => $journey,
            'previous_conversations' => $previousConversations,
        ];
    }

    /**
     * @return array<string, mixed>|null
     */
    private function echoClientConfig(): ?array
    {
        $cfg = PlatformSetting::broadcastConfig(false);
        if (empty($cfg['enabled']) || empty($cfg['app_key'])) {
            return null;
        }

        return [
            'enabled' => true,
            'driver' => $cfg['driver'] ?? 'reverb',
            'key' => $cfg['app_key'],
            'host' => $cfg['host'] ?: '127.0.0.1',
            'port' => (int) ($cfg['port'] ?: 8080),
            'forceTLS' => (bool) ($cfg['force_tls'] ?? false),
            'cluster' => $cfg['cluster'] ?? 'mt1',
        ];
    }
}

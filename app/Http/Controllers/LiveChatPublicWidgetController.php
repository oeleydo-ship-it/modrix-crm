<?php

namespace App\Http\Controllers;

use App\Models\ChatAutomation;
use App\Models\ChatConversation;
use App\Models\ChatConversationMessage;
use App\Models\ChatDepartment;
use App\Models\ChatKbArticle;
use App\Models\ChatOfflineMessage;
use App\Models\ChatSatisfactionRating;
use App\Models\ChatVisitor;
use App\Models\ChatVisitorPageView;
use App\Models\ChatVisitorSession;
use App\Models\ChatWebsite;
use App\Models\ChatWidgetEvent;
use App\Models\ChatWidgetSetting;
use App\Models\Organization;
use App\Models\PlatformSetting;
use App\Services\LiveChatService;
use App\Services\NotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;

class LiveChatPublicWidgetController extends Controller
{
    public function __construct(
        private readonly LiveChatService $liveChat,
        private readonly NotificationService $notifications,
    ) {}

    public function options(): Response
    {
        return response('', 204, $this->corsHeaders());
    }

    public function widgetScript(Request $request): Response
    {
        $scriptPath = public_path('chat-widget.js');
        $js = is_file($scriptPath) ? (string) file_get_contents($scriptPath) : '// ModrixChat widget missing';

        return response($js, 200, array_merge($this->corsHeaders(), [
            'Content-Type' => 'application/javascript; charset=UTF-8',
            'Cache-Control' => 'public, max-age=60',
        ]));
    }

    /**
     * Standalone demo/test page for verifying widget installation quickly.
     */
    public function demoPage(Request $request): Response
    {
        $key = e((string) $request->query('key', ''));
        $baseUrl = rtrim($request->getSchemeAndHttpHost(), '/');

        $html = <<<HTML
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>ModrixCRM Live Chat – Live Test Page</title>
    <style>
        body { font-family: Inter, system-ui, -apple-system, sans-serif; margin: 0; background: #F8FAFC; color: #0F172A; }
        .hero { max-width: 760px; margin: 64px auto; padding: 40px; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; box-shadow: 0 4px 20px rgba(15, 23, 42, 0.04); }
        .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; background: #ECFDF5; color: #047857; font-size: 12px; font-weight: 600; }
        h1 { margin: 14px 0 8px; font-size: 26px; }
        p { color: #475569; line-height: 1.6; font-size: 14.5px; }
        .nav-links { display: flex; gap: 10px; margin-top: 22px; flex-wrap: wrap; }
        .nav-links a { padding: 8px 14px; border-radius: 8px; border: 1px solid #CBD5E1; color: #1E293B; text-decoration: none; font-size: 13px; font-weight: 500; background: #F8FAFC; }
        .nav-links a:hover { background: #F1F5F9; }
        code { background: #F1F5F9; padding: 2px 6px; border-radius: 4px; font-size: 12.5px; }
    </style>
</head>
<body>
    <div class="hero">
        <span class="badge">Live Widget Sandbox</span>
        <h1>Website Visitor Live Chat Test Page</h1>
        <p>Click the floating chat launcher in the bottom corner to start a live conversation with ModrixCRM agents. Navigate between simulated pages below to test live visitor journey tracking.</p>
        <p>Active Website Key: <code>{$key}</code></p>
        <div class="nav-links">
            <a href="?key={$key}&page=home">Homepage</a>
            <a href="?key={$key}&page=pricing">Pricing Page</a>
            <a href="?key={$key}&page=product">Product Features</a>
            <a href="?key={$key}&page=contact">Contact Us</a>
        </div>
    </div>
    <script>
        window.ModrixChatConfig = {
            websiteKey: "{$key}",
            apiBase: "{$baseUrl}"
        };
    </script>
    <script src="{$baseUrl}/chat-widget.js" async></script>
</body>
</html>
HTML;

        return response($html, 200, ['Content-Type' => 'text/html; charset=UTF-8']);
    }

    public function init(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'website_key' => ['required', 'string', 'max:80'],
            'visitor_token' => ['nullable', 'string', 'max:80'],
            'session_token' => ['nullable', 'string', 'max:80'],
            'page_url' => ['nullable', 'string', 'max:500'],
            'page_title' => ['nullable', 'string', 'max:255'],
            'referrer_url' => ['nullable', 'string', 'max:500'],
            'name' => ['nullable', 'string', 'max:160'],
            'email' => ['nullable', 'email', 'max:190'],
        ]);

        $website = ChatWebsite::withoutGlobalScopes()
            ->where('public_key', $validated['website_key'])
            ->first();

        if (! $website || $website->status !== 'active') {
            return $this->corsJson(['ok' => false, 'error' => 'Widget is inactive or invalid website key.'], 404);
        }

        $originHost = $this->resolveOriginHost($request, $validated['page_url'] ?? null);
        if (! $website->allowsDomain($originHost)) {
            ChatWidgetEvent::withoutGlobalScopes()->create([
                'org_id' => $website->org_id,
                'website_id' => $website->id,
                'event_type' => 'blocked_domain',
                'page_url' => $validated['page_url'] ?? null,
                'origin_domain' => $originHost,
            ]);

            return $this->corsJson([
                'ok' => false,
                'error' => "Origin domain '{$originHost}' is not authorized for this widget.",
            ], 403);
        }

        // Mark widget installed & active upon genuine initialization
        $website->update([
            'installation_status' => 'active',
            'last_ping_at' => now(),
        ]);

        $settings = ChatWidgetSetting::withoutGlobalScopes()
            ->where('website_id', $website->id)
            ->first();

        $visitorToken = ! empty($validated['visitor_token']) && strlen($validated['visitor_token']) >= 16
            ? $validated['visitor_token']
            : 'vis_'.Str::random(40);

        $uaInfo = $this->parseUserAgent((string) $request->userAgent());
        $ip = $website->track_ip ? $request->ip() : null;

        $visitor = ChatVisitor::withoutGlobalScopes()
            ->where('website_id', $website->id)
            ->where('visitor_token', $visitorToken)
            ->first();

        $isNewSession = empty($validated['session_token']);
        if (! $visitor) {
            $visitor = ChatVisitor::withoutGlobalScopes()->create([
                'org_id' => $website->org_id,
                'website_id' => $website->id,
                'visitor_token' => $visitorToken,
                'name' => $validated['name'] ?? null,
                'email' => $validated['email'] ?? null,
                'ip_address' => $ip,
                'browser' => $uaInfo['browser'],
                'os' => $uaInfo['os'],
                'device_type' => $uaInfo['device'],
                'current_url' => $validated['page_url'] ?? null,
                'current_page_title' => $validated['page_title'] ?? null,
                'landing_url' => $validated['page_url'] ?? null,
                'referrer_url' => $validated['referrer_url'] ?? null,
                'first_seen_at' => now(),
                'last_seen_at' => now(),
                'last_activity_at' => now(),
                'total_visits' => 1,
                'is_online' => true,
            ]);
        } else {
            $shouldIncrementVisit = $isNewSession && (! $visitor->last_seen_at || $visitor->last_seen_at->lt(now()->subMinutes(20)));
            $visitor->update([
                'name' => $visitor->name ?: ($validated['name'] ?? null),
                'email' => $visitor->email ?: ($validated['email'] ?? null),
                'ip_address' => $ip ?: $visitor->ip_address,
                'browser' => $uaInfo['browser'],
                'os' => $uaInfo['os'],
                'device_type' => $uaInfo['device'],
                'current_url' => $validated['page_url'] ?? $visitor->current_url,
                'current_page_title' => $validated['page_title'] ?? $visitor->current_page_title,
                'last_seen_at' => now(),
                'last_activity_at' => now(),
                'total_visits' => $shouldIncrementVisit ? ($visitor->total_visits + 1) : $visitor->total_visits,
                'is_online' => true,
            ]);
        }

        $session = null;
        if (! empty($validated['session_token'])) {
            $session = ChatVisitorSession::withoutGlobalScopes()
                ->where('website_id', $website->id)
                ->where('session_token', $validated['session_token'])
                ->first();
        }
        if (! $session) {
            $session = ChatVisitorSession::withoutGlobalScopes()->create([
                'org_id' => $website->org_id,
                'website_id' => $website->id,
                'visitor_id' => $visitor->id,
                'session_token' => 'ses_'.Str::random(40),
                'ip_address' => $ip,
                'user_agent' => Str::limit((string) $request->userAgent(), 480, ''),
                'landing_url' => $validated['page_url'] ?? null,
                'referrer_url' => $validated['referrer_url'] ?? null,
                'page_views_count' => 1,
                'started_at' => now(),
                'last_ping_at' => now(),
            ]);
        } else {
            $session->update(['last_ping_at' => now()]);
        }

        if ($website->track_page_views && ! empty($validated['page_url'])) {
            ChatVisitorPageView::withoutGlobalScopes()->create([
                'org_id' => $website->org_id,
                'website_id' => $website->id,
                'visitor_id' => $visitor->id,
                'session_id' => $session->id,
                'url' => $validated['page_url'],
                'page_title' => $validated['page_title'] ?? null,
                'referrer_url' => $validated['referrer_url'] ?? null,
                'viewed_at' => now(),
            ]);
        }

        $online = $this->liveChat->isSupportOnline($website);

        $conversation = ChatConversation::withoutGlobalScopes()
            ->where('website_id', $website->id)
            ->where('visitor_id', $visitor->id)
            ->whereNotIn('status', ['closed'])
            ->latest('id')
            ->first();

        $messages = [];
        if ($conversation) {
            $messages = ChatConversationMessage::withoutGlobalScopes()
                ->with(['senderUser:id,name,avatar_color', 'attachments'])
                ->where('conversation_id', $conversation->id)
                ->where('is_internal_note', false)
                ->orderBy('id')
                ->limit(100)
                ->get()
                ->map(fn (ChatConversationMessage $m) => $this->liveChat->serializeMessage($m))
                ->values()
                ->all();
        }

        $departments = ChatDepartment::withoutGlobalScopes()
            ->where('org_id', $website->org_id)
            ->where('is_active', true)
            ->orderByDesc('is_default')
            ->orderBy('name')
            ->get(['id', 'name', 'description']);

        $kbArticles = ChatKbArticle::withoutGlobalScopes()
            ->where('org_id', $website->org_id)
            ->where('status', 'published')
            ->where('is_public', true)
            ->where(function ($q) use ($website) {
                $q->whereNull('website_id')->orWhere('website_id', $website->id);
            })
            ->orderByDesc('helpful_count')
            ->orderByDesc('id')
            ->limit(30)
            ->get(['id', 'title', 'category', 'summary', 'content', 'source_url']);

        // Evaluate greeting automations for widget
        $proactiveGreeting = $visitor->total_visits > 1
            ? ($settings?->returning_message ?: $website->welcome_message)
            : ($settings?->welcome_message ?: $website->welcome_message);

        $broadcastCfg = PlatformSetting::broadcastConfig(false);

        $this->liveChat->broadcastToAgents($website->org_id, 'visitor.updated', [
            'visitor_id' => $visitor->id,
            'name' => $visitor->displayName(),
            'current_url' => $visitor->current_url,
            'is_online' => true,
        ]);

        return $this->corsJson([
            'ok' => true,
            'visitor_token' => $visitor->visitor_token,
            'session_token' => $session->session_token,
            'visitor' => [
                'id' => $visitor->id,
                'name' => $visitor->name,
                'email' => $visitor->email,
                'phone' => $visitor->phone,
                'company_name' => $visitor->company_name,
                'consent_given' => (bool) $visitor->consent_given,
                'total_visits' => $visitor->total_visits,
            ],
            'online' => $online,
            'website' => [
                'name' => $website->name,
                'widget_name' => $website->widget_name ?: $website->name,
                'ai_enabled' => (bool) $website->ai_enabled,
                'ai_bot_name' => $website->ai_bot_name,
                'csat_enabled' => (bool) $website->csat_enabled,
                'require_consent' => (bool) $website->require_consent,
                'consent_text' => $website->consent_text,
            ],
            'appearance' => [
                'primary_color' => $settings?->primary_color ?? '#008060',
                'secondary_color' => $settings?->secondary_color ?? '#0F172A',
                'launcher_icon' => $settings?->launcher_icon ?? 'chat',
                'logo_url' => $settings?->logo_url,
                'widget_title' => $settings?->widget_title ?? ($website->widget_name ?: $website->name),
                'welcome_message' => $proactiveGreeting ?: 'Hello! How can we help you today?',
                'waiting_message' => $settings?->waiting_message ?? 'An available agent will be with you shortly.',
                'offline_greeting' => $settings?->offline_greeting ?? 'Our team is currently offline. Leave us a message and we will get back to you.',
                'resolved_message' => $settings?->resolved_message ?? 'Thank you for contacting us!',
                'agent_avatar_url' => $settings?->agent_avatar_url,
                'position' => $settings?->position ?? 'bottom_right',
                'width' => $settings?->width ?? 380,
                'height' => $settings?->height ?? 580,
                'border_radius' => $settings?->border_radius ?? 16,
                'font_family' => $settings?->font_family ?? 'Inter, system-ui, sans-serif',
                'launcher_size' => $settings?->launcher_size ?? 56,
                'show_on_desktop' => (bool) ($settings?->show_on_desktop ?? true),
                'show_on_mobile' => (bool) ($settings?->show_on_mobile ?? true),
                'prechat_enabled' => (bool) ($settings?->prechat_enabled ?? false),
                'prechat_fields' => $settings?->prechat_fields ?: ChatWidgetSetting::defaultPrechatFields(),
                'offline_form_enabled' => (bool) ($settings?->offline_form_enabled ?? true),
                'sound_enabled' => (bool) ($settings?->sound_enabled ?? true),
                'browser_notifications' => (bool) ($settings?->browser_notifications ?? true),
                'allowed_file_types' => $settings?->allowed_file_types ?: ChatWidgetSetting::defaultAllowedFileTypes(),
                'max_file_size_kb' => $settings?->max_file_size_kb ?? 5120,
            ],
            'departments' => $departments,
            'kb_articles' => $kbArticles,
            'conversation' => $conversation ? [
                'id' => $conversation->id,
                'number' => $conversation->conversation_number,
                'status' => $conversation->status,
                'ai_active' => (bool) $conversation->ai_active,
                'unread_for_visitor' => (int) $conversation->unread_for_visitor,
                'agent_typing' => (bool) ($conversation->agent_typing_at && $conversation->agent_typing_at->gte(now()->subSeconds(6))),
                'has_rating' => $conversation->satisfactionRating()->exists(),
            ] : null,
            'messages' => $messages,
            'realtime' => ! empty($broadcastCfg['enabled']) && ! empty($broadcastCfg['app_key']) ? [
                'enabled' => true,
                'key' => $broadcastCfg['app_key'],
                'ws_host' => $broadcastCfg['host'] ?: '127.0.0.1',
                'ws_port' => (int) ($broadcastCfg['port'] ?: 8080),
                'force_tls' => (bool) ($broadcastCfg['force_tls'] ?? false),
                'channel' => "livechat.visitor.{$visitor->visitor_token}",
            ] : ['enabled' => false],
        ]);
    }

    public function poll(Request $request): JsonResponse
    {
        [$website, $visitor, $err] = $this->resolveWidgetVisitor($request);
        if ($err) {
            return $err;
        }

        $afterId = (int) $request->query('after_id', 0);
        $pageUrl = $request->query('page_url');
        $pageTitle = $request->query('page_title');

        $updates = [
            'last_seen_at' => now(),
            'last_activity_at' => now(),
            'is_online' => true,
        ];
        if (is_string($pageUrl) && $pageUrl !== '' && $pageUrl !== $visitor->current_url) {
            $updates['current_url'] = Str::limit($pageUrl, 490, '');
            $updates['current_page_title'] = is_string($pageTitle) ? Str::limit($pageTitle, 250, '') : null;

            if ($website->track_page_views) {
                ChatVisitorPageView::withoutGlobalScopes()->create([
                    'org_id' => $website->org_id,
                    'website_id' => $website->id,
                    'visitor_id' => $visitor->id,
                    'url' => $updates['current_url'],
                    'page_title' => $updates['current_page_title'],
                    'viewed_at' => now(),
                ]);
            }

            $this->liveChat->broadcastToAgents($website->org_id, 'visitor.updated', [
                'visitor_id' => $visitor->id,
                'current_url' => $updates['current_url'],
                'current_page_title' => $updates['current_page_title'],
                'is_online' => true,
            ]);
        }
        $visitor->update($updates);

        $conversation = ChatConversation::withoutGlobalScopes()
            ->where('website_id', $website->id)
            ->where('visitor_id', $visitor->id)
            ->whereNotIn('status', ['closed'])
            ->latest('id')
            ->first();

        $messages = [];
        if ($conversation) {
            if (isset($updates['current_url'])) {
                $conversation->update(['current_page_url' => $updates['current_url']]);
            }

            $messages = ChatConversationMessage::withoutGlobalScopes()
                ->with(['senderUser:id,name,avatar_color', 'attachments'])
                ->where('conversation_id', $conversation->id)
                ->where('is_internal_note', false)
                ->when($afterId > 0, fn ($q) => $q->where('id', '>', $afterId))
                ->orderBy('id')
                ->limit(60)
                ->get()
                ->map(fn (ChatConversationMessage $m) => $this->liveChat->serializeMessage($m))
                ->values()
                ->all();
        }

        return $this->corsJson([
            'ok' => true,
            'online' => $this->liveChat->isSupportOnline($website, $conversation?->department_id),
            'conversation' => $conversation ? [
                'id' => $conversation->id,
                'number' => $conversation->conversation_number,
                'status' => $conversation->status,
                'ai_active' => (bool) $conversation->ai_active,
                'unread_for_visitor' => (int) $conversation->unread_for_visitor,
                'agent_typing' => (bool) ($conversation->agent_typing_at && $conversation->agent_typing_at->gte(now()->subSeconds(6))),
                'has_rating' => $conversation->satisfactionRating()->exists(),
            ] : null,
            'messages' => $messages,
        ]);
    }

    public function identify(Request $request): JsonResponse
    {
        [$website, $visitor, $err] = $this->resolveWidgetVisitor($request);
        if ($err) {
            return $err;
        }

        $validated = $request->validate([
            'name' => ['nullable', 'string', 'max:160'],
            'email' => ['nullable', 'email', 'max:190'],
            'phone' => ['nullable', 'string', 'max:50'],
            'company_name' => ['nullable', 'string', 'max:190'],
            'consent_given' => ['nullable', 'boolean'],
        ]);

        $visitor->update([
            'name' => ! empty($validated['name']) ? trim($validated['name']) : $visitor->name,
            'email' => ! empty($validated['email']) ? strtolower(trim($validated['email'])) : $visitor->email,
            'phone' => ! empty($validated['phone']) ? trim($validated['phone']) : $visitor->phone,
            'company_name' => ! empty($validated['company_name']) ? trim($validated['company_name']) : $visitor->company_name,
            'consent_given' => array_key_exists('consent_given', $validated) ? (bool) $validated['consent_given'] : $visitor->consent_given,
            'consent_at' => ! empty($validated['consent_given']) ? ($visitor->consent_at ?? now()) : $visitor->consent_at,
            'last_activity_at' => now(),
        ]);

        $this->liveChat->broadcastToAgents($website->org_id, 'visitor.updated', [
            'visitor_id' => $visitor->id,
            'name' => $visitor->displayName(),
            'email' => $visitor->email,
        ]);

        return $this->corsJson([
            'ok' => true,
            'visitor' => [
                'id' => $visitor->id,
                'name' => $visitor->name,
                'email' => $visitor->email,
                'phone' => $visitor->phone,
                'company_name' => $visitor->company_name,
                'consent_given' => (bool) $visitor->consent_given,
            ],
        ]);
    }

    public function sendMessage(Request $request): JsonResponse
    {
        [$website, $visitor, $err] = $this->resolveWidgetVisitor($request);
        if ($err) {
            return $err;
        }

        $settings = ChatWidgetSetting::withoutGlobalScopes()->where('website_id', $website->id)->first();
        $maxPerMin = $settings?->rate_limit_per_minute ?: 30;
        $rateKey = "livechat:msg:{$website->id}:{$visitor->id}";

        if (! RateLimiter::attempt($rateKey, $maxPerMin, static fn () => true, 60)) {
            return $this->corsJson(['ok' => false, 'error' => 'Too many messages. Please wait a moment and try again.'], 429);
        }

        $validated = $request->validate([
            'body' => ['nullable', 'string', 'max:4000'],
            'client_msg_id' => ['nullable', 'string', 'max:64'],
            'department_id' => ['nullable', 'integer'],
            'name' => ['nullable', 'string', 'max:160'],
            'email' => ['nullable', 'email', 'max:190'],
            'phone' => ['nullable', 'string', 'max:50'],
            'page_url' => ['nullable', 'string', 'max:500'],
        ]);

        $files = $request->allFiles()['attachments'] ?? [];
        if ($files instanceof \Illuminate\Http\UploadedFile) {
            $files = [$files];
        }

        $body = trim((string) ($validated['body'] ?? ''));
        if ($body === '' && empty($files)) {
            return $this->corsJson(['ok' => false, 'error' => 'Message cannot be empty.'], 422);
        }

        if (! empty($validated['name']) || ! empty($validated['email']) || ! empty($validated['phone'])) {
            $visitor->update([
                'name' => ! empty($validated['name']) ? trim($validated['name']) : $visitor->name,
                'email' => ! empty($validated['email']) ? strtolower(trim($validated['email'])) : $visitor->email,
                'phone' => ! empty($validated['phone']) ? trim($validated['phone']) : $visitor->phone,
            ]);
        }

        $conversation = ChatConversation::withoutGlobalScopes()
            ->where('website_id', $website->id)
            ->where('visitor_id', $visitor->id)
            ->whereNotIn('status', ['closed'])
            ->latest('id')
            ->first();

        $isNewConversation = false;
        if (! $conversation) {
            $isNewConversation = true;
            $deptId = $validated['department_id'] ?? $website->default_department_id;
            $conversation = ChatConversation::withoutGlobalScopes()->create([
                'org_id' => $website->org_id,
                'website_id' => $website->id,
                'visitor_id' => $visitor->id,
                'contact_id' => $visitor->contact_id,
                'company_id' => $visitor->company_id,
                'department_id' => $deptId,
                'conversation_number' => $this->liveChat->nextConversationNumber($website->org_id),
                'subject' => Str::limit($body ?: 'Attachment message', 100),
                'status' => 'new',
                'priority' => 'normal',
                'channel_source' => 'widget',
                'ai_active' => (bool) $website->ai_enabled,
                'current_page_url' => $validated['page_url'] ?? $visitor->current_url,
                'first_message_at' => now(),
                'last_message_at' => now(),
                'last_message_preview' => Str::limit($body ?: '[Attachment]', 180),
                'unread_for_agents' => 1,
            ]);

            $this->liveChat->recordEvent($conversation, 'visitor', null, 'created', 'Visitor started live chat conversation');
        } elseif (in_array($conversation->status, ['resolved', 'snoozed'], true)) {
            $conversation->update([
                'status' => $conversation->assigned_agent_id ? 'open' : 'waiting',
                'resolved_at' => null,
                'snoozed_until' => null,
            ]);
            $this->liveChat->recordEvent($conversation, 'visitor', null, 'status_changed', 'Conversation reopened by visitor reply');
        }

        // Deduplicate retries by client_msg_id
        if (! empty($validated['client_msg_id'])) {
            $dup = ChatConversationMessage::withoutGlobalScopes()
                ->where('conversation_id', $conversation->id)
                ->where('client_msg_id', $validated['client_msg_id'])
                ->first();
            if ($dup) {
                return $this->corsJson([
                    'ok' => true,
                    'conversation_id' => $conversation->id,
                    'message' => $this->liveChat->serializeMessage($dup),
                    'ai_message' => null,
                ]);
            }
        }

        $msg = ChatConversationMessage::withoutGlobalScopes()->create([
            'org_id' => $website->org_id,
            'conversation_id' => $conversation->id,
            'sender_type' => 'visitor',
            'visitor_id' => $visitor->id,
            'client_msg_id' => $validated['client_msg_id'] ?? null,
            'body' => $body !== '' ? $body : null,
            'is_internal_note' => false,
            'delivery_status' => 'delivered',
        ]);

        try {
            $this->liveChat->storeAttachments($conversation, $msg, $files, 'visitor', $settings);
        } catch (\Illuminate\Validation\ValidationException $ve) {
            $msg->forceDelete();

            return $this->corsJson([
                'ok' => false,
                'error' => collect($ve->errors())->flatten()->first() ?: 'Invalid attachment.',
            ], 422);
        }

        $conversation->update([
            'last_message_at' => now(),
            'last_message_preview' => Str::limit($body !== '' ? $body : '[Attachment]', 180),
            'unread_for_agents' => $conversation->unread_for_agents + 1,
            'visitor_typing_at' => null,
        ]);

        if (! $conversation->assigned_agent_id && ! $conversation->ai_active) {
            $this->liveChat->autoAssignConversation($conversation);
        }

        $conversation->refresh();
        $serializedMsg = $this->liveChat->serializeMessage($msg);

        // Notify assigned agent or all org members on new conversation
        if ($conversation->assigned_agent_id) {
            $this->notifications->notify(
                $conversation->assigned_agent_id,
                'livechat.message',
                "New Live Chat message from {$visitor->displayName()}",
                Str::limit($body ?: 'Sent an attachment', 120),
                "/livechat/conversations?conversation={$conversation->id}",
                $website->org_id
            );
        } elseif ($isNewConversation) {
            $memberIds = Organization::find($website->org_id)?->users()->pluck('users.id')->all() ?? [];
            foreach ($memberIds as $uid) {
                $this->notifications->notify(
                    (int) $uid,
                    'livechat.new',
                    "New Live Chat ({$conversation->conversation_number}) on {$website->name}",
                    Str::limit($body ?: 'Sent an attachment', 120),
                    "/livechat/conversations?conversation={$conversation->id}",
                    $website->org_id
                );
            }
        }

        $this->liveChat->broadcastToAgents($website->org_id, $isNewConversation ? 'conversation.created' : 'message.created', [
            'conversation_id' => $conversation->id,
            'conversation' => $this->liveChat->serializeConversationSummary($conversation->load(['visitor', 'assignedAgent', 'department', 'website'])),
            'message' => $serializedMsg,
        ]);

        // Broadcast visitor message before AI turn so WebSocket subscribers receive visitor message ID prior to AI reply ID
        $this->liveChat->broadcastToVisitor($visitor->visitor_token, 'message.created', [
            'conversation_id' => $conversation->id,
            'message' => $serializedMsg,
        ]);

        $aiMsg = null;
        if ($conversation->ai_active && $body !== '') {
            $botReply = $this->liveChat->handleAiAssistantTurn($conversation, $body);
            if ($botReply) {
                $aiMsg = $this->liveChat->serializeMessage($botReply);
            }
        }

        return $this->corsJson([
            'ok' => true,
            'conversation_id' => $conversation->id,
            'conversation_number' => $conversation->conversation_number,
            'status' => $conversation->fresh()?->status ?? $conversation->status,
            'message' => $serializedMsg,
            'ai_message' => $aiMsg,
        ]);
    }

    public function typing(Request $request): JsonResponse
    {
        [$website, $visitor, $err] = $this->resolveWidgetVisitor($request);
        if ($err) {
            return $err;
        }

        $isTyping = $request->boolean('typing', true);
        $conversation = ChatConversation::withoutGlobalScopes()
            ->where('website_id', $website->id)
            ->where('visitor_id', $visitor->id)
            ->whereNotIn('status', ['closed'])
            ->latest('id')
            ->first();

        if ($conversation) {
            $conversation->update(['visitor_typing_at' => $isTyping ? now() : null]);
            $this->liveChat->broadcastToAgents($website->org_id, 'typing', [
                'conversation_id' => $conversation->id,
                'sender_type' => 'visitor',
                'typing' => $isTyping,
            ]);
        }

        return $this->corsJson(['ok' => true]);
    }

    public function markRead(Request $request): JsonResponse
    {
        [$website, $visitor, $err] = $this->resolveWidgetVisitor($request);
        if ($err) {
            return $err;
        }

        $conversation = ChatConversation::withoutGlobalScopes()
            ->where('website_id', $website->id)
            ->where('visitor_id', $visitor->id)
            ->whereNotIn('status', ['closed'])
            ->latest('id')
            ->first();

        if ($conversation && $conversation->unread_for_visitor > 0) {
            $conversation->update(['unread_for_visitor' => 0]);
            ChatConversationMessage::withoutGlobalScopes()
                ->where('conversation_id', $conversation->id)
                ->whereIn('sender_type', ['agent', 'bot'])
                ->whereNull('read_at')
                ->update(['delivery_status' => 'read', 'read_at' => now()]);

            $this->liveChat->broadcastToAgents($website->org_id, 'messages.read', [
                'conversation_id' => $conversation->id,
                'reader' => 'visitor',
            ]);
        }

        return $this->corsJson(['ok' => true]);
    }

    public function submitOffline(Request $request): JsonResponse
    {
        [$website, $visitor, $err] = $this->resolveWidgetVisitor($request);
        if ($err) {
            return $err;
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:160'],
            'email' => ['required', 'email', 'max:190'],
            'phone' => ['nullable', 'string', 'max:50'],
            'department_id' => ['nullable', 'integer'],
            'message' => ['required', 'string', 'max:4000'],
            'page_url' => ['nullable', 'string', 'max:500'],
        ]);

        $visitor->update([
            'name' => trim($validated['name']),
            'email' => strtolower(trim($validated['email'])),
            'phone' => ! empty($validated['phone']) ? trim($validated['phone']) : $visitor->phone,
        ]);

        $conversation = ChatConversation::withoutGlobalScopes()->create([
            'org_id' => $website->org_id,
            'website_id' => $website->id,
            'visitor_id' => $visitor->id,
            'department_id' => $validated['department_id'] ?? $website->default_department_id,
            'conversation_number' => $this->liveChat->nextConversationNumber($website->org_id),
            'subject' => 'Offline Inquiry: '.Str::limit($validated['message'], 80),
            'status' => 'waiting',
            'priority' => 'normal',
            'channel_source' => 'offline_form',
            'current_page_url' => $validated['page_url'] ?? $visitor->current_url,
            'first_message_at' => now(),
            'last_message_at' => now(),
            'last_message_preview' => Str::limit($validated['message'], 180),
            'unread_for_agents' => 1,
        ]);

        $msg = ChatConversationMessage::withoutGlobalScopes()->create([
            'org_id' => $website->org_id,
            'conversation_id' => $conversation->id,
            'sender_type' => 'visitor',
            'visitor_id' => $visitor->id,
            'body' => trim($validated['message']),
            'is_internal_note' => false,
            'delivery_status' => 'delivered',
            'metadata' => ['offline_form' => true],
        ]);

        $offline = ChatOfflineMessage::withoutGlobalScopes()->create([
            'org_id' => $website->org_id,
            'website_id' => $website->id,
            'visitor_id' => $visitor->id,
            'conversation_id' => $conversation->id,
            'department_id' => $conversation->department_id,
            'name' => trim($validated['name']),
            'email' => strtolower(trim($validated['email'])),
            'phone' => $validated['phone'] ?? null,
            'message' => trim($validated['message']),
            'page_url' => $validated['page_url'] ?? $visitor->current_url,
            'status' => 'new',
        ]);

        $this->liveChat->recordEvent($conversation, 'visitor', null, 'created', 'Submitted offline inquiry form');

        $memberIds = Organization::find($website->org_id)?->users()->pluck('users.id')->all() ?? [];
        foreach ($memberIds as $uid) {
            $this->notifications->notify(
                (int) $uid,
                'livechat.offline',
                "New Offline Inquiry from {$offline->name} ({$website->name})",
                Str::limit($offline->message, 120),
                "/livechat/conversations?conversation={$conversation->id}",
                $website->org_id
            );
        }

        $this->liveChat->broadcastToAgents($website->org_id, 'conversation.created', [
            'conversation_id' => $conversation->id,
            'conversation' => $this->liveChat->serializeConversationSummary($conversation->load(['visitor', 'website', 'department'])),
            'message' => $this->liveChat->serializeMessage($msg),
        ]);

        return $this->corsJson([
            'ok' => true,
            'conversation_id' => $conversation->id,
            'message' => 'Thank you! Your message has been received and our team will reply shortly.',
        ]);
    }

    public function requestHandover(Request $request): JsonResponse
    {
        [$website, $visitor, $err] = $this->resolveWidgetVisitor($request);
        if ($err) {
            return $err;
        }

        $conversation = ChatConversation::withoutGlobalScopes()
            ->where('website_id', $website->id)
            ->where('visitor_id', $visitor->id)
            ->whereNotIn('status', ['closed'])
            ->latest('id')
            ->first();

        if (! $conversation) {
            return $this->corsJson(['ok' => false, 'error' => 'No active conversation.'], 404);
        }

        $msg = $this->liveChat->triggerHumanHandover($conversation, 'Visitor clicked "Talk to a human agent".');

        return $this->corsJson([
            'ok' => true,
            'message' => $this->liveChat->serializeMessage($msg),
        ]);
    }

    public function submitCsat(Request $request): JsonResponse
    {
        [$website, $visitor, $err] = $this->resolveWidgetVisitor($request);
        if ($err) {
            return $err;
        }

        $validated = $request->validate([
            'conversation_id' => ['required', 'integer'],
            'rating' => ['required', 'integer', 'min:1', 'max:5'],
            'feedback' => ['nullable', 'string', 'max:2000'],
        ]);

        $conversation = ChatConversation::withoutGlobalScopes()
            ->where('website_id', $website->id)
            ->where('visitor_id', $visitor->id)
            ->find($validated['conversation_id']);

        if (! $conversation) {
            return $this->corsJson(['ok' => false, 'error' => 'Conversation not found.'], 404);
        }

        ChatSatisfactionRating::withoutGlobalScopes()->updateOrCreate(
            ['conversation_id' => $conversation->id],
            [
                'org_id' => $website->org_id,
                'website_id' => $website->id,
                'visitor_id' => $visitor->id,
                'agent_id' => $conversation->assigned_agent_id,
                'rating' => (int) $validated['rating'],
                'feedback' => $validated['feedback'] ?? null,
            ]
        );

        $this->liveChat->recordEvent($conversation, 'visitor', null, 'csat_submitted', "Visitor rated conversation {$validated['rating']}/5 stars");

        return $this->corsJson(['ok' => true]);
    }

    /**
     * @return array{0: ?ChatWebsite, 1: ?ChatVisitor, 2: ?JsonResponse}
     */
    private function resolveWidgetVisitor(Request $request): array
    {
        $websiteKey = (string) ($request->input('website_key') ?? $request->query('website_key', ''));
        $visitorToken = (string) ($request->input('visitor_token') ?? $request->header('X-Visitor-Token') ?? $request->query('visitor_token', ''));

        $website = ChatWebsite::withoutGlobalScopes()
            ->where('public_key', $websiteKey)
            ->first();

        if (! $website || $website->status !== 'active') {
            return [null, null, $this->corsJson(['ok' => false, 'error' => 'Invalid or disabled widget key.'], 404)];
        }

        $originHost = $this->resolveOriginHost($request, $request->input('page_url'));
        if (! $website->allowsDomain($originHost)) {
            return [null, null, $this->corsJson(['ok' => false, 'error' => 'Unauthorized website domain.'], 403)];
        }

        $visitor = ChatVisitor::withoutGlobalScopes()
            ->where('website_id', $website->id)
            ->where('visitor_token', $visitorToken)
            ->first();

        if (! $visitor) {
            return [null, null, $this->corsJson(['ok' => false, 'error' => 'Visitor session not initialized.'], 401)];
        }

        return [$website, $visitor, null];
    }

    private function resolveOriginHost(Request $request, mixed $pageUrl = null): ?string
    {
        $origin = (string) ($request->header('Origin') ?: $request->header('Referer') ?: '');
        if ($origin !== '') {
            $host = parse_url($origin, PHP_URL_HOST);
            if (is_string($host) && $host !== '') {
                return strtolower(preg_replace('/^www\./', '', $host) ?: $host);
            }
        }
        if (is_string($pageUrl) && str_contains($pageUrl, '://')) {
            $host = parse_url($pageUrl, PHP_URL_HOST);
            if (is_string($host) && $host !== '') {
                return strtolower(preg_replace('/^www\./', '', $host) ?: $host);
            }
        }

        return null;
    }

    /**
     * @return array{browser: string, os: string, device: string}
     */
    private function parseUserAgent(string $ua): array
    {
        $lower = strtolower($ua);
        $device = (str_contains($lower, 'ipad') || str_contains($lower, 'tablet'))
            ? 'tablet'
            : ((str_contains($lower, 'mobi') || str_contains($lower, 'android') || str_contains($lower, 'iphone')) ? 'mobile' : 'desktop');

        $browser = match (true) {
            str_contains($lower, 'edg/') => 'Edge',
            str_contains($lower, 'opr/') || str_contains($lower, 'opera') => 'Opera',
            str_contains($lower, 'chrome/') => 'Chrome',
            str_contains($lower, 'firefox/') => 'Firefox',
            str_contains($lower, 'safari/') => 'Safari',
            default => 'Browser',
        };

        $os = match (true) {
            str_contains($lower, 'windows') => 'Windows',
            str_contains($lower, 'mac os') || str_contains($lower, 'macintosh') => 'macOS',
            str_contains($lower, 'iphone') || str_contains($lower, 'ipad') => 'iOS',
            str_contains($lower, 'android') => 'Android',
            str_contains($lower, 'linux') => 'Linux',
            default => 'OS',
        };

        return ['browser' => $browser, 'os' => $os, 'device' => $device];
    }

    /**
     * @return array<string, string>
     */
    private function corsHeaders(): array
    {
        return [
            'Access-Control-Allow-Origin' => '*',
            'Access-Control-Allow-Methods' => 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers' => 'Content-Type, Accept, X-Visitor-Token, X-Session-Token',
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function corsJson(array $data, int $status = 200): JsonResponse
    {
        return response()->json($data, $status, $this->corsHeaders());
    }
}

<?php

namespace App\Http\Controllers;

use App\Mail\MarketingCampaignMail;
use App\Models\Contact;
use App\Models\ContactList;
use App\Models\EmailCampaign;
use App\Models\EmailCampaignRecipient;
use App\Models\EmailConnection;
use App\Models\EmailTemplate;
use App\Models\PlatformSetting;
use App\Models\Segment;
use App\Services\AiService;
use App\Services\AuditService;
use App\Services\EmailMarketingService;
use App\Support\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Throwable;

class EmailMarketingController extends Controller
{
    public function __construct(
        private readonly EmailMarketingService $marketing,
        private readonly AuditService $audit,
        private readonly AiService $ai,
    ) {}

    public function index(Request $request): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $initialTab = (string) $request->query('tab', 'campaigns');
        if ($request->routeIs('contact-lists.index')) {
            $initialTab = 'lists';
        }

        $campaigns = EmailCampaign::query()
            ->with([
                'contactList:id,name,color',
                'segment:id,name',
                'template:id,name',
                'emailConnection:id,name,email_address,provider',
                'creator:id,name,avatar_color',
            ])
            ->latest('id')
            ->get();

        $lists = ContactList::query()
            ->withCount(['contacts', 'subscribedContacts'])
            ->with([
                'contacts' => fn ($q) => $q
                    ->select('contacts.id', 'contacts.name', 'contacts.email', 'contacts.is_lead', 'contacts.lead_status', 'contacts.company_id', 'contacts.company_name', 'contacts.email_unsubscribed')
                    ->with('company:id,name')
                    ->orderBy('contacts.name'),
            ])
            ->orderBy('name')
            ->get();

        $audienceContacts = Contact::query()
            ->with(['company:id,name', 'contactLists:id,name,color'])
            ->orderBy('name')
            ->get([
                'id',
                'org_id',
                'company_id',
                'company_name',
                'name',
                'email',
                'is_lead',
                'lead_status',
                'email_unsubscribed',
                'last_contacted_at',
            ]);

        $templates = EmailTemplate::query()
            ->orderBy('name')
            ->get(['id', 'name', 'subject', 'body', 'category']);

        $segments = Segment::query()
            ->where('entity_type', 'contact')
            ->orderBy('name')
            ->get(['id', 'name', 'cached_count']);

        $emailConnections = EmailConnection::query()
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'name', 'email_address', 'provider', 'status', 'is_active']);

        $totalSent = (int) $campaigns->sum('sent_count');
        $totalOpened = (int) $campaigns->sum('opened_count');
        $openRate = $totalSent > 0 ? round(($totalOpened / $totalSent) * 100, 1) : 0.0;

        return Inertia::render('EmailMarketing/Index', [
            'campaigns' => $campaigns,
            'lists' => $lists,
            'audienceContacts' => $audienceContacts,
            'templates' => $templates,
            'segments' => $segments,
            'emailConnections' => $emailConnections,
            'initialTab' => in_array($initialTab, ['campaigns', 'lists', 'audience'], true) ? $initialTab : 'campaigns',
            'kpis' => [
                'totalCampaigns' => $campaigns->count(),
                'emailsSent' => $totalSent,
                'openRate' => $openRate,
                'listsCount' => $lists->count(),
                'subscribedAudience' => $audienceContacts
                    ->where('email_unsubscribed', false)
                    ->filter(fn ($c) => ! empty($c->email))
                    ->count(),
            ],
        ]);
    }

    public function createCampaign(Request $request): Response
    {
        return $this->renderCampaignStudio(
            campaign: null,
            preselectedListId: $request->integer('list_id') ?: null,
        );
    }

    public function editCampaign(EmailCampaign $campaign): Response
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId || $campaign->org_id !== $orgId, 404);

        return $this->renderCampaignStudio(campaign: $campaign);
    }

    private function renderCampaignStudio(?EmailCampaign $campaign = null, ?int $preselectedListId = null): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $lists = ContactList::query()
            ->withCount(['contacts', 'subscribedContacts'])
            ->orderBy('name')
            ->get(['id', 'name', 'color', 'audience_type']);

        $templates = EmailTemplate::query()
            ->orderBy('name')
            ->get(['id', 'name', 'subject', 'body', 'category']);

        $segments = Segment::query()
            ->where('entity_type', 'contact')
            ->orderBy('name')
            ->get(['id', 'name', 'cached_count']);

        $emailConnections = EmailConnection::query()
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'name', 'email_address', 'provider', 'status', 'is_active']);

        $subscribedBase = Contact::query()
            ->where('email_unsubscribed', false)
            ->whereNotNull('email')
            ->where('email', '!=', '');

        $audienceCounts = [
            'all_contacts' => (clone $subscribedBase)->where('is_lead', false)->count(),
            'all_leads' => (clone $subscribedBase)->where('is_lead', true)->count(),
            'all_contacts_and_leads' => (clone $subscribedBase)->count(),
        ];

        return Inertia::render('EmailMarketing/CampaignForm', [
            'campaign' => $campaign,
            'preselectedListId' => $preselectedListId,
            'lists' => $lists,
            'templates' => $templates,
            'segments' => $segments,
            'emailConnections' => $emailConnections,
            'audienceCounts' => $audienceCounts,
        ]);
    }

    public function showCampaign(EmailCampaign $campaign): JsonResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId || $campaign->org_id !== $orgId, 404);

        $campaign->load([
            'contactList:id,name,color',
            'segment:id,name',
            'emailConnection:id,name,email_address,provider',
            'recipients' => fn ($q) => $q->limit(250),
        ]);

        return response()->json([
            'campaign' => $campaign,
        ]);
    }

    public function storeCampaign(Request $request): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $this->validateCampaign($request, $orgId);
        $action = $this->resolveCampaignAction($request, $validated);

        $campaign = EmailCampaign::create(array_merge(
            [
                'org_id' => $orgId,
                'created_by' => $request->user()?->id,
            ],
            $this->campaignAttributesFromValidated($validated, $action)
        ));

        if ($action === 'send') {
            $manualIds = isset($validated['manual_contact_ids']) ? $validated['manual_contact_ids'] : null;
            $sent = $this->marketing->sendCampaign($campaign, $request->user(), $manualIds);

            return redirect()->route('email-marketing.index')->with(
                'success',
                "Campaign \"{$sent->name}\" sent to {$sent->sent_count} recipient(s)."
            );
        }

        $this->audit->record('email_campaign.created', 'email_campaign', $campaign->id, [
            'name' => $campaign->name,
            'audience_filter' => $campaign->audience_filter,
            'status' => $campaign->status,
        ]);

        $msg = $action === 'schedule'
            ? "Campaign \"{$campaign->name}\" scheduled."
            : "Campaign \"{$campaign->name}\" saved.";

        return redirect()->route('email-marketing.index')->with('success', $msg);
    }

    public function updateCampaign(Request $request, EmailCampaign $campaign): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId || $campaign->org_id !== $orgId, 404);

        if ($campaign->status === 'sent') {
            return redirect()->back()->with('error', 'Sent campaigns cannot be edited. Duplicate it to send again.');
        }

        $validated = $this->validateCampaign($request, $orgId);
        $action = $this->resolveCampaignAction($request, $validated);

        $campaign->update($this->campaignAttributesFromValidated($validated, $action, $campaign));

        if ($action === 'send') {
            $manualIds = isset($validated['manual_contact_ids']) ? $validated['manual_contact_ids'] : null;
            $sent = $this->marketing->sendCampaign($campaign, $request->user(), $manualIds);

            return redirect()->route('email-marketing.index')->with(
                'success',
                "Campaign \"{$sent->name}\" sent to {$sent->sent_count} recipient(s)."
            );
        }

        $msg = $action === 'schedule'
            ? "Campaign \"{$campaign->name}\" scheduled."
            : "Campaign \"{$campaign->name}\" updated.";

        return redirect()->route('email-marketing.index')->with('success', $msg);
    }

    public function sendCampaign(Request $request, EmailCampaign $campaign): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId || $campaign->org_id !== $orgId, 404);

        $manualIds = $request->input('manual_contact_ids');
        $sent = $this->marketing->sendCampaign(
            $campaign,
            $request->user(),
            is_array($manualIds) ? array_map('intval', $manualIds) : null
        );

        return redirect()->back()->with(
            'success',
            "Campaign \"{$sent->name}\" delivered to {$sent->sent_count} recipient(s)".($sent->failed_count > 0 ? " ({$sent->failed_count} failed)." : '.')
        );
    }

    public function duplicateCampaign(Request $request, EmailCampaign $campaign): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId || $campaign->org_id !== $orgId, 404);

        $copy = EmailCampaign::create([
            'org_id' => $orgId,
            'name' => $campaign->name.' (Copy)',
            'subject' => $campaign->subject,
            'preview_text' => $campaign->preview_text,
            'body' => $campaign->body,
            'from_name' => $campaign->from_name,
            'from_email' => $campaign->from_email,
            'reply_to' => $campaign->reply_to,
            'email_connection_id' => $campaign->email_connection_id,
            'email_template_id' => $campaign->email_template_id,
            'contact_list_id' => $campaign->contact_list_id,
            'segment_id' => $campaign->segment_id,
            'audience_filter' => $campaign->audience_filter,
            'track_opens' => $campaign->track_opens,
            'track_clicks' => $campaign->track_clicks,
            'include_unsubscribe' => $campaign->include_unsubscribe,
            'send_as_html' => $campaign->send_as_html,
            'utm_source' => $campaign->utm_source,
            'utm_medium' => $campaign->utm_medium,
            'utm_campaign' => $campaign->utm_campaign,
            'ai_message_type' => $campaign->ai_message_type,
            'ai_tone' => $campaign->ai_tone,
            'ai_prompt' => $campaign->ai_prompt,
            'status' => 'draft',
            'created_by' => $request->user()?->id,
        ]);

        return redirect()->back()->with('success', "Duplicated campaign as \"{$copy->name}\".");
    }

    public function destroyCampaign(EmailCampaign $campaign): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId || $campaign->org_id !== $orgId, 404);

        $name = $campaign->name;
        $campaign->delete();

        return redirect()->back()->with('success', "Deleted campaign \"{$name}\".");
    }

    /**
     * Quick marketing send wired directly from Contacts & Leads pages.
     */
    public function quickSend(Request $request): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $request->validate([
            'campaign_name' => ['nullable', 'string', 'max:255'],
            'subject' => ['required', 'string', 'max:255'],
            'body' => ['required', 'string'],
            'email_template_id' => [
                'nullable',
                'integer',
                Rule::exists('email_templates', 'id')->where('org_id', $orgId),
            ],
            'contact_list_id' => [
                'nullable',
                'integer',
                Rule::exists('contact_lists', 'id')->where('org_id', $orgId),
            ],
            'contact_ids' => ['nullable', 'array'],
            'contact_ids.*' => ['integer', Rule::exists('contacts', 'id')->where('org_id', $orgId)],
        ]);

        $contactIds = array_values(array_unique(array_map('intval', $validated['contact_ids'] ?? [])));
        $listId = $validated['contact_list_id'] ?? null;

        if (empty($contactIds) && ! $listId) {
            return redirect()->back()->with('error', 'Select at least one contact/lead or a contact group.');
        }

        $campaign = EmailCampaign::create([
            'org_id' => $orgId,
            'name' => trim((string) ($validated['campaign_name'] ?? '')) ?: 'Quick Campaign: '.mb_substr(trim($validated['subject']), 0, 60),
            'subject' => trim($validated['subject']),
            'body' => $validated['body'],
            'email_template_id' => $validated['email_template_id'] ?? null,
            'contact_list_id' => $listId,
            'audience_filter' => $listId && empty($contactIds) ? 'list' : 'manual',
            'status' => 'draft',
            'created_by' => $request->user()?->id,
        ]);

        $sent = $this->marketing->sendCampaign(
            $campaign,
            $request->user(),
            ! empty($contactIds) ? $contactIds : null
        );

        return redirect()->back()->with(
            'success',
            "Marketing email sent to {$sent->sent_count} recipient(s)".($sent->total_recipients === 0 ? ' (no subscribed recipients with valid emails found).' : '.')
        );
    }

    public function aiGenerate(Request $request): JsonResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $validated = $request->validate([
            'message_type' => ['nullable', 'string', 'max:60'],
            'tone' => ['nullable', 'string', 'max:40'],
            'length' => ['nullable', 'string', Rule::in(['short', 'medium', 'long', 'detailed'])],
            'prompt' => ['nullable', 'string', 'max:4000'],
            'audience_summary' => ['nullable', 'string', 'max:500'],
        ]);

        return response()->json($this->ai->generateEmailCampaign($org, $validated));
    }

    public function testSend(Request $request): JsonResponse|RedirectResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $validated = $request->validate([
            'test_email' => ['required', 'email', 'max:255'],
            'subject' => ['required', 'string', 'max:255'],
            'body' => ['required', 'string'],
            'preview_text' => ['nullable', 'string', 'max:255'],
            'from_name' => ['nullable', 'string', 'max:120'],
            'reply_to' => ['nullable', 'email', 'max:255'],
        ]);

        $sender = $request->user();
        $replacements = [
            'contact.name' => 'Alex Rivera',
            'company.name' => 'Acme Corp',
            'sender.name' => $sender?->name ?: 'Alex Morgan',
            'user.name' => $sender?->name ?: 'Alex Morgan',
            'workspace.name' => $org->name,
            'organization.name' => $org->name,
            'deal.title' => 'Enterprise Expansion',
        ];

        $render = static function (string $text) use ($replacements): string {
            return (string) preg_replace_callback(
                '/\{\{\s*(contact\.name|company\.name|sender\.name|user\.name|workspace\.name|organization\.name|deal\.title)\s*\}\}/i',
                static fn (array $matches) => $replacements[strtolower($matches[1])] ?? '',
                $text
            );
        };

        $renderedSubject = '[Test] '.$render(trim($validated['subject']));
        $renderedBody = $render($validated['body']);
        $previewText = isset($validated['preview_text']) ? trim((string) $validated['preview_text']) ?: null : null;
        $fromName = isset($validated['from_name']) ? trim((string) $validated['from_name']) ?: $org->name : $org->name;
        $replyTo = isset($validated['reply_to']) ? trim((string) $validated['reply_to']) ?: $sender?->email : $sender?->email;

        try {
            PlatformSetting::applyRuntimeConfig();

            Mail::to($validated['test_email'])->send(
                new MarketingCampaignMail(
                    emailSubject: $renderedSubject,
                    emailBody: $renderedBody,
                    organizationName: $org->name,
                    previewText: $previewText,
                    fromName: $fromName,
                    replyToEmail: $replyTo,
                    trackingPixelUrl: null,
                    unsubscribeUrl: null,
                )
            );
        } catch (Throwable $e) {
            if ($request->expectsJson() && ! $request->header('X-Inertia')) {
                return response()->json([
                    'ok' => false,
                    'message' => 'Failed to send test email: '.$e->getMessage(),
                ], 422);
            }

            return redirect()->back()->with('error', 'Failed to send test email: '.$e->getMessage());
        }

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'ok' => true,
                'message' => "Test email sent to {$validated['test_email']}.",
            ]);
        }

        return redirect()->back()->with('success', "Test email sent to {$validated['test_email']}.");
    }

    public function trackOpen(string $trackingToken): HttpResponse
    {
        $recipient = EmailCampaignRecipient::withoutGlobalScopes()
            ->where('tracking_token', $trackingToken)
            ->first();

        if ($recipient && $recipient->opened_at === null) {
            $recipient->forceFill(['opened_at' => now()])->save();
            EmailCampaign::withoutGlobalScopes()
                ->where('id', $recipient->email_campaign_id)
                ->increment('opened_count');
        }

        $gif = base64_decode('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7');

        return response($gif, 200, [
            'Content-Type' => 'image/gif',
            'Cache-Control' => 'no-store, no-cache, must-revalidate, max-age=0',
        ]);
    }

    public function trackClick(Request $request, string $trackingToken): RedirectResponse
    {
        $targetUrl = trim((string) $request->query('url', ''));
        $parts = $targetUrl !== '' ? parse_url($targetUrl) : false;
        $scheme = is_array($parts) ? strtolower((string) ($parts['scheme'] ?? '')) : '';

        if (! $parts || ! in_array($scheme, ['http', 'https'], true) || empty($parts['host'])) {
            abort(400, 'Invalid redirect URL.');
        }

        $recipient = EmailCampaignRecipient::withoutGlobalScopes()
            ->where('tracking_token', $trackingToken)
            ->first();

        if ($recipient && $recipient->clicked_at === null) {
            $recipient->forceFill(['clicked_at' => now()])->save();
            EmailCampaign::withoutGlobalScopes()
                ->where('id', $recipient->email_campaign_id)
                ->increment('clicked_count');
        }

        return redirect()->away($targetUrl);
    }

    public function unsubscribe(string $trackingToken): HttpResponse
    {
        $recipient = EmailCampaignRecipient::withoutGlobalScopes()
            ->where('tracking_token', $trackingToken)
            ->firstOrFail();

        $recipient->forceFill(['status' => 'unsubscribed'])->save();

        if ($recipient->contact_id) {
            Contact::withoutGlobalScopes()
                ->where('id', $recipient->contact_id)
                ->update([
                    'email_unsubscribed' => true,
                    'email_unsubscribed_at' => now(),
                ]);
        }

        $email = e($recipient->recipient_email);

        return response(
            "<!DOCTYPE html><html><body style=\"font-family:sans-serif;background:#f3f4f6;padding:48px;text-align:center;\"><div style=\"max-width:460px;margin:0 auto;background:#fff;padding:32px;border-radius:12px;border:1px solid #e5e7eb;\"><h2 style=\"margin:0 0 8px;color:#111827;\">You are unsubscribed</h2><p style=\"color:#4b5563;font-size:14px;\">{$email} has been removed from future marketing emails.</p></div></body></html>",
            200,
            ['Content-Type' => 'text/html; charset=utf-8']
        );
    }

    /**
     * @return array<string, mixed>
     */
    private function validateCampaign(Request $request, int $orgId): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'subject' => ['required', 'string', 'max:255'],
            'preview_text' => ['nullable', 'string', 'max:255'],
            'body' => ['required', 'string'],
            'from_name' => ['nullable', 'string', 'max:120'],
            'from_email' => ['nullable', 'email', 'max:190'],
            'reply_to' => ['nullable', 'email', 'max:255'],
            'email_connection_id' => [
                'nullable',
                'integer',
                Rule::exists('email_connections', 'id')->where('org_id', $orgId),
            ],
            'email_template_id' => [
                'nullable',
                'integer',
                Rule::exists('email_templates', 'id')->where('org_id', $orgId),
            ],
            'contact_list_id' => [
                'nullable',
                'integer',
                Rule::exists('contact_lists', 'id')->where('org_id', $orgId),
            ],
            'segment_id' => [
                'nullable',
                'integer',
                Rule::exists('segments', 'id')->where('org_id', $orgId),
            ],
            'audience_filter' => ['required', Rule::in(EmailCampaign::AUDIENCE_FILTERS)],
            'track_opens' => ['nullable', 'boolean'],
            'track_clicks' => ['nullable', 'boolean'],
            'include_unsubscribe' => ['nullable', 'boolean'],
            'send_as_html' => ['nullable', 'boolean'],
            'utm_source' => ['nullable', 'string', 'max:80'],
            'utm_medium' => ['nullable', 'string', 'max:80'],
            'utm_campaign' => ['nullable', 'string', 'max:120'],
            'ai_message_type' => ['nullable', 'string', 'max:60'],
            'ai_tone' => ['nullable', 'string', 'max:40'],
            'ai_prompt' => ['nullable', 'string', 'max:4000'],
            'action' => ['nullable', Rule::in(['draft', 'send', 'schedule'])],
            'scheduled_at' => ['nullable', 'date', Rule::requiredIf(fn () => $request->input('action') === 'schedule')],
            'manual_contact_ids' => ['nullable', 'array'],
            'manual_contact_ids.*' => ['integer', Rule::exists('contacts', 'id')->where('org_id', $orgId)],
        ]);
    }

    /**
     * @param  array<string, mixed>  $validated
     */
    private function resolveCampaignAction(Request $request, array $validated): string
    {
        if (! empty($validated['action'])) {
            return (string) $validated['action'];
        }

        if ($request->boolean('send_now')) {
            return 'send';
        }

        return ! empty($validated['scheduled_at']) ? 'schedule' : 'draft';
    }

    /**
     * @param  array<string, mixed>  $validated
     * @return array<string, mixed>
     */
    private function campaignAttributesFromValidated(array $validated, string $action, ?EmailCampaign $existing = null): array
    {
        $trimOrNull = static fn (string $key): ?string => isset($validated[$key])
            ? (trim((string) $validated[$key]) ?: null)
            : null;

        return [
            'name' => trim((string) $validated['name']),
            'subject' => trim((string) $validated['subject']),
            'preview_text' => $trimOrNull('preview_text'),
            'body' => $validated['body'],
            'from_name' => $trimOrNull('from_name'),
            'from_email' => $trimOrNull('from_email'),
            'reply_to' => $trimOrNull('reply_to'),
            'email_connection_id' => $validated['email_connection_id'] ?? null,
            'email_template_id' => $validated['email_template_id'] ?? null,
            'contact_list_id' => $validated['contact_list_id'] ?? null,
            'segment_id' => $validated['segment_id'] ?? null,
            'audience_filter' => $validated['audience_filter'],
            'track_opens' => array_key_exists('track_opens', $validated)
                ? (bool) $validated['track_opens']
                : ($existing?->track_opens ?? true),
            'track_clicks' => array_key_exists('track_clicks', $validated)
                ? (bool) $validated['track_clicks']
                : ($existing?->track_clicks ?? true),
            'include_unsubscribe' => array_key_exists('include_unsubscribe', $validated)
                ? (bool) $validated['include_unsubscribe']
                : ($existing?->include_unsubscribe ?? true),
            'send_as_html' => array_key_exists('send_as_html', $validated)
                ? (bool) $validated['send_as_html']
                : ($existing?->send_as_html ?? false),
            'utm_source' => $trimOrNull('utm_source'),
            'utm_medium' => $trimOrNull('utm_medium'),
            'utm_campaign' => $trimOrNull('utm_campaign'),
            'ai_message_type' => $trimOrNull('ai_message_type'),
            'ai_tone' => $trimOrNull('ai_tone'),
            'ai_prompt' => $trimOrNull('ai_prompt'),
            'status' => $action === 'schedule' ? 'scheduled' : 'draft',
            'scheduled_at' => $action === 'schedule' ? ($validated['scheduled_at'] ?? null) : null,
        ];
    }
}

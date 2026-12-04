<?php

namespace App\Http\Controllers;

use App\Models\AdAccount;
use App\Models\AdAudienceSync;
use App\Models\AdCampaign;
use App\Models\AdConversionEvent;
use App\Models\AdWebsite;
use App\Models\ContactList;
use App\Models\Organization;
use App\Models\PlatformSetting;
use App\Services\AdsManagementService;
use App\Services\AuditService;
use App\Support\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AdsManagementController extends Controller
{
    public function __construct(
        private readonly AdsManagementService $ads,
        private readonly AuditService $audit,
    ) {}

    public function index(Request $request): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $websites = AdWebsite::query()
            ->with(['defaultContactList:id,name,color', 'defaultOwner:id,name,avatar_color'])
            ->orderByDesc('id')
            ->get()
            ->map(function (AdWebsite $site) {
                $arr = $site->toArray();
                $arr['embed_snippet'] = $this->ads->buildEmbedSnippet($site);
                $arr['pixel_script_url'] = url("/ads/pixel/{$site->tracking_key}.js");
                $arr['tracking_endpoint'] = url("/ads/track/{$site->tracking_key}");
                $arr['google_lead_webhook_url'] = url("/ads/webhooks/google/{$site->tracking_key}");

                return $arr;
            });

        $accounts = AdAccount::query()
            ->with('website:id,name,domain')
            ->orderByDesc('id')
            ->get();

        $campaigns = AdCampaign::query()
            ->with([
                'adAccount:id,name,platform,external_account_id',
                'website:id,name,domain,website_url',
            ])
            ->orderByDesc('id')
            ->get();

        $events = AdConversionEvent::query()
            ->with([
                'website:id,name,domain',
                'campaign:id,name,platform',
                'contact:id,name,email,is_lead',
                'deal:id,title,stage,value',
            ])
            ->orderByDesc('id')
            ->limit(100)
            ->get();

        $contactLists = ContactList::query()
            ->withCount('contacts')
            ->orderBy('name')
            ->get(['id', 'name', 'color', 'audience_type']);

        $members = $org->users()
            ->orderBy('users.name')
            ->get(['users.id', 'users.name', 'users.email', 'users.avatar_color']);

        $audienceSyncs = AdAudienceSync::query()
            ->with(['contactList:id,name,color', 'adAccount:id,name,platform'])
            ->orderByDesc('id')
            ->limit(25)
            ->get();

        $totalSpend = round((float) $campaigns->sum('spend'), 2);
        $totalImpressions = (int) $campaigns->sum('impressions');
        $totalClicks = (int) $campaigns->sum('clicks');
        $totalLeads = (int) $campaigns->sum('leads_count');
        $totalConversions = (int) $campaigns->sum('conversions');
        $totalRevenue = round((float) $campaigns->sum('revenue_attributed'), 2);
        $ctr = $totalImpressions > 0 ? round(($totalClicks / $totalImpressions) * 100, 2) : 0.0;
        $cpc = $totalClicks > 0 ? round($totalSpend / $totalClicks, 2) : 0.0;
        $cpl = $totalLeads > 0 ? round($totalSpend / $totalLeads, 2) : 0.0;
        $roas = $totalSpend > 0 ? round($totalRevenue / $totalSpend, 2) : 0.0;

        $channelBreakdown = collect(['meta', 'google'])->map(function (string $plat) use ($campaigns) {
            $rows = $campaigns->where('platform', $plat);
            $spend = round((float) $rows->sum('spend'), 2);
            $impressions = (int) $rows->sum('impressions');
            $clicks = (int) $rows->sum('clicks');
            $leads = (int) $rows->sum('leads_count');
            $revenue = round((float) $rows->sum('revenue_attributed'), 2);

            return [
                'platform' => $plat,
                'campaignsCount' => $rows->count(),
                'spend' => $spend,
                'impressions' => $impressions,
                'clicks' => $clicks,
                'ctr' => $impressions > 0 ? round(($clicks / $impressions) * 100, 2) : 0.0,
                'leads' => $leads,
                'cpl' => $leads > 0 ? round($spend / $leads, 2) : 0.0,
                'revenue' => $revenue,
                'roas' => $spend > 0 ? round($revenue / $spend, 2) : 0.0,
            ];
        })->values()->all();

        $initialTab = (string) $request->query('tab', 'campaigns');
        if (! in_array($initialTab, ['campaigns', 'websites', 'accounts', 'events', 'utm'], true)) {
            $initialTab = 'campaigns';
        }

        return Inertia::render('Ads/Index', [
            'websites' => $websites,
            'accounts' => $accounts,
            'campaigns' => $campaigns,
            'events' => $events,
            'contactLists' => $contactLists,
            'members' => $members,
            'audienceSyncs' => $audienceSyncs,
            'channelBreakdown' => $channelBreakdown,
            'platformAds' => PlatformSetting::workspaceAdsPlatformSummary(),
            'initialTab' => $initialTab,
            'kpis' => [
                'totalSpend' => $totalSpend,
                'totalImpressions' => $totalImpressions,
                'totalClicks' => $totalClicks,
                'ctr' => $ctr,
                'avgCpc' => $cpc,
                'avgCpl' => $cpl,
                'totalLeads' => $totalLeads,
                'totalConversions' => $totalConversions,
                'totalRevenue' => $totalRevenue,
                'roas' => $roas,
                'activeCampaigns' => $campaigns->where('status', 'active')->count(),
                'verifiedWebsites' => $websites->where('is_verified', true)->count(),
                'connectedAccounts' => $accounts->where('status', 'connected')->count(),
            ],
        ]);
    }

    // -------------------------
    // Connected Websites & Pixels
    // -------------------------

    public function storeWebsite(Request $request): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403);

        $validated = $this->validateWebsite($request, $orgId);
        $url = $this->normalizeWebsiteUrl($validated['website_url']);
        $domain = trim((string) ($validated['domain'] ?? '')) ?: (parse_url($url, PHP_URL_HOST) ?: $url);

        $website = AdWebsite::create([
            'org_id' => $orgId,
            'name' => trim($validated['name']),
            'domain' => strtolower((string) $domain),
            'website_url' => $url,
            'meta_pixel_id' => $this->nullableTrim($validated['meta_pixel_id'] ?? null),
            'meta_capi_enabled' => (bool) ($validated['meta_capi_enabled'] ?? false),
            'meta_test_event_code' => $this->nullableTrim($validated['meta_test_event_code'] ?? null),
            'google_tag_id' => $this->nullableTrim($validated['google_tag_id'] ?? null),
            'google_conversion_label' => $this->nullableTrim($validated['google_conversion_label'] ?? null),
            'auto_capture_leads' => (bool) ($validated['auto_capture_leads'] ?? true),
            'default_lead_status' => $validated['default_lead_status'] ?? 'new',
            'default_contact_list_id' => $validated['default_contact_list_id'] ?? null,
            'default_owner_id' => $validated['default_owner_id'] ?? null,
            'auto_create_deal' => (bool) ($validated['auto_create_deal'] ?? false),
            'default_deal_value' => (float) ($validated['default_deal_value'] ?? 0),
            'status' => $validated['status'] ?? 'active',
            'created_by' => $request->user()?->id,
        ]);

        $this->audit->record('ad_website.created', 'ad_website', $website->id, [
            'domain' => $website->domain,
        ]);

        return redirect()->back()->with('success', "Connected website \"{$website->name}\". Install the tracking snippet to start receiving events.");
    }

    public function updateWebsite(Request $request, AdWebsite $adWebsite): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId || $adWebsite->org_id !== $orgId, 404);

        $validated = $this->validateWebsite($request, $orgId);
        $url = $this->normalizeWebsiteUrl($validated['website_url']);
        $domain = trim((string) ($validated['domain'] ?? '')) ?: (parse_url($url, PHP_URL_HOST) ?: $url);

        $adWebsite->update([
            'name' => trim($validated['name']),
            'domain' => strtolower((string) $domain),
            'website_url' => $url,
            'meta_pixel_id' => $this->nullableTrim($validated['meta_pixel_id'] ?? null),
            'meta_capi_enabled' => (bool) ($validated['meta_capi_enabled'] ?? false),
            'meta_test_event_code' => $this->nullableTrim($validated['meta_test_event_code'] ?? null),
            'google_tag_id' => $this->nullableTrim($validated['google_tag_id'] ?? null),
            'google_conversion_label' => $this->nullableTrim($validated['google_conversion_label'] ?? null),
            'auto_capture_leads' => (bool) ($validated['auto_capture_leads'] ?? true),
            'default_lead_status' => $validated['default_lead_status'] ?? 'new',
            'default_contact_list_id' => $validated['default_contact_list_id'] ?? null,
            'default_owner_id' => $validated['default_owner_id'] ?? null,
            'auto_create_deal' => (bool) ($validated['auto_create_deal'] ?? false),
            'default_deal_value' => (float) ($validated['default_deal_value'] ?? 0),
            'status' => $validated['status'] ?? 'active',
        ]);

        return redirect()->back()->with('success', "Updated website \"{$adWebsite->name}\".");
    }

    public function destroyWebsite(AdWebsite $adWebsite): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId || $adWebsite->org_id !== $orgId, 404);

        $name = $adWebsite->name;
        $adWebsite->delete();

        return redirect()->back()->with('success', "Removed website \"{$name}\".");
    }

    public function verifyWebsite(AdWebsite $adWebsite): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId || $adWebsite->org_id !== $orgId, 404);

        $result = $this->ads->verifyWebsite($adWebsite);

        return redirect()->back()->with(
            $result['verified'] ? 'success' : 'error',
            $result['message']
        );
    }

    public function simulateWebsiteEvent(Request $request, AdWebsite $adWebsite): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId || $adWebsite->org_id !== $orgId, 404);

        $validated = $request->validate([
            'event_name' => ['required', Rule::in(AdConversionEvent::EVENT_NAMES)],
            'platform' => ['nullable', Rule::in(AdConversionEvent::PLATFORMS)],
            'ad_campaign_id' => ['nullable', 'integer', Rule::exists('ad_campaigns', 'id')->where('org_id', $orgId)],
            'utm_campaign' => ['nullable', 'string', 'max:150'],
            'lead_name' => ['nullable', 'string', 'max:120'],
            'lead_email' => ['nullable', 'email', 'max:255'],
            'conversion_value' => ['nullable', 'numeric', 'min:0'],
        ]);

        $this->ads->ingestWebsiteEvent($adWebsite, [
            'event_name' => $validated['event_name'],
            'platform' => $validated['platform'] ?? 'website',
            'ad_campaign_id' => $validated['ad_campaign_id'] ?? null,
            'utm_source' => ($validated['platform'] ?? 'website') === 'google' ? 'google' : (($validated['platform'] ?? '') === 'meta' ? 'facebook' : 'direct'),
            'utm_medium' => ($validated['platform'] ?? 'website') === 'website' ? 'referral' : 'cpc',
            'utm_campaign' => $validated['utm_campaign'] ?? null,
            'conversion_value' => (float) ($validated['conversion_value'] ?? 0),
            'name' => $validated['lead_name'] ?? null,
            'email' => $validated['lead_email'] ?? null,
        ]);

        return redirect()->back()->with('success', "Recorded test {$validated['event_name']} event on \"{$adWebsite->name}\".");
    }

    public function oauthRedirect(Request $request, string $platform): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403);
        abort_unless(in_array($platform, ['meta', 'google'], true), 404);

        $state = Str::random(40);
        $request->session()->put('ads_oauth_state', [
            'state' => $state,
            'org_id' => $orgId,
            'user_id' => $request->user()?->id,
            'platform' => $platform,
            'ad_website_id' => $request->integer('ad_website_id') ?: null,
        ]);

        $redirectUri = url("/ads/oauth/{$platform}/callback");
        $result = $this->ads->buildOAuthRedirectUrl($platform, $redirectUri, $state);

        if (! $result['ok'] || ! $result['url']) {
            return redirect('/ads?tab=accounts')->with('error', $result['error'] ?? 'OAuth not configured.');
        }

        return redirect()->away($result['url']);
    }

    public function oauthCallback(Request $request, string $platform): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403);
        abort_unless(in_array($platform, ['meta', 'google'], true), 404);

        $sessionState = $request->session()->pull('ads_oauth_state');
        if (
            ! is_array($sessionState) ||
            $request->string('state')->toString() !== ($sessionState['state'] ?? '') ||
            (int) ($sessionState['org_id'] ?? 0) !== $orgId ||
            ($sessionState['platform'] ?? '') !== $platform
        ) {
            return redirect('/ads?tab=accounts')->with('error', 'Invalid OAuth state. Please try connecting again.');
        }

        if ($request->filled('error')) {
            $errDesc = $request->string('error_description', $request->string('error')->toString())->toString();

            return redirect('/ads?tab=accounts')->with('error', "Authentication cancelled: {$errDesc}");
        }

        $code = $request->string('code')->toString();
        if ($code === '') {
            return redirect('/ads?tab=accounts')->with('error', 'Missing authorization code from provider.');
        }

        $result = $this->ads->completeOAuthCallback(
            $orgId,
            $platform,
            $code,
            url("/ads/oauth/{$platform}/callback"),
            isset($sessionState['ad_website_id']) ? (int) $sessionState['ad_website_id'] : null,
            $request->user()?->id
        );

        return redirect('/ads?tab=accounts')->with(
            $result['ok'] ? 'success' : 'error',
            $result['message']
        );
    }

    // -------------------------
    // Workspace Ad Accounts (Meta & Google)
    // -------------------------

    public function storeAccount(Request $request): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403);

        $platformCfg = PlatformSetting::adsConfig(true);
        abort_if(! $platformCfg['enabled'], 403, 'Ads integration is disabled by SuperAdmin.');

        $validated = $request->validate([
            'platform' => ['required', Rule::in(AdAccount::PLATFORMS)],
            'connection_mode' => ['nullable', Rule::in(AdAccount::CONNECTION_MODES)],
            'name' => ['required', 'string', 'max:150'],
            'external_account_id' => ['required', 'string', 'max:120'],
            'ad_website_id' => ['nullable', 'integer', Rule::exists('ad_websites', 'id')->where('org_id', $orgId)],
            'currency' => ['nullable', 'string', 'min:3', 'max:10'],
            'timezone' => ['nullable', 'string', 'max:60'],
            'pixel_or_tag_id' => ['nullable', 'string', 'max:100'],
            'access_token' => ['nullable', 'string', 'max:1000'],
            'refresh_token' => ['nullable', 'string', 'max:1000'],
        ]);

        $connectionMode = $validated['connection_mode'] ?? 'superadmin';

        if ($connectionMode === 'custom' && ! $platformCfg['allow_workspace_custom_credentials']) {
            return redirect()->back()->with('error', 'Custom workspace Ad API credentials are disabled.');
        }

        $account = new AdAccount([
            'org_id' => $orgId,
            'ad_website_id' => $validated['ad_website_id'] ?? null,
            'platform' => $validated['platform'],
            'connection_mode' => $connectionMode,
            'name' => trim($validated['name']),
            'external_account_id' => trim($validated['external_account_id']),
            'currency' => strtoupper(trim((string) ($validated['currency'] ?? 'USD'))) ?: 'USD',
            'timezone' => trim((string) ($validated['timezone'] ?? 'UTC')) ?: 'UTC',
            'pixel_or_tag_id' => $this->nullableTrim($validated['pixel_or_tag_id'] ?? null),
            'status' => 'connected',
            'created_by' => $request->user()?->id,
        ]);

        if (! empty($validated['access_token'])) {
            $account->setAccessToken($validated['access_token']);
        }
        if (! empty($validated['refresh_token'])) {
            $account->setRefreshToken($validated['refresh_token']);
        }
        $account->save();

        $this->audit->record('ad_account.connected', 'ad_account', $account->id, [
            'platform' => $account->platform,
            'mode' => $account->connection_mode,
        ]);

        return redirect()->back()->with('success', "Connected {$account->platform} Ad Account \"{$account->name}\".");
    }

    public function updateAccount(Request $request, AdAccount $adAccount): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId || $adAccount->org_id !== $orgId, 404);

        $platformCfg = PlatformSetting::adsConfig(true);
        $validated = $request->validate([
            'connection_mode' => ['nullable', Rule::in(AdAccount::CONNECTION_MODES)],
            'name' => ['required', 'string', 'max:150'],
            'external_account_id' => ['required', 'string', 'max:120'],
            'ad_website_id' => ['nullable', 'integer', Rule::exists('ad_websites', 'id')->where('org_id', $orgId)],
            'currency' => ['nullable', 'string', 'min:3', 'max:10'],
            'pixel_or_tag_id' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', Rule::in(AdAccount::STATUSES)],
            'access_token' => ['nullable', 'string', 'max:1000'],
            'refresh_token' => ['nullable', 'string', 'max:1000'],
            'clear_tokens' => ['nullable', 'boolean'],
        ]);

        $connectionMode = $validated['connection_mode'] ?? $adAccount->connection_mode ?? 'superadmin';

        if ($connectionMode === 'custom' && ! $platformCfg['allow_workspace_custom_credentials']) {
            return redirect()->back()->with('error', 'Custom workspace Ad API credentials are disabled.');
        }

        $adAccount->fill([
            'connection_mode' => $connectionMode,
            'name' => trim($validated['name']),
            'external_account_id' => trim($validated['external_account_id']),
            'ad_website_id' => $validated['ad_website_id'] ?? null,
            'currency' => strtoupper(trim((string) ($validated['currency'] ?? $adAccount->currency))),
            'pixel_or_tag_id' => $this->nullableTrim($validated['pixel_or_tag_id'] ?? null),
            'status' => $validated['status'] ?? $adAccount->status,
        ]);

        if (! empty($validated['clear_tokens'])) {
            $adAccount->access_token_encrypted = null;
            $adAccount->refresh_token_encrypted = null;
        } else {
            if (! empty($validated['access_token']) && ! str_starts_with(trim($validated['access_token']), '••••')) {
                $adAccount->setAccessToken($validated['access_token']);
            }
            if (! empty($validated['refresh_token']) && ! str_starts_with(trim($validated['refresh_token']), '••••')) {
                $adAccount->setRefreshToken($validated['refresh_token']);
            }
        }
        $adAccount->save();

        return redirect()->back()->with('success', "Updated Ad Account \"{$adAccount->name}\".");
    }

    public function destroyAccount(AdAccount $adAccount): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId || $adAccount->org_id !== $orgId, 404);

        $name = $adAccount->name;
        $adAccount->delete();

        return redirect()->back()->with('success', "Disconnected Ad Account \"{$name}\".");
    }

    public function syncAccount(AdAccount $adAccount): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId || $adAccount->org_id !== $orgId, 404);

        $result = $this->ads->syncAdAccount($adAccount);

        return redirect()->back()->with(
            $result['ok'] ? 'success' : 'error',
            $result['message']
        );
    }

    // -------------------------
    // Cross-Channel Ad Campaigns
    // -------------------------

    public function createCampaign(Request $request): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $defaultPlatform = in_array($request->query('platform'), AdCampaign::PLATFORMS, true)
            ? (string) $request->query('platform')
            : 'meta';

        return Inertia::render('Ads/CampaignForm', array_merge(
            $this->campaignFormContext($org),
            [
                'campaign' => null,
                'defaultPlatform' => $defaultPlatform,
            ]
        ));
    }

    public function editCampaign(AdCampaign $adCampaign): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org || $adCampaign->org_id !== $org->id, 404);

        $adCampaign->load([
            'adAccount:id,name,platform,external_account_id',
            'website:id,name,domain,website_url',
        ]);

        return Inertia::render('Ads/CampaignForm', array_merge(
            $this->campaignFormContext($org),
            [
                'campaign' => $adCampaign,
                'defaultPlatform' => $adCampaign->platform,
            ]
        ));
    }

    public function storeCampaign(Request $request): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403);

        $validated = $this->validateCampaign($request, $orgId);
        $utmCampaign = trim((string) ($validated['utm_campaign'] ?? '')) ?: Str::slug($validated['name']);
        $utmSource = trim((string) ($validated['utm_source'] ?? '')) ?: ($validated['platform'] === 'google' ? 'google' : 'facebook');
        $utmMedium = trim((string) ($validated['utm_medium'] ?? '')) ?: ($validated['platform'] === 'google' ? 'cpc' : 'paid_social');

        $campaign = AdCampaign::create([
            'org_id' => $orgId,
            'ad_account_id' => $validated['ad_account_id'] ?? null,
            'ad_website_id' => $validated['ad_website_id'] ?? null,
            'platform' => $validated['platform'],
            'name' => trim($validated['name']),
            'objective' => $validated['objective'],
            'status' => $validated['status'] ?? 'draft',
            'budget_type' => $validated['budget_type'] ?? 'daily',
            'budget_amount' => (float) ($validated['budget_amount'] ?? 0),
            'currency' => strtoupper(trim((string) ($validated['currency'] ?? 'USD'))) ?: 'USD',
            'target_url' => $this->nullableTrim($validated['target_url'] ?? null),
            'utm_source' => $utmSource,
            'utm_medium' => $utmMedium,
            'utm_campaign' => $utmCampaign,
            'utm_content' => $this->nullableTrim($validated['utm_content'] ?? null),
            'ad_headline' => $this->nullableTrim($validated['ad_headline'] ?? null),
            'ad_primary_text' => $this->nullableTrim($validated['ad_primary_text'] ?? null),
            'call_to_action' => $this->nullableTrim($validated['call_to_action'] ?? null) ?? 'LEARN_MORE',
            'targeting_summary' => $validated['targeting_summary'] ?? null,
            'start_date' => $validated['start_date'] ?? null,
            'end_date' => $validated['end_date'] ?? null,
            'impressions' => (int) ($validated['impressions'] ?? 0),
            'clicks' => (int) ($validated['clicks'] ?? 0),
            'spend' => (float) ($validated['spend'] ?? 0),
            'conversions' => (int) ($validated['conversions'] ?? 0),
            'leads_count' => (int) ($validated['leads_count'] ?? 0),
            'revenue_attributed' => (float) ($validated['revenue_attributed'] ?? 0),
            'created_by' => $request->user()?->id,
        ]);

        $this->audit->record('ad_campaign.created', 'ad_campaign', $campaign->id, [
            'name' => $campaign->name,
            'platform' => $campaign->platform,
        ]);

        if ($request->boolean('launch_now')) {
            $launchResult = $this->ads->publishCampaign($campaign);

            return redirect('/ads')->with(
                $launchResult['ok'] ? 'success' : 'error',
                $launchResult['message']
            );
        }

        return redirect('/ads')->with('success', "Created {$campaign->platform} ad campaign \"{$campaign->name}\".");
    }

    public function updateCampaign(Request $request, AdCampaign $adCampaign): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId || $adCampaign->org_id !== $orgId, 404);

        $validated = $this->validateCampaign($request, $orgId);
        $utmCampaign = trim((string) ($validated['utm_campaign'] ?? '')) ?: Str::slug($validated['name']);

        $adCampaign->update([
            'ad_account_id' => $validated['ad_account_id'] ?? null,
            'ad_website_id' => $validated['ad_website_id'] ?? null,
            'platform' => $validated['platform'],
            'name' => trim($validated['name']),
            'objective' => $validated['objective'],
            'status' => $validated['status'] ?? $adCampaign->status,
            'budget_type' => $validated['budget_type'] ?? $adCampaign->budget_type,
            'budget_amount' => (float) ($validated['budget_amount'] ?? $adCampaign->budget_amount),
            'currency' => strtoupper(trim((string) ($validated['currency'] ?? $adCampaign->currency))),
            'target_url' => $this->nullableTrim($validated['target_url'] ?? null),
            'utm_source' => $this->nullableTrim($validated['utm_source'] ?? null) ?? $adCampaign->utm_source,
            'utm_medium' => $this->nullableTrim($validated['utm_medium'] ?? null) ?? $adCampaign->utm_medium,
            'utm_campaign' => $utmCampaign,
            'utm_content' => $this->nullableTrim($validated['utm_content'] ?? null),
            'ad_headline' => $this->nullableTrim($validated['ad_headline'] ?? null),
            'ad_primary_text' => $this->nullableTrim($validated['ad_primary_text'] ?? null),
            'call_to_action' => $this->nullableTrim($validated['call_to_action'] ?? null) ?? $adCampaign->call_to_action,
            'targeting_summary' => $validated['targeting_summary'] ?? $adCampaign->targeting_summary,
            'start_date' => $validated['start_date'] ?? null,
            'end_date' => $validated['end_date'] ?? null,
            'impressions' => array_key_exists('impressions', $validated) ? (int) $validated['impressions'] : $adCampaign->impressions,
            'clicks' => array_key_exists('clicks', $validated) ? (int) $validated['clicks'] : $adCampaign->clicks,
            'spend' => array_key_exists('spend', $validated) ? (float) $validated['spend'] : $adCampaign->spend,
            'conversions' => array_key_exists('conversions', $validated) ? (int) $validated['conversions'] : $adCampaign->conversions,
            'leads_count' => array_key_exists('leads_count', $validated) ? (int) $validated['leads_count'] : $adCampaign->leads_count,
            'revenue_attributed' => array_key_exists('revenue_attributed', $validated) ? (float) $validated['revenue_attributed'] : $adCampaign->revenue_attributed,
        ]);

        if ($request->boolean('launch_now') && $adCampaign->status !== 'active') {
            $launchResult = $this->ads->publishCampaign($adCampaign);

            return redirect('/ads')->with(
                $launchResult['ok'] ? 'success' : 'error',
                $launchResult['message']
            );
        }

        return redirect('/ads')->with('success', "Updated ad campaign \"{$adCampaign->name}\".");
    }

    public function updateCampaignStatus(Request $request, AdCampaign $adCampaign): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId || $adCampaign->org_id !== $orgId, 404);

        $validated = $request->validate([
            'status' => ['required', Rule::in(AdCampaign::STATUSES)],
        ]);

        $adCampaign->update(['status' => $validated['status']]);

        return redirect()->back()->with('success', "Campaign \"{$adCampaign->name}\" set to {$validated['status']}.");
    }

    public function publishCampaign(AdCampaign $adCampaign): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId || $adCampaign->org_id !== $orgId, 404);

        $result = $this->ads->publishCampaign($adCampaign);

        return redirect()->back()->with(
            $result['ok'] ? 'success' : 'error',
            $result['message']
        );
    }

    public function destroyCampaign(AdCampaign $adCampaign): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId || $adCampaign->org_id !== $orgId, 404);

        $name = $adCampaign->name;
        $adCampaign->delete();

        return redirect()->back()->with('success', "Deleted ad campaign \"{$name}\".");
    }

    public function duplicateCampaign(Request $request, AdCampaign $adCampaign): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId || $adCampaign->org_id !== $orgId, 404);

        $copy = AdCampaign::create([
            'org_id' => $orgId,
            'ad_account_id' => $adCampaign->ad_account_id,
            'ad_website_id' => $adCampaign->ad_website_id,
            'platform' => $adCampaign->platform,
            'name' => $adCampaign->name.' (Variant)',
            'objective' => $adCampaign->objective,
            'status' => 'draft',
            'budget_type' => $adCampaign->budget_type,
            'budget_amount' => $adCampaign->budget_amount,
            'currency' => $adCampaign->currency,
            'target_url' => $adCampaign->target_url,
            'utm_source' => $adCampaign->utm_source,
            'utm_medium' => $adCampaign->utm_medium,
            'utm_campaign' => $adCampaign->utm_campaign ? $adCampaign->utm_campaign.'-v2' : null,
            'utm_content' => $adCampaign->utm_content,
            'ad_headline' => $adCampaign->ad_headline,
            'ad_primary_text' => $adCampaign->ad_primary_text,
            'call_to_action' => $adCampaign->call_to_action,
            'targeting_summary' => $adCampaign->targeting_summary,
            'created_by' => $request->user()?->id,
        ]);

        return redirect()->back()->with('success', "Duplicated campaign as \"{$copy->name}\".");
    }

    public function syncAudience(Request $request): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403);

        $validated = $request->validate([
            'contact_list_id' => ['required', 'integer', Rule::exists('contact_lists', 'id')->where('org_id', $orgId)],
            'ad_account_id' => ['required', 'integer', Rule::exists('ad_accounts', 'id')->where('org_id', $orgId)],
            'audience_name' => ['required', 'string', 'max:150'],
        ]);

        $account = AdAccount::query()->findOrFail((int) $validated['ad_account_id']);
        $list = ContactList::query()->findOrFail((int) $validated['contact_list_id']);

        $sync = $this->ads->syncAudienceFromContactList(
            $account,
            $list,
            trim($validated['audience_name']),
            $request->user()?->id
        );

        return redirect()->back()->with(
            $sync->status === 'error' ? 'error' : 'success',
            $sync->status === 'error'
                ? "Audience sync warning: {$sync->last_error}"
                : "Synced \"{$sync->audience_name}\" ({$sync->matched_count} hashed contact(s)) to {$account->platform}."
        );
    }

    public function replayCapi(AdConversionEvent $adConversionEvent): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId || $adConversionEvent->org_id !== $orgId, 404);

        $ok = $this->ads->replayCapiEvent($adConversionEvent);

        return redirect()->back()->with(
            $ok ? 'success' : 'error',
            $ok ? "Forwarded {$adConversionEvent->event_name} event to Meta CAPI." : 'Meta CAPI forwarding requires a Meta Pixel ID & active Meta API token.'
        );
    }

    public function exportCsv(): StreamedResponse
    {
        $campaigns = AdCampaign::query()->orderByDesc('id')->get();

        return response()->streamDownload(function () use ($campaigns) {
            $out = fopen('php://output', 'w');
            fputcsv($out, ['Name', 'Platform', 'Objective', 'Status', 'Budget', 'Currency', 'Impressions', 'Clicks', 'CTR %', 'Spend', 'Leads', 'CPL', 'Conversions', 'Revenue', 'ROAS', 'UTM Campaign']);
            foreach ($campaigns as $c) {
                $ctr = $c->impressions > 0 ? round(($c->clicks / $c->impressions) * 100, 2) : 0;
                $cpl = $c->leads_count > 0 ? round(((float) $c->spend) / $c->leads_count, 2) : 0;
                $roas = ((float) $c->spend) > 0 ? round(((float) $c->revenue_attributed) / ((float) $c->spend), 2) : 0;
                fputcsv($out, [
                    $c->name,
                    $c->platform,
                    $c->objective,
                    $c->status,
                    $c->budget_amount,
                    $c->currency,
                    $c->impressions,
                    $c->clicks,
                    $ctr,
                    $c->spend,
                    $c->leads_count,
                    $cpl,
                    $c->conversions,
                    $c->revenue_attributed,
                    $roas,
                    $c->utm_campaign,
                ]);
            }
            fclose($out);
        }, 'ads-campaigns-roi.csv', [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    public function generateCopy(Request $request): JsonResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403);

        $validated = $request->validate([
            'platform' => ['required', Rule::in(AdCampaign::PLATFORMS)],
            'offer' => ['required', 'string', 'max:255'],
            'objective' => ['nullable', Rule::in(AdCampaign::OBJECTIVES)],
            'website_url' => ['nullable', 'string', 'max:500'],
        ]);

        return response()->json($this->ads->generateAdCopy($org, $validated));
    }

    // -------------------------
    // Public Pixel & Webhook Endpoints
    // -------------------------

    public function pixelScript(string $trackingKey): HttpResponse
    {
        $website = AdWebsite::withoutGlobalScopes()
            ->where('tracking_key', $trackingKey)
            ->where('status', 'active')
            ->firstOrFail();

        return response($this->ads->renderPixelJavascript($website), 200, [
            'Content-Type' => 'application/javascript; charset=UTF-8',
            'Cache-Control' => 'public, max-age=300',
        ]);
    }

    public function trackEvent(Request $request, string $trackingKey): JsonResponse
    {
        $website = AdWebsite::withoutGlobalScopes()
            ->where('tracking_key', $trackingKey)
            ->where('status', 'active')
            ->firstOrFail();

        $event = $this->ads->ingestWebsiteEvent($website, $request->all());

        return response()->json([
            'ok' => true,
            'event_id' => $event->id,
            'contact_id' => $event->contact_id,
            'campaign_id' => $event->ad_campaign_id,
        ], 201);
    }

    public function metaWebhook(Request $request): HttpResponse|JsonResponse
    {
        if ($request->isMethod('GET')) {
            $verifyToken = (string) PlatformSetting::getValue('ads.meta_webhook_verify_token', '');
            $incomingToken = (string) $request->query('hub_verify_token', $request->query('hub.verify_token', ''));
            $challenge = (string) $request->query('hub_challenge', $request->query('hub.challenge', ''));

            if ($verifyToken !== '' && hash_equals($verifyToken, $incomingToken)) {
                return response($challenge, 200, ['Content-Type' => 'text/plain']);
            }

            return response('Invalid Meta webhook verify token.', 403);
        }

        $trackingKey = (string) ($request->input('tracking_key') ?: $request->query('tracking_key', ''));
        $website = $trackingKey !== ''
            ? AdWebsite::withoutGlobalScopes()->where('tracking_key', $trackingKey)->first()
            : null;

        if (! $website) {
            return response()->json(['ok' => false, 'message' => 'Missing or unknown website tracking_key.'], 422);
        }

        $event = $this->ads->ingestWebsiteEvent($website, array_merge($request->all(), [
            'platform' => 'meta',
            'event_name' => $request->input('event_name', 'Lead'),
            'utm_source' => $request->input('utm_source', 'facebook'),
            'utm_medium' => $request->input('utm_medium', 'lead_ads'),
        ]));

        return response()->json([
            'ok' => true,
            'event_id' => $event->id,
            'contact_id' => $event->contact_id,
        ], 201);
    }

    public function googleLeadWebhook(Request $request, string $trackingKey): JsonResponse
    {
        $website = AdWebsite::withoutGlobalScopes()
            ->where('tracking_key', $trackingKey)
            ->where('status', 'active')
            ->firstOrFail();

        $userColumns = collect((array) $request->input('user_column_data', []));
        $findCol = fn (string $colId) => (string) data_get(
            $userColumns->first(fn ($c) => is_array($c) && ($c['column_id'] ?? '') === $colId),
            'string_value',
            ''
        );

        $event = $this->ads->ingestWebsiteEvent($website, [
            'platform' => 'google',
            'event_name' => 'Lead',
            'utm_source' => 'google',
            'utm_medium' => 'lead_form',
            'utm_campaign' => (string) ($request->input('campaign_id') ?: $request->input('utm_campaign', '')),
            'gclid' => $request->input('gclid'),
            'name' => $request->input('name') ?: $findCol('FULL_NAME'),
            'email' => $request->input('email') ?: $findCol('EMAIL'),
            'phone' => $request->input('phone') ?: $findCol('PHONE_NUMBER'),
            'company_name' => $request->input('company_name') ?: $findCol('COMPANY_NAME'),
            'payload' => $request->all(),
        ]);

        return response()->json([
            'ok' => true,
            'event_id' => $event->id,
            'contact_id' => $event->contact_id,
        ], 201);
    }

    /**
     * @return array<string, mixed>
     */
    private function validateWebsite(Request $request, int $orgId): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'domain' => ['nullable', 'string', 'max:255'],
            'website_url' => ['required', 'string', 'max:500'],
            'meta_pixel_id' => ['nullable', 'string', 'max:80'],
            'meta_capi_enabled' => ['nullable', 'boolean'],
            'meta_test_event_code' => ['nullable', 'string', 'max:80'],
            'google_tag_id' => ['nullable', 'string', 'max:80'],
            'google_conversion_label' => ['nullable', 'string', 'max:120'],
            'auto_capture_leads' => ['nullable', 'boolean'],
            'default_lead_status' => ['nullable', 'in:new,contacted,qualified,customer'],
            'default_contact_list_id' => ['nullable', 'integer', Rule::exists('contact_lists', 'id')->where('org_id', $orgId)],
            'default_owner_id' => ['nullable', 'integer', Rule::exists('users', 'id')],
            'auto_create_deal' => ['nullable', 'boolean'],
            'default_deal_value' => ['nullable', 'numeric', 'min:0'],
            'status' => ['nullable', Rule::in(AdWebsite::STATUSES)],
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function validateCampaign(Request $request, int $orgId): array
    {
        $validated = $request->validate([
            'ad_account_id' => ['nullable', 'integer', Rule::exists('ad_accounts', 'id')->where('org_id', $orgId)],
            'ad_website_id' => ['nullable', 'integer', Rule::exists('ad_websites', 'id')->where('org_id', $orgId)],
            'platform' => ['required', Rule::in(AdCampaign::PLATFORMS)],
            'name' => ['required', 'string', 'max:200'],
            'objective' => ['required', Rule::in(AdCampaign::OBJECTIVES)],
            'status' => ['nullable', Rule::in(AdCampaign::STATUSES)],
            'budget_type' => ['nullable', Rule::in(AdCampaign::BUDGET_TYPES)],
            'budget_amount' => ['nullable', 'numeric', 'min:0'],
            'currency' => ['nullable', 'string', 'min:3', 'max:10'],
            'target_url' => ['nullable', 'string', 'max:500'],
            'utm_source' => ['nullable', 'string', 'max:120'],
            'utm_medium' => ['nullable', 'string', 'max:120'],
            'utm_campaign' => ['nullable', 'string', 'max:150'],
            'utm_content' => ['nullable', 'string', 'max:150'],
            'ad_headline' => ['nullable', 'string', 'max:255'],
            'ad_primary_text' => ['nullable', 'string', 'max:2000'],
            'call_to_action' => ['nullable', 'string', 'max:60'],
            'targeting_summary' => ['nullable', 'array'],
            'targeting_summary.geo_countries' => ['nullable', 'array', 'max:200'],
            'targeting_summary.geo_countries.*' => ['string', 'size:2', 'regex:/^[A-Za-z]{2}$/'],
            'targeting_summary.geo_excluded_countries' => ['nullable', 'array', 'max:200'],
            'targeting_summary.geo_excluded_countries.*' => ['string', 'size:2', 'regex:/^[A-Za-z]{2}$/'],
            'targeting_summary.geo_cities' => ['nullable', 'array', 'max:200'],
            'targeting_summary.geo_cities.*.name' => ['required', 'string', 'max:120'],
            'targeting_summary.geo_cities.*.country_code' => ['required', 'string', 'size:2', 'regex:/^[A-Za-z]{2}$/'],
            'targeting_summary.geo_cities.*.radius_km' => ['nullable', 'integer', 'min:0', 'max:200'],
            'targeting_summary.geo_excluded_cities' => ['nullable', 'array', 'max:200'],
            'targeting_summary.geo_excluded_cities.*.name' => ['required', 'string', 'max:120'],
            'targeting_summary.geo_excluded_cities.*.country_code' => ['required', 'string', 'size:2', 'regex:/^[A-Za-z]{2}$/'],
            'targeting_summary.geo_excluded_cities.*.radius_km' => ['nullable', 'integer', 'min:0', 'max:200'],
            'targeting_summary.geo_presence_type' => ['nullable', 'in:living_or_recently_in,living_in,recently_in,traveling_in'],
            'targeting_summary.audience_funnel_stage' => ['nullable', 'in:prospecting,retargeting,lookalike,retention'],
            'targeting_summary.audience_segments' => ['nullable', 'array', 'max:50'],
            'targeting_summary.audience_segments.*' => ['string', 'max:120'],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date'],
            'impressions' => ['nullable', 'integer', 'min:0'],
            'clicks' => ['nullable', 'integer', 'min:0'],
            'spend' => ['nullable', 'numeric', 'min:0'],
            'conversions' => ['nullable', 'integer', 'min:0'],
            'leads_count' => ['nullable', 'integer', 'min:0'],
            'revenue_attributed' => ['nullable', 'numeric', 'min:0'],
        ]);

        if (is_array($request->input('targeting_summary'))) {
            $mergedSummary = array_merge(
                (array) $request->input('targeting_summary'),
                (array) ($validated['targeting_summary'] ?? [])
            );
            $validated['targeting_summary'] = $this->normalizeTargetingSummary($mergedSummary);
        }

        return $validated;
    }

    /**
     * Normalize ISO geo country codes, city targets, and summary strings consistently.
     *
     * @param  array<string, mixed>  $summary
     * @return array<string, mixed>
     */
    private function normalizeTargetingSummary(array $summary): array
    {
        foreach (['geo_countries', 'geo_excluded_countries'] as $key) {
            if (is_array($summary[$key] ?? null)) {
                $summary[$key] = array_values(array_unique(array_map(
                    static fn (mixed $code): string => strtoupper(trim((string) $code)),
                    $summary[$key]
                )));
            }
        }

        foreach (['geo_cities', 'geo_excluded_cities'] as $cityKey) {
            if (is_array($summary[$cityKey] ?? null)) {
                $summary[$cityKey] = array_values(array_map(
                    static fn (array $city): array => [
                        'name' => trim((string) ($city['name'] ?? '')),
                        'country_code' => strtoupper(trim((string) ($city['country_code'] ?? ''))),
                        'radius_km' => max(0, min(200, (int) ($city['radius_km'] ?? 0))),
                    ],
                    array_filter($summary[$cityKey], static fn (mixed $c): bool => is_array($c) && trim((string) ($c['name'] ?? '')) !== '')
                ));
            }
        }

        if (empty($summary['locations'])) {
            $parts = array_merge(
                $summary['geo_countries'] ?? [],
                array_map(
                    static fn (array $c): string => $c['radius_km'] > 0
                        ? "{$c['name']} ({$c['country_code']}, +{$c['radius_km']} km)"
                        : "{$c['name']} ({$c['country_code']})",
                    $summary['geo_cities'] ?? []
                )
            );
            if ($parts !== []) {
                $summary['locations'] = implode(', ', $parts);
            }
        }

        return $summary;
    }

    private function normalizeWebsiteUrl(string $raw): string
    {
        $trimmed = trim($raw);
        if (! str_starts_with($trimmed, 'http://') && ! str_starts_with($trimmed, 'https://')) {
            return 'https://'.$trimmed;
        }

        return $trimmed;
    }

    private function nullableTrim(mixed $val): ?string
    {
        if (! is_string($val)) {
            return null;
        }
        $t = trim($val);

        return $t !== '' ? $t : null;
    }

    public function uploadCreativeMedia(Request $request): JsonResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403);

        $validated = $request->validate([
            'file' => ['required', 'file', 'mimes:png,jpg,jpeg,webp,gif,mp4,mov,webm', 'max:10240'],
        ]);

        $file = $validated['file'];
        $ext = strtolower($file->getClientOriginalExtension() ?: $file->extension() ?: 'png');
        $filename = "org{$orgId}-".Str::random(16).".{$ext}";
        $storedPath = Storage::disk('public')->putFileAs('ads-creatives', $file, $filename);

        return response()->json([
            'ok' => true,
            'url' => route('ads.creatives.show', ['filename' => basename($storedPath ?: $filename)]),
            'filename' => $filename,
            'name' => $file->getClientOriginalName(),
            'mime' => $file->getMimeType(),
            'size' => $file->getSize(),
        ]);
    }

    public function serveCreativeMedia(string $filename): StreamedResponse
    {
        $safeFilename = basename($filename);
        if ($safeFilename === '' || $safeFilename !== $filename) {
            abort(404);
        }

        $relativePath = "ads-creatives/{$safeFilename}";
        $disk = Storage::disk('public');

        if (! $disk->exists($relativePath)) {
            abort(404);
        }

        return $disk->response($relativePath, $safeFilename, [
            'Cache-Control' => 'public, max-age=86400',
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function campaignFormContext(Organization $org): array
    {
        $websites = AdWebsite::query()
            ->orderByDesc('id')
            ->get([
                'id',
                'org_id',
                'name',
                'domain',
                'website_url',
                'is_verified',
                'meta_pixel_id',
                'meta_capi_enabled',
                'google_tag_id',
                'google_conversion_label',
                'status',
            ]);

        $accounts = AdAccount::query()
            ->with('website:id,name,domain')
            ->orderByDesc('id')
            ->get();

        $contactLists = ContactList::query()
            ->withCount('contacts')
            ->orderBy('name')
            ->get(['id', 'name', 'color', 'audience_type']);

        return [
            'orgName' => $org->name,
            'websites' => $websites,
            'accounts' => $accounts,
            'contactLists' => $contactLists,
            'platformAds' => PlatformSetting::adsConfig(true),
        ];
    }
}

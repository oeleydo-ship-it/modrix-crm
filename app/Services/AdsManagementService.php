<?php

namespace App\Services;

use App\Models\Activity;
use App\Models\AdAccount;
use App\Models\AdAudienceSync;
use App\Models\AdCampaign;
use App\Models\AdConversionEvent;
use App\Models\AdWebsite;
use App\Models\Contact;
use App\Models\ContactList;
use App\Models\Deal;
use App\Models\Organization;
use App\Models\PlatformSetting;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Throwable;

class AdsManagementService
{
    public function __construct(
        private readonly AiService $ai,
        private readonly AuditService $audit,
    ) {}

    /**
     * Test Meta Marketing API or Google Ads API connectivity from SuperAdmin settings.
     *
     * @param  array<string, mixed>  $overrides
     * @return array{ok: bool, platform: string, details: string, latency_ms: int, error: ?string}
     */
    public function testPlatformApi(string $platform, array $overrides = []): array
    {
        $cfg = PlatformSetting::adsConfig(false);
        $started = microtime(true);

        if ($platform === 'meta') {
            $version = trim((string) ($overrides['meta_marketing_api_version'] ?? '')) ?: (string) $cfg['meta_marketing_api_version'];
            $appId = trim((string) ($overrides['meta_app_id'] ?? '')) ?: (string) $cfg['meta_app_id'];
            $token = $this->pickSecret($overrides['meta_system_user_token'] ?? null, (string) $cfg['meta_system_user_token']);
            $appSecret = $this->pickSecret($overrides['meta_app_secret'] ?? null, (string) $cfg['meta_app_secret']);

            if ($token === '' && ($appId === '' || $appSecret === '')) {
                return [
                    'ok' => false,
                    'platform' => 'meta',
                    'details' => '',
                    'latency_ms' => 0,
                    'error' => 'Provide either a Meta System User Token or both Meta App ID and App Secret.',
                ];
            }

            try {
                $endpoint = $token !== ''
                    ? "https://graph.facebook.com/{$version}/me"
                    : "https://graph.facebook.com/{$version}/{$appId}";
                $authToken = $token !== '' ? $token : "{$appId}|{$appSecret}";

                $response = Http::timeout(12)
                    ->acceptJson()
                    ->get($endpoint, [
                        'fields' => 'id,name',
                        'access_token' => $authToken,
                    ]);

                $latency = (int) round((microtime(true) - $started) * 1000);
                if (! $response->successful()) {
                    $err = data_get($response->json(), 'error.message')
                        ?: "Meta Graph API HTTP {$response->status()}";

                    return [
                        'ok' => false,
                        'platform' => 'meta',
                        'details' => '',
                        'latency_ms' => $latency,
                        'error' => $err,
                    ];
                }

                $name = data_get($response->json(), 'name') ?: data_get($response->json(), 'id') ?: 'Meta App';

                return [
                    'ok' => true,
                    'platform' => 'meta',
                    'details' => "Connected to Meta Marketing API ({$version}) as {$name}.",
                    'latency_ms' => $latency,
                    'error' => null,
                ];
            } catch (Throwable $e) {
                return [
                    'ok' => false,
                    'platform' => 'meta',
                    'details' => '',
                    'latency_ms' => (int) round((microtime(true) - $started) * 1000),
                    'error' => $e->getMessage(),
                ];
            }
        }

        // Google Ads API test
        $devToken = $this->pickSecret($overrides['google_developer_token'] ?? null, (string) $cfg['google_developer_token']);
        $clientId = trim((string) ($overrides['google_client_id'] ?? '')) ?: (string) $cfg['google_client_id'];
        $clientSecret = $this->pickSecret($overrides['google_client_secret'] ?? null, (string) $cfg['google_client_secret']);
        $refreshToken = $this->pickSecret($overrides['google_refresh_token'] ?? null, (string) $cfg['google_refresh_token']);

        if ($devToken === '' || $clientId === '' || $clientSecret === '' || $refreshToken === '') {
            return [
                'ok' => false,
                'platform' => 'google',
                'details' => '',
                'latency_ms' => 0,
                'error' => 'Google Ads requires Developer Token, OAuth Client ID, Client Secret, and MCC Refresh Token to test live.',
            ];
        }

        try {
            $tokenRes = Http::timeout(12)
                ->asForm()
                ->post('https://oauth2.googleapis.com/token', [
                    'client_id' => $clientId,
                    'client_secret' => $clientSecret,
                    'refresh_token' => $refreshToken,
                    'grant_type' => 'refresh_token',
                ]);

            if (! $tokenRes->successful() || ! data_get($tokenRes->json(), 'access_token')) {
                $latency = (int) round((microtime(true) - $started) * 1000);

                return [
                    'ok' => false,
                    'platform' => 'google',
                    'details' => '',
                    'latency_ms' => $latency,
                    'error' => (string) (data_get($tokenRes->json(), 'error_description')
                        ?: data_get($tokenRes->json(), 'error')
                        ?: "Google OAuth HTTP {$tokenRes->status()}"),
                ];
            }

            $accessToken = (string) data_get($tokenRes->json(), 'access_token');
            $adsRes = Http::timeout(12)
                ->withToken($accessToken)
                ->withHeaders(['developer-token' => $devToken])
                ->get('https://googleads.googleapis.com/v18/customers:listAccessibleCustomers');

            $latency = (int) round((microtime(true) - $started) * 1000);
            if (! $adsRes->successful()) {
                return [
                    'ok' => false,
                    'platform' => 'google',
                    'details' => '',
                    'latency_ms' => $latency,
                    'error' => (string) (data_get($adsRes->json(), 'error.message')
                        ?: "Google Ads API HTTP {$adsRes->status()}"),
                ];
            }

            $count = count((array) data_get($adsRes->json(), 'resourceNames', []));

            return [
                'ok' => true,
                'platform' => 'google',
                'details' => "Google Ads API verified ({$count} accessible customer account(s)).",
                'latency_ms' => $latency,
                'error' => null,
            ];
        } catch (Throwable $e) {
            return [
                'ok' => false,
                'platform' => 'google',
                'details' => '',
                'latency_ms' => (int) round((microtime(true) - $started) * 1000),
                'error' => $e->getMessage(),
            ];
        }
    }

    /**
     * Resolve effective credentials for a workspace AdAccount (SuperAdmin platform API or workspace custom token).
     *
     * @return array<string, mixed>
     */
    public function resolveAccountCredentials(AdAccount $account): array
    {
        $platformCfg = PlatformSetting::adsConfig(false);

        if ($account->platform === 'meta') {
            $ownToken = $account->decryptedAccessToken();
            $token = $ownToken !== ''
                ? $ownToken
                : (string) $platformCfg['meta_system_user_token'];

            return [
                'platform' => 'meta',
                'mode' => $account->connection_mode,
                'enabled' => (bool) ($platformCfg['enabled'] && $platformCfg['meta_enabled']),
                'api_version' => (string) $platformCfg['meta_marketing_api_version'],
                'app_id' => (string) $platformCfg['meta_app_id'],
                'access_token' => $token,
                'account_id' => $this->normalizeMetaAccountId($account->external_account_id),
            ];
        }

        $ownRefresh = $account->decryptedRefreshToken();
        $refresh = $ownRefresh !== ''
            ? $ownRefresh
            : (string) $platformCfg['google_refresh_token'];

        return [
            'platform' => 'google',
            'mode' => $account->connection_mode,
            'enabled' => (bool) ($platformCfg['enabled'] && $platformCfg['google_enabled']),
            'developer_token' => (string) $platformCfg['google_developer_token'],
            'client_id' => (string) $platformCfg['google_client_id'],
            'client_secret' => (string) $platformCfg['google_client_secret'],
            'manager_customer_id' => preg_replace('/\D+/', '', (string) $platformCfg['google_manager_customer_id']),
            'access_token' => $account->decryptedAccessToken(),
            'refresh_token' => $refresh,
            'customer_id' => preg_replace('/\D+/', '', $account->external_account_id),
        ];
    }

    /**
     * Build the Meta or Google OAuth 2.0 authorization URL using SuperAdmin's configured App/Client ID & Secret.
     *
     * @return array{ok: bool, url: ?string, error: ?string}
     */
    public function buildOAuthRedirectUrl(string $platform, string $redirectUri, string $state): array
    {
        $cfg = PlatformSetting::adsConfig(false);
        if (! $cfg['enabled']) {
            return ['ok' => false, 'url' => null, 'error' => 'Ads integration is disabled by your platform administrator.'];
        }

        if ($platform === 'meta') {
            if (! $cfg['meta_enabled'] || $cfg['meta_app_id'] === '' || $cfg['meta_app_secret'] === '') {
                return ['ok' => false, 'url' => null, 'error' => 'Facebook / Meta Auth is not configured in SuperAdmin yet.'];
            }

            $version = (string) ($cfg['meta_marketing_api_version'] ?: 'v21.0');
            $url = "https://www.facebook.com/{$version}/dialog/oauth?".http_build_query([
                'client_id' => $cfg['meta_app_id'],
                'redirect_uri' => $redirectUri,
                'state' => $state,
                'response_type' => 'code',
                'scope' => 'ads_management,ads_read,business_management,leads_retrieval',
            ]);

            return ['ok' => true, 'url' => $url, 'error' => null];
        }

        if (! $cfg['google_enabled'] || $cfg['google_client_id'] === '' || $cfg['google_client_secret'] === '') {
            return ['ok' => false, 'url' => null, 'error' => 'Google Ads Auth is not configured in SuperAdmin yet.'];
        }

        $url = 'https://accounts.google.com/o/oauth2/v2/auth?'.http_build_query([
            'client_id' => $cfg['google_client_id'],
            'redirect_uri' => $redirectUri,
            'state' => $state,
            'response_type' => 'code',
            'scope' => 'https://www.googleapis.com/auth/adwords https://www.googleapis.com/auth/userinfo.email',
            'access_type' => 'offline',
            'prompt' => 'consent',
        ]);

        return ['ok' => true, 'url' => $url, 'error' => null];
    }

    /**
     * Exchange OAuth authorization code and auto-provision workspace AdAccount(s) from Meta or Google Ads.
     *
     * @return array{ok: bool, connected: int, message: string}
     */
    public function completeOAuthCallback(
        int $orgId,
        string $platform,
        string $code,
        string $redirectUri,
        ?int $websiteId = null,
        ?int $userId = null
    ): array {
        $cfg = PlatformSetting::adsConfig(false);

        if ($platform === 'meta') {
            $version = (string) ($cfg['meta_marketing_api_version'] ?: 'v21.0');

            try {
                $tokenRes = Http::timeout(15)->get("https://graph.facebook.com/{$version}/oauth/access_token", [
                    'client_id' => $cfg['meta_app_id'],
                    'client_secret' => $cfg['meta_app_secret'],
                    'redirect_uri' => $redirectUri,
                    'code' => $code,
                ]);

                $accessToken = (string) data_get($tokenRes->json(), 'access_token', '');
                if (! $tokenRes->successful() || $accessToken === '') {
                    $err = (string) (data_get($tokenRes->json(), 'error.message') ?: "Meta OAuth HTTP {$tokenRes->status()}");

                    return ['ok' => false, 'connected' => 0, 'message' => "Meta authentication failed: {$err}"];
                }

                // Attempt long-lived token exchange seamlessly
                $longRes = Http::timeout(10)->get("https://graph.facebook.com/{$version}/oauth/access_token", [
                    'grant_type' => 'fb_exchange_token',
                    'client_id' => $cfg['meta_app_id'],
                    'client_secret' => $cfg['meta_app_secret'],
                    'fb_exchange_token' => $accessToken,
                ]);
                if ($longRes->successful() && data_get($longRes->json(), 'access_token')) {
                    $accessToken = (string) data_get($longRes->json(), 'access_token');
                }

                $accRes = Http::timeout(15)->get("https://graph.facebook.com/{$version}/me/adaccounts", [
                    'fields' => 'id,account_id,name,currency,timezone_name,account_status',
                    'access_token' => $accessToken,
                ]);

                $adAccounts = $accRes->successful() ? (array) data_get($accRes->json(), 'data', []) : [];
                $connected = 0;

                foreach ($adAccounts as $row) {
                    if (! is_array($row) || (empty($row['id']) && empty($row['account_id']))) {
                        continue;
                    }
                    $extId = $this->normalizeMetaAccountId((string) ($row['id'] ?? $row['account_id']));
                    $account = AdAccount::withoutGlobalScopes()->firstOrNew([
                        'org_id' => $orgId,
                        'platform' => 'meta',
                        'external_account_id' => $extId,
                    ]);
                    $account->fill([
                        'ad_website_id' => $websiteId ?: $account->ad_website_id,
                        'connection_mode' => 'superadmin',
                        'name' => trim((string) ($row['name'] ?? '')) ?: "Meta Ads ({$extId})",
                        'currency' => strtoupper(trim((string) ($row['currency'] ?? 'USD'))) ?: 'USD',
                        'timezone' => trim((string) ($row['timezone_name'] ?? 'UTC')) ?: 'UTC',
                        'status' => 'connected',
                        'last_synced_at' => now(),
                        'last_error' => null,
                        'created_by' => $account->created_by ?? $userId,
                    ]);
                    $account->setAccessToken($accessToken);
                    $account->save();
                    $connected++;
                }

                if ($connected === 0) {
                    $meRes = Http::timeout(10)->get("https://graph.facebook.com/{$version}/me", [
                        'fields' => 'id,name',
                        'access_token' => $accessToken,
                    ]);
                    $meId = (string) (data_get($meRes->json(), 'id') ?: Str::random(8));
                    $meName = (string) (data_get($meRes->json(), 'name') ?: 'Meta Business Account');

                    $account = AdAccount::withoutGlobalScopes()->firstOrNew([
                        'org_id' => $orgId,
                        'platform' => 'meta',
                        'external_account_id' => "act_{$meId}",
                    ]);
                    $account->fill([
                        'ad_website_id' => $websiteId ?: $account->ad_website_id,
                        'connection_mode' => 'superadmin',
                        'name' => $meName,
                        'currency' => 'USD',
                        'timezone' => 'UTC',
                        'status' => 'connected',
                        'last_synced_at' => now(),
                        'last_error' => null,
                        'created_by' => $account->created_by ?? $userId,
                    ]);
                    $account->setAccessToken($accessToken);
                    $account->save();
                    $connected = 1;
                }

                return [
                    'ok' => true,
                    'connected' => $connected,
                    'message' => "Authenticated with Facebook / Meta! Connected {$connected} Ad Account(s).",
                ];
            } catch (Throwable $e) {
                return ['ok' => false, 'connected' => 0, 'message' => 'Meta OAuth error: '.$e->getMessage()];
            }
        }

        // Google Ads OAuth callback
        try {
            $tokenRes = Http::timeout(15)->asForm()->post('https://oauth2.googleapis.com/token', [
                'client_id' => $cfg['google_client_id'],
                'client_secret' => $cfg['google_client_secret'],
                'code' => $code,
                'redirect_uri' => $redirectUri,
                'grant_type' => 'authorization_code',
            ]);

            $accessToken = (string) data_get($tokenRes->json(), 'access_token', '');
            $refreshToken = (string) data_get($tokenRes->json(), 'refresh_token', '');

            if (! $tokenRes->successful() || $accessToken === '') {
                $err = (string) (data_get($tokenRes->json(), 'error_description') ?: data_get($tokenRes->json(), 'error') ?: "Google OAuth HTTP {$tokenRes->status()}");

                return ['ok' => false, 'connected' => 0, 'message' => "Google authentication failed: {$err}"];
            }

            $userEmail = '';
            $userRes = Http::timeout(10)->withToken($accessToken)->get('https://www.googleapis.com/oauth2/v2/userinfo');
            if ($userRes->successful()) {
                $userEmail = (string) data_get($userRes->json(), 'email', '');
            }

            $customerNames = [];
            if (! empty($cfg['google_developer_token'])) {
                $custRes = Http::timeout(15)
                    ->withToken($accessToken)
                    ->withHeaders(['developer-token' => (string) $cfg['google_developer_token']])
                    ->get('https://googleads.googleapis.com/v18/customers:listAccessibleCustomers');

                if ($custRes->successful()) {
                    $customerNames = (array) data_get($custRes->json(), 'resourceNames', []);
                }
            }

            $connected = 0;
            foreach ($customerNames as $resource) {
                $digits = preg_replace('/\D+/', '', (string) $resource);
                if ($digits === '') {
                    continue;
                }
                $formatted = strlen($digits) === 10
                    ? substr($digits, 0, 3).'-'.substr($digits, 3, 3).'-'.substr($digits, 6)
                    : $digits;

                $account = AdAccount::withoutGlobalScopes()->firstOrNew([
                    'org_id' => $orgId,
                    'platform' => 'google',
                    'external_account_id' => $formatted,
                ]);
                $account->fill([
                    'ad_website_id' => $websiteId ?: $account->ad_website_id,
                    'connection_mode' => 'superadmin',
                    'name' => $userEmail !== '' ? "Google Ads ({$formatted} · {$userEmail})" : "Google Ads ({$formatted})",
                    'currency' => 'USD',
                    'timezone' => 'UTC',
                    'status' => 'connected',
                    'last_synced_at' => now(),
                    'last_error' => null,
                    'created_by' => $account->created_by ?? $userId,
                ]);
                $account->setAccessToken($accessToken);
                if ($refreshToken !== '') {
                    $account->setRefreshToken($refreshToken);
                }
                $account->save();
                $connected++;
            }

            if ($connected === 0) {
                $fallbackId = $userEmail !== '' ? $userEmail : 'google-ads-oauth';
                $account = AdAccount::withoutGlobalScopes()->firstOrNew([
                    'org_id' => $orgId,
                    'platform' => 'google',
                    'external_account_id' => $fallbackId,
                ]);
                $account->fill([
                    'ad_website_id' => $websiteId ?: $account->ad_website_id,
                    'connection_mode' => 'superadmin',
                    'name' => $userEmail !== '' ? "Google Ads ({$userEmail})" : 'Google Ads Account',
                    'currency' => 'USD',
                    'timezone' => 'UTC',
                    'status' => 'connected',
                    'last_synced_at' => now(),
                    'last_error' => null,
                    'created_by' => $account->created_by ?? $userId,
                ]);
                $account->setAccessToken($accessToken);
                if ($refreshToken !== '') {
                    $account->setRefreshToken($refreshToken);
                }
                $account->save();
                $connected = 1;
            }

            return [
                'ok' => true,
                'connected' => $connected,
                'message' => "Authenticated with Google Ads! Connected {$connected} Ad Account(s).",
            ];
        } catch (Throwable $e) {
            return ['ok' => false, 'connected' => 0, 'message' => 'Google OAuth error: '.$e->getMessage()];
        }
    }

    /**
     * Verify a connected website's domain by checking for the Modrix verification token or tracking key in HTML.
     *
     * @return array{verified: bool, message: string}
     */
    public function verifyWebsite(AdWebsite $website): array
    {
        try {
            $response = Http::timeout(8)->get($website->website_url);
            if (! $response->successful()) {
                return [
                    'verified' => false,
                    'message' => "Website returned HTTP {$response->status()}. Check URL or verify DNS/HTML snippet.",
                ];
            }

            $body = $response->body();
            if (str_contains($body, $website->verification_token) || str_contains($body, $website->tracking_key)) {
                $website->update([
                    'is_verified' => true,
                    'verified_at' => now(),
                ]);

                return [
                    'verified' => true,
                    'message' => "Website \"{$website->domain}\" verified successfully.",
                ];
            }

            return [
                'verified' => false,
                'message' => 'Website is reachable, but verification meta tag or tracking script was not found in the HTML.',
            ];
        } catch (Throwable $e) {
            return [
                'verified' => false,
                'message' => 'Could not reach website: '.$e->getMessage(),
            ];
        }
    }

    /**
     * Build copy-paste embed script + meta verification tag for customer websites.
     */
    public function buildEmbedSnippet(AdWebsite $website): string
    {
        $pixelUrl = url("/ads/pixel/{$website->tracking_key}.js");
        $metaLine = "<meta name=\"modrix-ads-verification\" content=\"{$website->verification_token}\" />";
        $scriptLine = "<script src=\"{$pixelUrl}\" defer></script>";

        return "{$metaLine}\n{$scriptLine}";
    }

    /**
     * Dynamically generated browser tracking snippet served from /ads/pixel/{trackingKey}.js.
     */
    public function renderPixelJavascript(AdWebsite $website): string
    {
        $trackEndpoint = json_encode(url("/ads/track/{$website->tracking_key}"));
        $metaPixelId = json_encode($website->meta_pixel_id);
        $googleTagId = json_encode($website->google_tag_id);

        return <<<JS
(function(){
  if (window.__modrixAdsLoaded) return;
  window.__modrixAdsLoaded = true;
  var ENDPOINT = {$trackEndpoint};
  var META_PIXEL = {$metaPixelId};
  var GOOGLE_TAG = {$googleTagId};
  var params = new URLSearchParams(window.location.search);
  var utm = {
    utm_source: params.get('utm_source') || sessionStorage.getItem('modrix_utm_source') || '',
    utm_medium: params.get('utm_medium') || sessionStorage.getItem('modrix_utm_medium') || '',
    utm_campaign: params.get('utm_campaign') || sessionStorage.getItem('modrix_utm_campaign') || '',
    gclid: params.get('gclid') || sessionStorage.getItem('modrix_gclid') || '',
    fbclid: params.get('fbclid') || sessionStorage.getItem('modrix_fbclid') || ''
  };
  ['utm_source','utm_medium','utm_campaign','gclid','fbclid'].forEach(function(k){
    if (utm[k]) try { sessionStorage.setItem('modrix_' + k, utm[k]); } catch(e){}
  });
  function send(eventName, extra){
    var payload = Object.assign({
      event_name: eventName || 'PageView',
      page_url: window.location.href,
      referrer_url: document.referrer || '',
      platform: utm.gclid ? 'google' : (utm.fbclid ? 'meta' : 'website')
    }, utm, extra || {});
    if (navigator.sendBeacon) {
      navigator.sendBeacon(ENDPOINT, new Blob([JSON.stringify(payload)], { type: 'application/json' }));
    } else {
      fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), keepalive: true }).catch(function(){});
    }
    if (META_PIXEL && typeof window.fbq === 'function') {
      try { window.fbq('track', eventName === 'Lead' ? 'Lead' : eventName); } catch(e){}
    }
    if (GOOGLE_TAG && typeof window.gtag === 'function') {
      try { window.gtag('event', eventName === 'Lead' ? 'generate_lead' : 'page_view'); } catch(e){}
    }
  }
  window.ModrixAds = {
    track: function(eventName, data){ send(eventName, data); },
    captureLead: function(lead){ send('Lead', Object.assign({ lead: lead }, lead)); }
  };
  send('PageView', {});
})();
JS;
    }

    /**
     * Sync campaigns & insights from Meta Marketing API or Google Ads API into workspace AdCampaigns.
     *
     * @return array{ok: bool, synced: int, message: string}
     */
    public function syncAdAccount(AdAccount $account): array
    {
        $creds = $this->resolveAccountCredentials($account);

        if ($account->platform === 'meta') {
            if (empty($creds['access_token'])) {
                $account->update(['last_error' => 'Missing Meta API token in SuperAdmin or Workspace Ad Account.']);

                return ['ok' => false, 'synced' => 0, 'message' => 'Missing Meta access token. Configure Meta API in SuperAdmin or supply a custom token.'];
            }

            try {
                $res = Http::timeout(15)->get("https://graph.facebook.com/{$creds['api_version']}/{$creds['account_id']}/campaigns", [
                    'fields' => 'id,name,objective,status,daily_budget,lifetime_budget,insights{impressions,clicks,spend}',
                    'access_token' => $creds['access_token'],
                ]);

                if (! $res->successful()) {
                    $err = (string) (data_get($res->json(), 'error.message') ?: "Meta API HTTP {$res->status()}");
                    $account->update(['status' => 'error', 'last_error' => $err]);

                    return ['ok' => false, 'synced' => 0, 'message' => $err];
                }

                $synced = 0;
                foreach ((array) data_get($res->json(), 'data', []) as $row) {
                    if (! is_array($row) || empty($row['name'])) {
                        continue;
                    }
                    $insight = (array) data_get($row, 'insights.data.0', []);
                    $budgetCents = (float) ($row['daily_budget'] ?? $row['lifetime_budget'] ?? 0);
                    $extId = (string) ($row['id'] ?? '');

                    AdCampaign::withoutGlobalScopes()->updateOrCreate(
                        [
                            'org_id' => $account->org_id,
                            'platform' => 'meta',
                            'external_campaign_id' => $extId !== '' ? $extId : null,
                        ],
                        [
                            'ad_account_id' => $account->id,
                            'ad_website_id' => $account->ad_website_id,
                            'name' => (string) $row['name'],
                            'objective' => $this->normalizeObjective((string) ($row['objective'] ?? 'leads')),
                            'status' => strtolower((string) ($row['status'] ?? 'active')) === 'active' ? 'active' : 'paused',
                            'budget_type' => ! empty($row['lifetime_budget']) ? 'lifetime' : 'daily',
                            'budget_amount' => $budgetCents > 0 ? round($budgetCents / 100, 2) : 0,
                            'currency' => $account->currency,
                            'utm_source' => 'facebook',
                            'utm_medium' => 'paid_social',
                            'utm_campaign' => Str::slug((string) $row['name']),
                            'impressions' => (int) ($insight['impressions'] ?? 0),
                            'clicks' => (int) ($insight['clicks'] ?? 0),
                            'spend' => (float) ($insight['spend'] ?? 0),
                            'last_synced_at' => now(),
                        ]
                    );
                    $synced++;
                }

                $account->update([
                    'status' => 'connected',
                    'last_synced_at' => now(),
                    'last_error' => null,
                ]);

                return ['ok' => true, 'synced' => $synced, 'message' => "Synced {$synced} Meta Ads campaign(s)."];
            } catch (Throwable $e) {
                $account->update(['status' => 'error', 'last_error' => $e->getMessage()]);

                return ['ok' => false, 'synced' => 0, 'message' => $e->getMessage()];
            }
        }

        // Google Ads Sync
        if (empty($creds['developer_token']) || (empty($creds['access_token']) && empty($creds['refresh_token']))) {
            $account->update(['last_error' => 'Missing Google Ads credentials in SuperAdmin or Workspace Ad Account.']);

            return ['ok' => false, 'synced' => 0, 'message' => 'Missing Google Ads Developer Token or OAuth Refresh Token.'];
        }

        try {
            $accessToken = (string) ($creds['access_token'] ?? '');
            if ($accessToken === '' && ! empty($creds['refresh_token'])) {
                $tokenRes = Http::timeout(12)->asForm()->post('https://oauth2.googleapis.com/token', [
                    'client_id' => $creds['client_id'],
                    'client_secret' => $creds['client_secret'],
                    'refresh_token' => $creds['refresh_token'],
                    'grant_type' => 'refresh_token',
                ]);
                $accessToken = (string) data_get($tokenRes->json(), 'access_token', '');
            }

            if ($accessToken === '') {
                $account->update(['status' => 'error', 'last_error' => 'Unable to obtain Google Ads OAuth access token.']);

                return ['ok' => false, 'synced' => 0, 'message' => 'Unable to obtain Google Ads OAuth access token.'];
            }

            $headers = ['developer-token' => $creds['developer_token']];
            if (! empty($creds['manager_customer_id'])) {
                $headers['login-customer-id'] = $creds['manager_customer_id'];
            }

            $res = Http::timeout(15)
                ->withToken($accessToken)
                ->withHeaders($headers)
                ->post("https://googleads.googleapis.com/v18/customers/{$creds['customer_id']}/googleAds:searchStream", [
                    'query' => 'SELECT campaign.id, campaign.name, campaign.status, campaign_budget.amount_micros, metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions FROM campaign LIMIT 50',
                ]);

            if (! $res->successful()) {
                $err = (string) (data_get($res->json(), 'error.message') ?: "Google Ads API HTTP {$res->status()}");
                $account->update(['status' => 'error', 'last_error' => $err]);

                return ['ok' => false, 'synced' => 0, 'message' => $err];
            }

            $synced = 0;
            $chunks = (array) $res->json();
            $results = isset($chunks[0]['results']) ? (array) $chunks[0]['results'] : (array) data_get($chunks, 'results', []);

            foreach ($results as $row) {
                $c = (array) ($row['campaign'] ?? []);
                $m = (array) ($row['metrics'] ?? []);
                $b = (array) ($row['campaignBudget'] ?? []);
                if (empty($c['name'])) {
                    continue;
                }

                AdCampaign::withoutGlobalScopes()->updateOrCreate(
                    [
                        'org_id' => $account->org_id,
                        'platform' => 'google',
                        'external_campaign_id' => (string) ($c['id'] ?? ''),
                    ],
                    [
                        'ad_account_id' => $account->id,
                        'ad_website_id' => $account->ad_website_id,
                        'name' => (string) $c['name'],
                        'objective' => 'leads',
                        'status' => strtoupper((string) ($c['status'] ?? 'ENABLED')) === 'ENABLED' ? 'active' : 'paused',
                        'budget_type' => 'daily',
                        'budget_amount' => isset($b['amountMicros']) ? round(((float) $b['amountMicros']) / 1_000_000, 2) : 0,
                        'currency' => $account->currency,
                        'utm_source' => 'google',
                        'utm_medium' => 'cpc',
                        'utm_campaign' => Str::slug((string) $c['name']),
                        'impressions' => (int) ($m['impressions'] ?? 0),
                        'clicks' => (int) ($m['clicks'] ?? 0),
                        'spend' => isset($m['costMicros']) ? round(((float) $m['costMicros']) / 1_000_000, 2) : 0,
                        'conversions' => (int) round((float) ($m['conversions'] ?? 0)),
                        'last_synced_at' => now(),
                    ]
                );
                $synced++;
            }

            $account->update([
                'status' => 'connected',
                'last_synced_at' => now(),
                'last_error' => null,
            ]);

            return ['ok' => true, 'synced' => $synced, 'message' => "Synced {$synced} Google Ads campaign(s)."];
        } catch (Throwable $e) {
            $account->update(['status' => 'error', 'last_error' => $e->getMessage()]);

            return ['ok' => false, 'synced' => 0, 'message' => $e->getMessage()];
        }
    }

    /**
     * Publish or activate an AdCampaign via its connected Meta/Google AdAccount (or activate locally if draft).
     *
     * @return array{ok: bool, message: string}
     */
    public function publishCampaign(AdCampaign $campaign): array
    {
        $account = $campaign->adAccount;
        if (! $account) {
            $campaign->update(['status' => 'active']);

            return ['ok' => true, 'message' => "Campaign \"{$campaign->name}\" activated for website/UTM tracking."];
        }

        $creds = $this->resolveAccountCredentials($account);

        if ($campaign->platform === 'meta' && ! empty($creds['access_token'])) {
            try {
                $res = Http::timeout(15)->post("https://graph.facebook.com/{$creds['api_version']}/{$creds['account_id']}/campaigns", [
                    'name' => $campaign->name,
                    'objective' => 'OUTCOME_LEADS',
                    'status' => 'ACTIVE',
                    'special_ad_categories' => '[]',
                    'access_token' => $creds['access_token'],
                ]);

                if ($res->successful() && data_get($res->json(), 'id')) {
                    $campaign->update([
                        'external_campaign_id' => (string) data_get($res->json(), 'id'),
                        'status' => 'active',
                        'last_synced_at' => now(),
                    ]);

                    return ['ok' => true, 'message' => "Published \"{$campaign->name}\" to Meta Ads."];
                }

                return ['ok' => false, 'message' => (string) (data_get($res->json(), 'error.message') ?: "Meta publish failed (HTTP {$res->status()}).")];
            } catch (Throwable $e) {
                return ['ok' => false, 'message' => 'Meta publish error: '.$e->getMessage()];
            }
        }

        $campaign->update(['status' => 'active', 'last_synced_at' => now()]);

        return ['ok' => true, 'message' => "Campaign \"{$campaign->name}\" marked Active for tracking."];
    }

    /**
     * Record a conversion/pixel/lead event from a connected website or ad webhook,
     * attributing to matching AdCampaign and optionally auto-creating a CRM Lead.
     *
     * @param  array<string, mixed>  $data
     */
    public function ingestWebsiteEvent(AdWebsite $website, array $data): AdConversionEvent
    {
        return DB::transaction(function () use ($website, $data): AdConversionEvent {
            $eventName = trim((string) ($data['event_name'] ?? 'PageView')) ?: 'PageView';
            $utmSource = trim((string) ($data['utm_source'] ?? ''));
            $utmMedium = trim((string) ($data['utm_medium'] ?? ''));
            $utmCampaign = trim((string) ($data['utm_campaign'] ?? ''));
            $gclid = trim((string) ($data['gclid'] ?? ''));
            $fbclid = trim((string) ($data['fbclid'] ?? ''));
            $conversionValue = (float) ($data['conversion_value'] ?? $data['value'] ?? 0);

            $platform = trim((string) ($data['platform'] ?? ''));
            if (! in_array($platform, AdConversionEvent::PLATFORMS, true)) {
                $platform = $gclid !== '' || str_contains(strtolower($utmSource), 'google')
                    ? 'google'
                    : ($fbclid !== '' || str_contains(strtolower($utmSource), 'facebook') || str_contains(strtolower($utmSource), 'meta')
                        ? 'meta'
                        : 'website');
            }

            $campaign = null;
            if (! empty($data['ad_campaign_id'])) {
                $campaign = AdCampaign::withoutGlobalScopes()
                    ->where('org_id', $website->org_id)
                    ->find((int) $data['ad_campaign_id']);
            } elseif ($utmCampaign !== '') {
                $campaign = AdCampaign::withoutGlobalScopes()
                    ->where('org_id', $website->org_id)
                    ->where('utm_campaign', $utmCampaign)
                    ->first();
            }

            $contact = null;
            $leadPayload = is_array($data['lead'] ?? null) ? $data['lead'] : $data;
            $leadEmail = trim((string) ($leadPayload['email'] ?? $leadPayload['lead_email'] ?? ''));
            $leadName = trim((string) ($leadPayload['name'] ?? $leadPayload['lead_name'] ?? ''));
            $leadPhone = trim((string) ($leadPayload['phone'] ?? $leadPayload['lead_phone'] ?? ''));
            $leadCompany = trim((string) ($leadPayload['company_name'] ?? $leadPayload['company'] ?? ''));

            if ($website->auto_capture_leads && ($leadEmail !== '' || $leadName !== '')) {
                $source = match ($platform) {
                    'meta' => 'meta_ads',
                    'google' => 'google_ads',
                    default => 'website_ads',
                };

                if ($leadEmail !== '') {
                    $contact = Contact::withoutGlobalScopes()
                        ->where('org_id', $website->org_id)
                        ->whereRaw('LOWER(email) = ?', [mb_strtolower($leadEmail)])
                        ->first();
                }

                if (! $contact) {
                    $contact = Contact::withoutGlobalScopes()->create([
                        'org_id' => $website->org_id,
                        'owner_id' => $website->default_owner_id,
                        'name' => $leadName !== '' ? $leadName : Str::before($leadEmail, '@'),
                        'email' => $leadEmail !== '' ? $leadEmail : null,
                        'phone' => $leadPhone !== '' ? $leadPhone : null,
                        'company_name' => $leadCompany !== '' ? $leadCompany : null,
                        'is_lead' => true,
                        'lead_status' => $website->default_lead_status ?: 'new',
                        'lead_score' => $platform === 'website' ? 60 : 75,
                        'source' => $source,
                        'notes' => "Captured via {$website->name} ({$platform}".($utmCampaign ? " · {$utmCampaign}" : '').')',
                    ]);
                }

                if ($website->default_contact_list_id) {
                    $contact->contactLists()->syncWithoutDetaching([
                        $website->default_contact_list_id => [
                            'org_id' => $website->org_id,
                            'subscribed' => true,
                            'added_at' => now(),
                        ],
                    ]);
                }

                Activity::withoutGlobalScopes()->create([
                    'org_id' => $website->org_id,
                    'contact_id' => $contact->id,
                    'actor_id' => $website->default_owner_id,
                    'type' => 'note',
                    'subject' => "Ad Conversion ({$eventName}) from {$website->domain}",
                    'body' => trim("Platform: {$platform}"
                        .($utmCampaign ? " | Campaign: {$utmCampaign}" : '')
                        .($utmSource ? " | Source: {$utmSource}" : '')),
                    'occurred_at' => now(),
                ]);
            }

            $createdDeal = null;
            if ($contact && $website->auto_create_deal) {
                $existingOpenDeal = Deal::withoutGlobalScopes()
                    ->where('org_id', $website->org_id)
                    ->where('contact_id', $contact->id)
                    ->whereNotIn('stage', ['won', 'lost'])
                    ->first();

                $createdDeal = $existingOpenDeal ?: Deal::withoutGlobalScopes()->create([
                    'org_id' => $website->org_id,
                    'contact_id' => $contact->id,
                    'company_id' => $contact->company_id,
                    'owner_id' => $website->default_owner_id ?? $contact->owner_id,
                    'title' => "{$contact->name} — ".($campaign?->name ?: $website->name),
                    'value' => $conversionValue > 0 ? $conversionValue : (float) $website->default_deal_value,
                    'stage' => 'lead',
                    'probability' => 20,
                    'position' => ((int) Deal::withoutGlobalScopes()->where('org_id', $website->org_id)->where('stage', 'lead')->max('position')) + 1,
                ]);
            }

            $capiForwarded = false;
            if ($website->meta_capi_enabled && $website->meta_pixel_id && in_array($eventName, ['Lead', 'Purchase', 'CompleteRegistration'], true)) {
                $capiForwarded = $this->forwardToMetaCapi($website, $eventName, $leadEmail, $conversionValue);
            }

            $event = AdConversionEvent::withoutGlobalScopes()->create([
                'org_id' => $website->org_id,
                'ad_website_id' => $website->id,
                'ad_campaign_id' => $campaign?->id,
                'contact_id' => $contact?->id,
                'deal_id' => $createdDeal?->id,
                'platform' => $platform,
                'event_name' => $eventName,
                'external_event_id' => $data['external_event_id'] ?? ('evt_'.Str::random(16)),
                'utm_source' => $utmSource ?: null,
                'utm_medium' => $utmMedium ?: null,
                'utm_campaign' => $utmCampaign ?: null,
                'gclid' => $gclid ?: null,
                'fbclid' => $fbclid ?: null,
                'page_url' => $data['page_url'] ?? $website->website_url,
                'referrer_url' => $data['referrer_url'] ?? null,
                'conversion_value' => $conversionValue,
                'currency' => (string) ($data['currency'] ?? 'USD'),
                'payload' => $data,
                'capi_forwarded' => $capiForwarded,
                'google_ec_forwarded' => false,
                'occurred_at' => now(),
            ]);

            $website->increment('events_count');
            if ($contact) {
                $website->increment('leads_captured');
            }
            $website->update(['last_event_at' => now()]);

            if ($campaign) {
                if ($eventName !== 'PageView') {
                    $campaign->increment('conversions');
                }
                if ($contact) {
                    $campaign->increment('leads_count');
                }
                if ($conversionValue > 0) {
                    $campaign->update([
                        'revenue_attributed' => round((float) $campaign->revenue_attributed + $conversionValue, 2),
                    ]);
                }
            }

            return $event;
        });
    }

    /**
     * Closed-loop revenue attribution: when a CRM Deal tied to an ad-captured contact is marked Won,
     * attribute the Deal value to the originating AdCampaign and optionally push Purchase to Meta CAPI.
     */
    public function recordOfflineDealWon(Deal $deal): ?AdConversionEvent
    {
        if (! $deal->contact_id) {
            return null;
        }

        $alreadyAttributed = AdConversionEvent::withoutGlobalScopes()
            ->where('org_id', $deal->org_id)
            ->where('deal_id', $deal->id)
            ->where('event_name', 'Purchase')
            ->exists();

        if ($alreadyAttributed) {
            return null;
        }

        $originEvent = AdConversionEvent::withoutGlobalScopes()
            ->where('org_id', $deal->org_id)
            ->where('contact_id', $deal->contact_id)
            ->where(function ($q) {
                $q->whereNotNull('ad_campaign_id')->orWhereNotNull('ad_website_id');
            })
            ->latest('id')
            ->first();

        if (! $originEvent) {
            return null;
        }

        $dealValue = round((float) $deal->value, 2);
        $website = $originEvent->ad_website_id
            ? AdWebsite::withoutGlobalScopes()->find($originEvent->ad_website_id)
            : null;
        $campaign = $originEvent->ad_campaign_id
            ? AdCampaign::withoutGlobalScopes()->find($originEvent->ad_campaign_id)
            : null;
        $contact = Contact::withoutGlobalScopes()->find($deal->contact_id);

        $capiForwarded = false;
        if ($website && $website->meta_capi_enabled && $website->meta_pixel_id) {
            $capiForwarded = $this->forwardToMetaCapi(
                $website,
                'Purchase',
                (string) ($contact?->email ?? ''),
                $dealValue
            );
        }

        $purchaseEvent = AdConversionEvent::withoutGlobalScopes()->create([
            'org_id' => $deal->org_id,
            'ad_website_id' => $website?->id,
            'ad_campaign_id' => $campaign?->id,
            'contact_id' => $deal->contact_id,
            'deal_id' => $deal->id,
            'platform' => $originEvent->platform,
            'event_name' => 'Purchase',
            'external_event_id' => 'deal_'.$deal->id.'_'.Str::random(8),
            'utm_source' => $originEvent->utm_source,
            'utm_medium' => $originEvent->utm_medium,
            'utm_campaign' => $originEvent->utm_campaign,
            'gclid' => $originEvent->gclid,
            'fbclid' => $originEvent->fbclid,
            'page_url' => $originEvent->page_url,
            'conversion_value' => $dealValue,
            'currency' => 'USD',
            'payload' => ['source' => 'crm_deal_won', 'deal_title' => $deal->title],
            'capi_forwarded' => $capiForwarded,
            'google_ec_forwarded' => false,
            'occurred_at' => now(),
        ]);

        if ($campaign) {
            $campaign->increment('conversions');
            if ($dealValue > 0) {
                $campaign->update([
                    'revenue_attributed' => round((float) $campaign->revenue_attributed + $dealValue, 2),
                ]);
            }
        }

        return $purchaseEvent;
    }

    /**
     * Sync a CRM ContactList to a Meta Custom Audience or Google Ads Customer Match list using SHA-256 hashing.
     */
    public function syncAudienceFromContactList(
        AdAccount $account,
        ContactList $list,
        string $audienceName,
        ?int $userId = null
    ): AdAudienceSync {
        $contacts = $list->subscribedContacts()
            ->get(['contacts.id', 'contacts.email', 'contacts.phone', 'contacts.name']);

        $hashedEmails = $contacts
            ->pluck('email')
            ->filter(fn ($e) => is_string($e) && trim($e) !== '')
            ->map(fn ($e) => hash('sha256', mb_strtolower(trim($e))))
            ->values()
            ->all();

        $creds = $this->resolveAccountCredentials($account);
        $externalId = null;
        $status = 'synced';
        $lastError = null;

        if ($account->platform === 'meta' && ! empty($creds['access_token'])) {
            try {
                $createRes = Http::timeout(15)->post("https://graph.facebook.com/{$creds['api_version']}/{$creds['account_id']}/customaudiences", [
                    'name' => $audienceName,
                    'subtype' => 'CUSTOM',
                    'description' => "Synced from ModrixCRM list: {$list->name}",
                    'customer_file_source' => 'USER_PROVIDED_ONLY',
                    'access_token' => $creds['access_token'],
                ]);

                if ($createRes->successful() && data_get($createRes->json(), 'id')) {
                    $externalId = (string) data_get($createRes->json(), 'id');
                    if ($hashedEmails !== []) {
                        Http::timeout(15)->post("https://graph.facebook.com/{$creds['api_version']}/{$externalId}/users", [
                            'payload' => json_encode([
                                'schema' => ['EMAIL'],
                                'data' => array_map(fn ($h) => [$h], $hashedEmails),
                            ]),
                            'access_token' => $creds['access_token'],
                        ]);
                    }
                } else {
                    $status = 'error';
                    $lastError = (string) (data_get($createRes->json(), 'error.message') ?: "Meta Audience HTTP {$createRes->status()}");
                }
            } catch (Throwable $e) {
                $status = 'error';
                $lastError = $e->getMessage();
            }
        } elseif ($account->platform === 'google' && ! empty($creds['developer_token'])) {
            try {
                $accessToken = (string) ($creds['access_token'] ?? '');
                if ($accessToken === '' && ! empty($creds['refresh_token'])) {
                    $tok = Http::timeout(12)->asForm()->post('https://oauth2.googleapis.com/token', [
                        'client_id' => $creds['client_id'],
                        'client_secret' => $creds['client_secret'],
                        'refresh_token' => $creds['refresh_token'],
                        'grant_type' => 'refresh_token',
                    ]);
                    $accessToken = (string) data_get($tok->json(), 'access_token', '');
                }

                if ($accessToken !== '') {
                    $res = Http::timeout(15)
                        ->withToken($accessToken)
                        ->withHeaders(['developer-token' => $creds['developer_token']])
                        ->post("https://googleads.googleapis.com/v18/customers/{$creds['customer_id']}/userLists:mutate", [
                            'operations' => [[
                                'create' => [
                                    'name' => $audienceName,
                                    'description' => "CRM List: {$list->name}",
                                    'crmBasedUserList' => ['uploadKeyType' => 'CONTACT_INFO'],
                                ],
                            ]],
                        ]);

                    if ($res->successful()) {
                        $externalId = (string) (data_get($res->json(), 'results.0.resourceName') ?: 'google_list_created');
                    } else {
                        $status = 'error';
                        $lastError = (string) (data_get($res->json(), 'error.message') ?: "Google UserList HTTP {$res->status()}");
                    }
                }
            } catch (Throwable $e) {
                $status = 'error';
                $lastError = $e->getMessage();
            }
        } else {
            // Prepare & stage SHA-256 audience hash manifest ready for platform OAuth push
            $externalId = 'staged_'.Str::random(12);
        }

        return AdAudienceSync::withoutGlobalScopes()->create([
            'org_id' => $account->org_id,
            'contact_list_id' => $list->id,
            'ad_account_id' => $account->id,
            'platform' => $account->platform,
            'audience_name' => $audienceName,
            'external_audience_id' => $externalId,
            'matched_count' => count($hashedEmails),
            'status' => $status,
            'last_error' => $lastError,
            'synced_at' => now(),
            'created_by' => $userId,
        ]);
    }

    public function replayCapiEvent(AdConversionEvent $event): bool
    {
        $website = $event->website;
        if (! $website || ! $website->meta_pixel_id) {
            return false;
        }

        $email = (string) ($event->contact?->email ?? data_get($event->payload, 'email', ''));
        $forwarded = $this->forwardToMetaCapi($website, $event->event_name, $email, (float) $event->conversion_value);
        if ($forwarded) {
            $event->update(['capi_forwarded' => true]);
        }

        return $forwarded;
    }

    /**
     * Generate AI-assisted Facebook / Google Ad copy (3 A/B test variants) using the workspace/SuperAdmin AI provider.
     *
     * @param  array<string, mixed>  $params
     * @return array{
     *     headline: string,
     *     primary_text: string,
     *     call_to_action: string,
     *     provider: string,
     *     variants: list<array{angle: string, headline: string, primary_text: string, call_to_action: string}>
     * }
     */
    public function generateAdCopy(Organization $org, array $params): array
    {
        $platform = (string) ($params['platform'] ?? 'meta');
        $productOrOffer = trim((string) ($params['offer'] ?? $params['name'] ?? $org->name));
        $objective = trim((string) ($params['objective'] ?? 'leads'));
        $website = trim((string) ($params['website_url'] ?? ''));

        $prompt = "Generate 3 distinct A/B test {$platform} ad copy variants for organization \"{$org->name}\". "
            ."Offer/Campaign: \"{$productOrOffer}\". Objective: {$objective}. Landing URL: {$website}. "
            .'Return ONLY JSON with key "variants": array of 3 objects, each having "angle" (e.g. ROI/Urgency/Social Proof), "headline" (max 45 chars), "primary_text" (1-2 persuasive sentences), and "call_to_action" (one of LEARN_MORE, SIGN_UP, GET_QUOTE, BOOK_NOW).';

        $res = $this->ai->promptForWorkspace(
            $org,
            'You are a performance marketing strategist. Return strictly valid JSON.',
            $prompt,
            ['timeout' => 15, 'temperature' => 0.6, 'json_mode' => true]
        );

        if ($res['ok'] && is_string($res['content'])) {
            $clean = preg_replace('/^```(?:json)?\s*|\s*```$/m', '', trim($res['content'])) ?? $res['content'];
            $decoded = json_decode(trim($clean), true);
            $rawVariants = is_array($decoded['variants'] ?? null) ? $decoded['variants'] : [];
            $variants = [];
            foreach ($rawVariants as $v) {
                if (is_array($v) && ! empty($v['headline']) && ! empty($v['primary_text'])) {
                    $variants[] = [
                        'angle' => (string) ($v['angle'] ?? 'Variant'),
                        'headline' => Str::limit((string) $v['headline'], 60, ''),
                        'primary_text' => (string) $v['primary_text'],
                        'call_to_action' => (string) ($v['call_to_action'] ?? 'LEARN_MORE'),
                    ];
                }
            }
            if ($variants !== []) {
                return [
                    'headline' => $variants[0]['headline'],
                    'primary_text' => $variants[0]['primary_text'],
                    'call_to_action' => $variants[0]['call_to_action'],
                    'provider' => $res['provider'],
                    'variants' => $variants,
                ];
            }
        }

        $defaultCta = $platform === 'google' ? 'GET_QUOTE' : 'SIGN_UP';
        $fallbackVariants = [
            [
                'angle' => 'Speed & ROI',
                'headline' => Str::limit("Grow Faster with {$productOrOffer}", 45, ''),
                'primary_text' => "Discover how {$org->name} helps teams convert more leads with {$productOrOffer}. Launch in minutes.",
                'call_to_action' => $defaultCta,
            ],
            [
                'angle' => 'Problem / Solution',
                'headline' => Str::limit("Stop Losing Leads — {$productOrOffer}", 45, ''),
                'primary_text' => "Capture every high-intent prospect and track full ROI inside {$org->name} automatically.",
                'call_to_action' => 'LEARN_MORE',
            ],
            [
                'angle' => 'Limited Demo Offer',
                'headline' => Str::limit("Book Your {$productOrOffer} Demo", 45, ''),
                'primary_text' => "See {$productOrOffer} live with a tailored walkthrough for your team. Claim priority onboarding today.",
                'call_to_action' => 'BOOK_NOW',
            ],
        ];

        return [
            'headline' => $fallbackVariants[0]['headline'],
            'primary_text' => $fallbackVariants[0]['primary_text'],
            'call_to_action' => $fallbackVariants[0]['call_to_action'],
            'provider' => 'modrix-local',
            'variants' => $fallbackVariants,
        ];
    }

    private function forwardToMetaCapi(AdWebsite $website, string $eventName, string $email, float $value): bool
    {
        $cfg = PlatformSetting::adsConfig(false);
        $token = (string) ($cfg['meta_system_user_token'] ?? '');
        if ($token === '') {
            $metaAccount = AdAccount::withoutGlobalScopes()
                ->where('org_id', $website->org_id)
                ->where('platform', 'meta')
                ->where('status', 'connected')
                ->first();
            $token = $metaAccount?->decryptedAccessToken() ?? '';
        }

        if ($token === '' || ! $cfg['enabled'] || ! $cfg['meta_enabled']) {
            return false;
        }

        try {
            $version = (string) ($cfg['meta_marketing_api_version'] ?: 'v21.0');
            $userData = $email !== '' ? ['em' => [hash('sha256', mb_strtolower($email))]] : [];
            $payload = [
                'data' => [[
                    'event_name' => $eventName,
                    'event_time' => time(),
                    'action_source' => 'website',
                    'user_data' => $userData,
                    'custom_data' => ['value' => $value, 'currency' => 'USD'],
                ]],
                'access_token' => $token,
            ];
            if (! empty($website->meta_test_event_code)) {
                $payload['test_event_code'] = $website->meta_test_event_code;
            }

            $res = Http::timeout(8)->post("https://graph.facebook.com/{$version}/{$website->meta_pixel_id}/events", $payload);

            return $res->successful();
        } catch (Throwable) {
            return false;
        }
    }

    private function pickSecret(mixed $incoming, string $stored): string
    {
        if (is_string($incoming)) {
            $trimmed = trim($incoming);
            if ($trimmed !== '' && ! str_starts_with($trimmed, '••••')) {
                return $trimmed;
            }
        }

        return $stored;
    }

    private function normalizeMetaAccountId(string $id): string
    {
        $trimmed = trim($id);

        return str_starts_with($trimmed, 'act_') ? $trimmed : "act_{$trimmed}";
    }

    private function normalizeObjective(string $objective): string
    {
        $lower = strtolower($objective);
        if (str_contains($lower, 'lead')) {
            return 'leads';
        }
        if (str_contains($lower, 'sale') || str_contains($lower, 'purchase')) {
            return 'sales';
        }
        if (str_contains($lower, 'traffic') || str_contains($lower, 'click')) {
            return 'traffic';
        }
        if (str_contains($lower, 'aware') || str_contains($lower, 'reach')) {
            return 'awareness';
        }

        return 'conversions';
    }
}

<?php

namespace App\Http\Controllers;

use App\Models\CalendarConnection;
use App\Models\EmailConnection;
use App\Models\Event;
use App\Models\PlatformSetting;
use App\Models\SyncedEmail;
use App\Services\AuditService;
use App\Services\CalendarSyncService;
use App\Services\EmailSyncService;
use App\Support\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class SyncIntegrationsController extends Controller
{
    public function __construct(
        private readonly CalendarSyncService $calendarSync,
        private readonly EmailSyncService $emailSync,
        private readonly AuditService $audit,
    ) {}

    public function storeCalendar(Request $request): JsonResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $request->validate([
            'provider' => ['required', Rule::in(CalendarConnection::PROVIDERS)],
            'name' => ['required', 'string', 'max:120'],
            'account_email' => ['nullable', 'email', 'max:190'],
            'external_calendar_id' => ['nullable', 'string', 'max:255'],
            'feed_url' => ['nullable', 'string', 'max:2000'],
            'sync_direction' => ['nullable', Rule::in(CalendarConnection::DIRECTIONS)],
            'default_event_type' => ['nullable', Rule::in(Event::TYPES)],
            'sync_interval_minutes' => ['nullable', 'integer', 'min:5', 'max:1440'],
            'client_id' => ['nullable', 'string', 'max:500'],
            'client_secret' => ['nullable', 'string', 'max:500'],
            'tenant_id' => ['nullable', 'string', 'max:120'],
            'access_token' => ['nullable', 'string', 'max:4000'],
            'refresh_token' => ['nullable', 'string', 'max:4000'],
        ]);

        $creds = array_filter([
            'client_id' => $validated['client_id'] ?? null,
            'client_secret' => $validated['client_secret'] ?? null,
            'tenant_id' => $validated['tenant_id'] ?? 'common',
            'access_token' => $validated['access_token'] ?? null,
            'refresh_token' => $validated['refresh_token'] ?? null,
        ], fn ($v) => $v !== null && $v !== '');

        $hasImmediateCreds = filled($validated['feed_url'] ?? null)
            || filled($creds['access_token'] ?? null)
            || filled($creds['refresh_token'] ?? null);

        $connection = CalendarConnection::create([
            'org_id' => $orgId,
            'user_id' => $request->user()?->id,
            'provider' => $validated['provider'],
            'name' => $validated['name'],
            'account_email' => $validated['account_email'] ?? null,
            'external_calendar_id' => $validated['external_calendar_id'] ?? 'primary',
            'feed_url' => $validated['feed_url'] ?? null,
            'sync_direction' => $validated['sync_direction'] ?? 'pull',
            'default_event_type' => $validated['default_event_type'] ?? 'meeting',
            'sync_interval_minutes' => $validated['sync_interval_minutes'] ?? 15,
            'credentials' => $creds ?: null,
            'status' => $hasImmediateCreds ? 'pending' : 'pending',
            'is_active' => true,
        ]);

        $this->audit->record('calendar_connection.created', 'calendar_connection', $connection->id, [
            'provider' => $connection->provider,
            'name' => $connection->name,
        ]);

        return response()->json([
            'connection' => $connection->toSafeArray(),
            'message' => "Calendar connection '{$connection->name}' saved.",
        ], 201);
    }

    public function updateCalendar(Request $request, CalendarConnection $connection): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            'account_email' => ['nullable', 'email', 'max:190'],
            'external_calendar_id' => ['nullable', 'string', 'max:255'],
            'feed_url' => ['nullable', 'string', 'max:2000'],
            'sync_direction' => ['nullable', Rule::in(CalendarConnection::DIRECTIONS)],
            'default_event_type' => ['nullable', Rule::in(Event::TYPES)],
            'sync_interval_minutes' => ['nullable', 'integer', 'min:5', 'max:1440'],
            'client_id' => ['nullable', 'string', 'max:500'],
            'client_secret' => ['nullable', 'string', 'max:500'],
            'tenant_id' => ['nullable', 'string', 'max:120'],
            'access_token' => ['nullable', 'string', 'max:4000'],
            'refresh_token' => ['nullable', 'string', 'max:4000'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $creds = $connection->credentials ?? [];
        foreach (['client_id', 'client_secret', 'tenant_id', 'access_token', 'refresh_token'] as $key) {
            if (array_key_exists($key, $validated) && filled($validated[$key])) {
                $creds[$key] = $validated[$key];
            }
            unset($validated[$key]);
        }

        $connection->update([
            ...$validated,
            'credentials' => $creds ?: null,
        ]);

        return response()->json([
            'connection' => $connection->fresh()->toSafeArray(),
            'message' => "Calendar connection '{$connection->name}' updated.",
        ]);
    }

    public function toggleCalendar(CalendarConnection $connection): JsonResponse
    {
        $nextActive = ! $connection->is_active;
        $connection->update([
            'is_active' => $nextActive,
            'status' => $nextActive ? ($connection->last_synced_at ? 'connected' : 'pending') : 'paused',
        ]);

        return response()->json([
            'connection' => $connection->fresh()->toSafeArray(),
            'message' => $nextActive ? 'Calendar sync resumed.' : 'Calendar sync paused.',
        ]);
    }

    public function testCalendar(CalendarConnection $connection): JsonResponse
    {
        $result = $this->calendarSync->testConnection($connection);

        return response()->json([
            ...$result,
            'connection' => $connection->fresh()->toSafeArray(),
        ], $result['ok'] ? 200 : 422);
    }

    public function syncCalendar(CalendarConnection $connection): JsonResponse
    {
        $result = $this->calendarSync->syncConnection($connection);

        return response()->json([
            ...$result,
            'connection' => $connection->fresh()->toSafeArray(),
        ], $result['ok'] ? 200 : 422);
    }

    public function syncAllCalendars(): RedirectResponse|JsonResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $result = $this->calendarSync->syncAllForOrg($orgId);

        if (request()->expectsJson()) {
            return response()->json($result);
        }

        if (! empty($result['errors'])) {
            return redirect()->back()->with(
                'success',
                "Synced {$result['total_synced']} event(s) with ".count($result['errors']).' warning(s): '.implode('; ', $result['errors'])
            );
        }

        return redirect()->back()->with(
            'success',
            "Synced {$result['total_synced']} event(s) across {$result['connections']} active calendar connection(s)."
        );
    }

    public function destroyCalendar(CalendarConnection $connection): JsonResponse
    {
        $name = $connection->name;
        $connection->delete();

        $this->audit->record('calendar_connection.deleted', 'calendar_connection', $connection->id, [
            'name' => $name,
        ]);

        return response()->json(['message' => "Calendar connection '{$name}' removed."]);
    }

    public function storeEmail(Request $request): JsonResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $request->validate([
            'provider' => ['required', Rule::in(EmailConnection::PROVIDERS)],
            'name' => ['required', 'string', 'max:120'],
            'email_address' => ['required', 'email', 'max:190'],
            'auth_type' => ['required', Rule::in(EmailConnection::AUTH_TYPES)],
            'imap_host' => ['nullable', 'string', 'max:190'],
            'imap_port' => ['nullable', 'integer', 'min:1', 'max:65535'],
            'imap_encryption' => ['nullable', Rule::in(['ssl', 'tls', 'none'])],
            'smtp_host' => ['nullable', 'string', 'max:190'],
            'smtp_port' => ['nullable', 'integer', 'min:1', 'max:65535'],
            'smtp_encryption' => ['nullable', Rule::in(['ssl', 'tls', 'none'])],
            'folder' => ['nullable', 'string', 'max:80'],
            'sync_interval_minutes' => ['nullable', 'integer', 'min:5', 'max:1440'],
            'auto_log_to_contacts' => ['nullable', 'boolean'],
            'auto_create_leads' => ['nullable', 'boolean'],
            'password' => ['nullable', 'string', 'max:500'],
            'client_id' => ['nullable', 'string', 'max:500'],
            'client_secret' => ['nullable', 'string', 'max:500'],
            'tenant_id' => ['nullable', 'string', 'max:120'],
            'access_token' => ['nullable', 'string', 'max:4000'],
            'refresh_token' => ['nullable', 'string', 'max:4000'],
        ]);

        $defaults = EmailConnection::providerDefaults($validated['provider']);

        $creds = array_filter([
            'password' => $validated['password'] ?? null,
            'client_id' => $validated['client_id'] ?? null,
            'client_secret' => $validated['client_secret'] ?? null,
            'tenant_id' => $validated['tenant_id'] ?? 'common',
            'access_token' => $validated['access_token'] ?? null,
            'refresh_token' => $validated['refresh_token'] ?? null,
        ], fn ($v) => $v !== null && $v !== '');

        $connection = EmailConnection::create([
            'org_id' => $orgId,
            'user_id' => $request->user()?->id,
            'provider' => $validated['provider'],
            'name' => $validated['name'],
            'email_address' => strtolower(trim($validated['email_address'])),
            'auth_type' => $validated['auth_type'],
            'imap_host' => ! empty($validated['imap_host']) ? $validated['imap_host'] : $defaults['imap_host'],
            'imap_port' => $validated['imap_port'] ?? $defaults['imap_port'],
            'imap_encryption' => $validated['imap_encryption'] ?? $defaults['imap_encryption'],
            'smtp_host' => ! empty($validated['smtp_host']) ? $validated['smtp_host'] : $defaults['smtp_host'],
            'smtp_port' => $validated['smtp_port'] ?? $defaults['smtp_port'],
            'smtp_encryption' => $validated['smtp_encryption'] ?? $defaults['smtp_encryption'],
            'folder' => ! empty($validated['folder']) ? $validated['folder'] : 'INBOX',
            'sync_interval_minutes' => $validated['sync_interval_minutes'] ?? 10,
            'auto_log_to_contacts' => (bool) ($validated['auto_log_to_contacts'] ?? true),
            'auto_create_leads' => (bool) ($validated['auto_create_leads'] ?? false),
            'credentials' => $creds ?: null,
            'status' => 'pending',
            'is_active' => true,
        ]);

        $this->audit->record('email_connection.created', 'email_connection', $connection->id, [
            'provider' => $connection->provider,
            'email_address' => $connection->email_address,
        ]);

        return response()->json([
            'connection' => $connection->toSafeArray(),
            'message' => "Email sync connection '{$connection->name}' saved.",
        ], 201);
    }

    public function updateEmail(Request $request, EmailConnection $connection): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            'email_address' => ['sometimes', 'required', 'email', 'max:190'],
            'auth_type' => ['sometimes', Rule::in(EmailConnection::AUTH_TYPES)],
            'imap_host' => ['nullable', 'string', 'max:190'],
            'imap_port' => ['nullable', 'integer', 'min:1', 'max:65535'],
            'imap_encryption' => ['nullable', Rule::in(['ssl', 'tls', 'none'])],
            'smtp_host' => ['nullable', 'string', 'max:190'],
            'smtp_port' => ['nullable', 'integer', 'min:1', 'max:65535'],
            'smtp_encryption' => ['nullable', Rule::in(['ssl', 'tls', 'none'])],
            'folder' => ['nullable', 'string', 'max:80'],
            'sync_interval_minutes' => ['nullable', 'integer', 'min:5', 'max:1440'],
            'auto_log_to_contacts' => ['nullable', 'boolean'],
            'auto_create_leads' => ['nullable', 'boolean'],
            'password' => ['nullable', 'string', 'max:500'],
            'client_id' => ['nullable', 'string', 'max:500'],
            'client_secret' => ['nullable', 'string', 'max:500'],
            'tenant_id' => ['nullable', 'string', 'max:120'],
            'access_token' => ['nullable', 'string', 'max:4000'],
            'refresh_token' => ['nullable', 'string', 'max:4000'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $creds = $connection->credentials ?? [];
        foreach (['password', 'client_id', 'client_secret', 'tenant_id', 'access_token', 'refresh_token'] as $key) {
            if (array_key_exists($key, $validated) && filled($validated[$key])) {
                $creds[$key] = $validated[$key];
            }
            unset($validated[$key]);
        }

        $connection->update([
            ...$validated,
            'credentials' => $creds ?: null,
        ]);

        return response()->json([
            'connection' => $connection->fresh()->toSafeArray(),
            'message' => "Email connection '{$connection->name}' updated.",
        ]);
    }

    public function toggleEmail(EmailConnection $connection): JsonResponse
    {
        $nextActive = ! $connection->is_active;
        $connection->update([
            'is_active' => $nextActive,
            'status' => $nextActive ? ($connection->last_synced_at ? 'connected' : 'pending') : 'paused',
        ]);

        return response()->json([
            'connection' => $connection->fresh()->toSafeArray(),
            'message' => $nextActive ? 'Email sync resumed.' : 'Email sync paused.',
        ]);
    }

    public function testEmail(EmailConnection $connection): JsonResponse
    {
        $result = $this->emailSync->testConnection($connection);

        return response()->json([
            ...$result,
            'connection' => $connection->fresh()->toSafeArray(),
        ], $result['ok'] ? 200 : 422);
    }

    public function syncEmail(EmailConnection $connection): JsonResponse
    {
        $result = $this->emailSync->syncConnection($connection);

        return response()->json([
            ...$result,
            'connection' => $connection->fresh()->toSafeArray(),
        ], $result['ok'] ? 200 : 422);
    }

    public function destroyEmail(EmailConnection $connection): JsonResponse
    {
        $name = $connection->name;
        $connection->delete();

        $this->audit->record('email_connection.deleted', 'email_connection', $connection->id, [
            'name' => $name,
        ]);

        return response()->json(['message' => "Email connection '{$name}' removed."]);
    }

    public function emailMessages(EmailConnection $connection): JsonResponse
    {
        $messages = SyncedEmail::query()
            ->where('email_connection_id', $connection->id)
            ->with('contact:id,name,email')
            ->latest('sent_at')
            ->limit(30)
            ->get();

        return response()->json([
            'messages' => $messages,
        ]);
    }

    /**
     * Initiate OAuth2 redirect for Google (Gmail / Google Calendar) or Microsoft (Outlook).
     */
    public function oauthRedirect(Request $request, string $provider): RedirectResponse
    {
        abort_unless(in_array($provider, ['google', 'outlook'], true), 404);

        $kind = $request->string('kind')->toString() === 'email' ? 'email' : 'calendar';
        $connectionId = $request->integer('connection_id');

        $connection = $kind === 'email'
            ? EmailConnection::query()->findOrFail($connectionId)
            : CalendarConnection::query()->findOrFail($connectionId);

        $creds = $connection->credentials ?? [];
        [$clientId, , $tenantId] = $this->resolveOAuthCredentials($provider, $creds);

        if (! $clientId) {
            return redirect('/setup?section=integrations')
                ->with('error', 'Missing OAuth Client ID. Add your OAuth Client ID & Secret in Setup Configuration or Platform OAuth settings first.');
        }

        $state = Str::random(32);
        $request->session()->put('sync_oauth_state', [
            'state' => $state,
            'provider' => $provider,
            'kind' => $kind,
            'connection_id' => $connection->id,
        ]);

        $redirectUri = url("/integrations/oauth/{$provider}/callback");

        if ($provider === 'google') {
            $scope = $kind === 'email'
                ? 'https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/userinfo.email'
                : 'https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/userinfo.email';

            $url = 'https://accounts.google.com/o/oauth2/v2/auth?'.http_build_query([
                'client_id' => $clientId,
                'redirect_uri' => $redirectUri,
                'response_type' => 'code',
                'scope' => $scope,
                'access_type' => 'offline',
                'prompt' => 'consent',
                'state' => $state,
            ]);

            return redirect()->away($url);
        }

        $scope = $kind === 'email'
            ? 'offline_access Mail.Read User.Read'
            : 'offline_access Calendars.ReadWrite User.Read';

        $url = "https://login.microsoftonline.com/{$tenantId}/oauth2/v2.0/authorize?".http_build_query([
            'client_id' => $clientId,
            'redirect_uri' => $redirectUri,
            'response_type' => 'code',
            'scope' => $scope,
            'response_mode' => 'query',
            'state' => $state,
        ]);

        return redirect()->away($url);
    }

    /**
     * Handle OAuth2 callback from Google or Microsoft and store encrypted tokens.
     */
    public function oauthCallback(Request $request, string $provider): RedirectResponse
    {
        abort_unless(in_array($provider, ['google', 'outlook'], true), 404);

        $sessionState = $request->session()->pull('sync_oauth_state');
        if (! is_array($sessionState) || $request->string('state')->toString() !== ($sessionState['state'] ?? '')) {
            return redirect('/setup?section=integrations')->with('error', 'Invalid OAuth state. Please try connecting again.');
        }

        if ($request->filled('error')) {
            return redirect('/setup?section=integrations')->with('error', 'OAuth denied: '.$request->string('error_description', $request->string('error')->toString())->toString());
        }

        $kind = $sessionState['kind'] ?? 'calendar';
        $connection = $kind === 'email'
            ? EmailConnection::query()->findOrFail((int) $sessionState['connection_id'])
            : CalendarConnection::query()->findOrFail((int) $sessionState['connection_id']);

        $creds = $connection->credentials ?? [];
        [$clientId, $clientSecret, $tenantId] = $this->resolveOAuthCredentials($provider, $creds);
        $redirectUri = url("/integrations/oauth/{$provider}/callback");

        $tokenEndpoint = $provider === 'google'
            ? 'https://oauth2.googleapis.com/token'
            : "https://login.microsoftonline.com/{$tenantId}/oauth2/v2.0/token";

        $res = Http::asForm()->timeout(15)->post($tokenEndpoint, [
            'client_id' => $clientId,
            'client_secret' => $clientSecret,
            'code' => $request->string('code')->toString(),
            'redirect_uri' => $redirectUri,
            'grant_type' => 'authorization_code',
        ]);

        if (! $res->successful() || ! $res->json('access_token')) {
            $connection->update([
                'status' => 'error',
                'last_error' => 'OAuth token exchange failed: '.($res->json('error_description') ?? $res->status()),
            ]);

            return redirect('/setup?section=integrations')->with('error', 'OAuth token exchange failed.');
        }

        $creds['access_token'] = $res->json('access_token');
        if ($res->json('refresh_token')) {
            $creds['refresh_token'] = $res->json('refresh_token');
        }
        $creds['token_expires_at'] = now()->addSeconds((int) $res->json('expires_in', 3600) - 60)->toIso8601String();

        $connection->update([
            'credentials' => $creds,
            'status' => 'connected',
            'last_error' => null,
        ]);

        return redirect('/setup?section=integrations')->with('success', "Connected {$connection->name} via {$provider} OAuth!");
    }

    /**
     * @param  array<string, mixed>  $creds
     * @return array{0: string, 1: string, 2: string}
     */
    private function resolveOAuthCredentials(string $provider, array $creds): array
    {
        $platform = PlatformSetting::oauthConfig(false);

        if ($provider === 'google') {
            $platformActive = (bool) (($platform['google_enabled'] ?? false) && ($platform['google_sync_enabled'] ?? true));
            $clientId = trim((string) ($creds['client_id'] ?? ''));
            if ($clientId === '') {
                $clientId = $platformActive ? (string) ($platform['google_client_id'] ?? '') : '';
            }
            if ($clientId === '') {
                $clientId = (string) config('services.google.client_id', '');
            }

            $clientSecret = trim((string) ($creds['client_secret'] ?? ''));
            if ($clientSecret === '') {
                $clientSecret = $platformActive ? (string) ($platform['google_client_secret'] ?? '') : '';
            }
            if ($clientSecret === '') {
                $clientSecret = (string) config('services.google.client_secret', '');
            }

            return [$clientId, $clientSecret, 'common'];
        }

        $platformActive = (bool) (($platform['outlook_enabled'] ?? false) && ($platform['outlook_sync_enabled'] ?? true));
        $ownClientId = trim((string) ($creds['client_id'] ?? ''));
        $clientId = $ownClientId;
        if ($clientId === '') {
            $clientId = $platformActive ? (string) ($platform['outlook_client_id'] ?? '') : '';
        }
        if ($clientId === '') {
            $clientId = (string) config('services.microsoft.client_id', '');
        }

        $clientSecret = trim((string) ($creds['client_secret'] ?? ''));
        if ($clientSecret === '') {
            $clientSecret = $platformActive ? (string) ($platform['outlook_client_secret'] ?? '') : '';
        }
        if ($clientSecret === '') {
            $clientSecret = (string) config('services.microsoft.client_secret', '');
        }

        $tenantId = trim((string) ($creds['tenant_id'] ?? ''));
        if ($tenantId === '' || ($ownClientId === '' && $tenantId === 'common')) {
            $tenantId = $platformActive
                ? (string) ($platform['outlook_tenant_id'] ?? 'common')
                : (string) config('services.microsoft.tenant_id', 'common');
        }
        if ($tenantId === '') {
            $tenantId = 'common';
        }

        return [$clientId, $clientSecret, $tenantId];
    }
}

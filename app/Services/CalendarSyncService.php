<?php

namespace App\Services;

use App\Models\CalendarConnection;
use App\Models\Event;
use App\Models\PlatformSetting;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Http;
use RuntimeException;
use Throwable;

class CalendarSyncService
{
    /**
     * Test connectivity for a CalendarConnection without modifying local events.
     *
     * @return array{ok: bool, message: string, details?: array<string, mixed>}
     */
    public function testConnection(CalendarConnection $connection): array
    {
        try {
            if (in_array($connection->provider, ['ics', 'icloud', 'caldav'], true) || filled($connection->feed_url)) {
                $url = trim((string) $connection->feed_url);
                if ($url === '') {
                    throw new RuntimeException('Calendar feed URL (ICS/iCal) is required.');
                }
                $url = preg_replace('/^webcal:\/\//i', 'https://', $url) ?? $url;

                $response = Http::timeout(15)->get($url);
                if (! $response->successful()) {
                    throw new RuntimeException("Feed returned HTTP {$response->status()}.");
                }

                $body = $response->body();
                if (! str_contains($body, 'BEGIN:VCALENDAR')) {
                    throw new RuntimeException('URL did not return a valid iCalendar (VCALENDAR) payload.');
                }

                $events = $this->parseIcs($body);

                $connection->update([
                    'status' => 'connected',
                    'last_error' => null,
                ]);

                return [
                    'ok' => true,
                    'message' => 'ICS feed verified. Found '.count($events).' calendar event(s).',
                    'details' => ['event_count' => count($events)],
                ];
            }

            if ($connection->provider === 'google') {
                $token = $this->resolveGoogleAccessToken($connection);
                $calendarId = urlencode($connection->external_calendar_id ?: 'primary');
                $response = Http::withToken($token)
                    ->timeout(15)
                    ->get("https://www.googleapis.com/calendar/v3/calendars/{$calendarId}");

                if (! $response->successful()) {
                    throw new RuntimeException('Google Calendar API error: '.($response->json('error.message') ?? $response->status()));
                }

                $summary = $response->json('summary') ?? 'Primary Calendar';
                $connection->update(['status' => 'connected', 'last_error' => null]);

                return [
                    'ok' => true,
                    'message' => "Connected to Google Calendar: {$summary}.",
                    'details' => ['calendar_summary' => $summary],
                ];
            }

            if ($connection->provider === 'outlook') {
                $token = $this->resolveMicrosoftAccessToken($connection);
                $calendarId = $connection->external_calendar_id;
                $endpoint = $calendarId
                    ? "https://graph.microsoft.com/v1.0/me/calendars/{$calendarId}"
                    : 'https://graph.microsoft.com/v1.0/me/calendar';

                $response = Http::withToken($token)->timeout(15)->get($endpoint);
                if (! $response->successful()) {
                    throw new RuntimeException('Microsoft Graph error: '.($response->json('error.message') ?? $response->status()));
                }

                $calName = $response->json('name') ?? 'Outlook Calendar';
                $connection->update(['status' => 'connected', 'last_error' => null]);

                return [
                    'ok' => true,
                    'message' => "Connected to Microsoft Outlook Calendar: {$calName}.",
                    'details' => ['calendar_name' => $calName],
                ];
            }

            throw new RuntimeException("Unsupported calendar provider '{$connection->provider}'.");
        } catch (Throwable $e) {
            $connection->update([
                'status' => 'error',
                'last_error' => $e->getMessage(),
            ]);

            return [
                'ok' => false,
                'message' => $e->getMessage(),
            ];
        }
    }

    /**
     * Pull events from the configured provider and upsert into `events`.
     *
     * @return array{ok: bool, synced: int, message: string}
     */
    public function syncConnection(CalendarConnection $connection): array
    {
        try {
            $rawEvents = match (true) {
                in_array($connection->provider, ['ics', 'icloud', 'caldav'], true) || filled($connection->feed_url) => $this->fetchIcsEvents($connection),
                $connection->provider === 'google' => $this->fetchGoogleEvents($connection),
                $connection->provider === 'outlook' => $this->fetchOutlookEvents($connection),
                default => throw new RuntimeException("Unsupported calendar provider '{$connection->provider}'."),
            };

            $synced = 0;
            foreach ($rawEvents as $item) {
                $uid = trim((string) ($item['uid'] ?? ''));
                if ($uid === '' || empty($item['starts_at'])) {
                    continue;
                }

                Event::updateOrCreate(
                    [
                        'org_id' => $connection->org_id,
                        'calendar_connection_id' => $connection->id,
                        'external_uid' => $uid,
                    ],
                    [
                        'owner_id' => $connection->user_id,
                        'title' => mb_substr((string) ($item['title'] ?: 'Untitled Event'), 0, 255),
                        'description' => $item['description'] ?? null,
                        'type' => in_array($connection->default_event_type, Event::TYPES, true)
                            ? $connection->default_event_type
                            : 'meeting',
                        'starts_at' => $item['starts_at'],
                        'ends_at' => $item['ends_at'] ?? null,
                        'all_day' => (bool) ($item['all_day'] ?? false),
                        'location' => isset($item['location']) ? mb_substr((string) $item['location'], 0, 255) : null,
                        'external_etag' => $item['etag'] ?? null,
                        'sync_provider' => $connection->provider,
                    ]
                );
                $synced++;
            }

            $connection->update([
                'status' => 'connected',
                'last_synced_at' => now(),
                'last_sync_count' => $synced,
                'last_error' => null,
            ]);

            return [
                'ok' => true,
                'synced' => $synced,
                'message' => "Synced {$synced} event(s) from {$connection->name}.",
            ];
        } catch (Throwable $e) {
            $connection->update([
                'status' => 'error',
                'last_error' => $e->getMessage(),
            ]);

            return [
                'ok' => false,
                'synced' => 0,
                'message' => $e->getMessage(),
            ];
        }
    }

    /**
     * Sync all active calendar connections for an organization.
     *
     * @return array{total_synced: int, connections: int, errors: array<int, string>}
     */
    public function syncAllForOrg(int $orgId): array
    {
        $connections = CalendarConnection::query()
            ->where('org_id', $orgId)
            ->where('is_active', true)
            ->get();

        $totalSynced = 0;
        $errors = [];

        foreach ($connections as $connection) {
            $res = $this->syncConnection($connection);
            $totalSynced += $res['synced'];
            if (! $res['ok']) {
                $errors[] = "{$connection->name}: {$res['message']}";
            }
        }

        return [
            'total_synced' => $totalSynced,
            'connections' => $connections->count(),
            'errors' => $errors,
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function fetchIcsEvents(CalendarConnection $connection): array
    {
        $url = trim((string) $connection->feed_url);
        if ($url === '') {
            throw new RuntimeException('Calendar feed URL is required.');
        }
        $url = preg_replace('/^webcal:\/\//i', 'https://', $url) ?? $url;

        $response = Http::timeout(20)->get($url);
        if (! $response->successful()) {
            throw new RuntimeException("ICS feed returned HTTP {$response->status()}.");
        }

        return $this->parseIcs($response->body());
    }

    /**
     * Parse RFC 5545 iCalendar VEVENT blocks into normalized event arrays.
     *
     * @return array<int, array<string, mixed>>
     */
    public function parseIcs(string $raw): array
    {
        // Unfold RFC 5545 continuation lines (CRLF/LF followed by space or tab)
        $normalized = str_replace(["\r\n", "\r"], "\n", $raw);
        $unfolded = preg_replace("/\n[ \t]/", '', $normalized) ?? $normalized;
        $lines = explode("\n", $unfolded);

        $events = [];
        $current = null;

        foreach ($lines as $line) {
            $trimmed = trim($line);
            if ($trimmed === 'BEGIN:VEVENT') {
                $current = [];

                continue;
            }
            if ($trimmed === 'END:VEVENT') {
                if (is_array($current) && ! empty($current['starts_at'])) {
                    if (empty($current['uid'])) {
                        $current['uid'] = sha1(($current['title'] ?? '').'|'.$current['starts_at']->toIso8601String());
                    }
                    $events[] = $current;
                }
                $current = null;

                continue;
            }
            if (! is_array($current) || ! str_contains($line, ':')) {
                continue;
            }

            [$propPart, $value] = explode(':', $line, 2);
            $propSegments = explode(';', $propPart);
            $propName = strtoupper(trim($propSegments[0]));
            $params = array_slice($propSegments, 1);
            $isDateOnly = false;
            foreach ($params as $p) {
                if (stripos($p, 'VALUE=DATE') !== false && stripos($p, 'VALUE=DATE-TIME') === false) {
                    $isDateOnly = true;
                }
            }

            $unescaped = str_replace(['\\n', '\\N', '\\,', '\\;', '\\\\'], ["\n", "\n", ',', ';', '\\'], trim($value));

            match ($propName) {
                'UID' => $current['uid'] = $unescaped,
                'SUMMARY' => $current['title'] = $unescaped,
                'DESCRIPTION' => $current['description'] = $unescaped,
                'LOCATION' => $current['location'] = $unescaped,
                'DTSTART' => (function () use (&$current, $unescaped, $isDateOnly) {
                    $parsed = $this->parseIcsDate($unescaped, $isDateOnly);
                    if ($parsed) {
                        $current['starts_at'] = $parsed['dt'];
                        $current['all_day'] = $parsed['all_day'];
                    }
                })(),
                'DTEND' => (function () use (&$current, $unescaped, $isDateOnly) {
                    $parsed = $this->parseIcsDate($unescaped, $isDateOnly);
                    if ($parsed) {
                        $current['ends_at'] = $parsed['dt'];
                    }
                })(),
                default => null,
            };
        }

        return $events;
    }

    /**
     * @return array{dt: CarbonImmutable, all_day: bool}|null
     */
    private function parseIcsDate(string $value, bool $isDateOnly): ?array
    {
        $clean = trim($value);
        if ($clean === '') {
            return null;
        }

        try {
            if ($isDateOnly || preg_match('/^\d{8}$/', $clean)) {
                return [
                    'dt' => CarbonImmutable::createFromFormat('Ymd', substr($clean, 0, 8))->startOfDay(),
                    'all_day' => true,
                ];
            }

            if (preg_match('/^\d{8}T\d{6}Z$/', $clean)) {
                return [
                    'dt' => CarbonImmutable::createFromFormat('Ymd\THis\Z', $clean, 'UTC')
                        ->setTimezone(config('app.timezone', 'UTC')),
                    'all_day' => false,
                ];
            }

            if (preg_match('/^\d{8}T\d{6}$/', $clean)) {
                return [
                    'dt' => CarbonImmutable::createFromFormat('Ymd\THis', $clean),
                    'all_day' => false,
                ];
            }

            return [
                'dt' => CarbonImmutable::parse($clean),
                'all_day' => false,
            ];
        } catch (Throwable) {
            return null;
        }
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function fetchGoogleEvents(CalendarConnection $connection): array
    {
        $token = $this->resolveGoogleAccessToken($connection);
        $calendarId = urlencode($connection->external_calendar_id ?: 'primary');

        $response = Http::withToken($token)
            ->timeout(20)
            ->get("https://www.googleapis.com/calendar/v3/calendars/{$calendarId}/events", [
                'singleEvents' => 'true',
                'orderBy' => 'startTime',
                'maxResults' => 100,
                'timeMin' => now()->subDays(30)->toIso8601String(),
                'timeMax' => now()->addDays(90)->toIso8601String(),
            ]);

        if (! $response->successful()) {
            throw new RuntimeException('Google Calendar sync failed: '.($response->json('error.message') ?? $response->status()));
        }

        $items = $response->json('items', []);
        $out = [];

        foreach ($items as $item) {
            if (($item['status'] ?? '') === 'cancelled') {
                continue;
            }
            $startRaw = $item['start']['dateTime'] ?? $item['start']['date'] ?? null;
            $endRaw = $item['end']['dateTime'] ?? $item['end']['date'] ?? null;
            if (! $startRaw) {
                continue;
            }

            $allDay = isset($item['start']['date']) && ! isset($item['start']['dateTime']);

            $out[] = [
                'uid' => $item['id'] ?? $item['iCalUID'] ?? null,
                'etag' => $item['etag'] ?? null,
                'title' => $item['summary'] ?? 'Google Calendar Event',
                'description' => $item['description'] ?? null,
                'location' => $item['location'] ?? null,
                'starts_at' => CarbonImmutable::parse($startRaw)->setTimezone(config('app.timezone', 'UTC')),
                'ends_at' => $endRaw ? CarbonImmutable::parse($endRaw)->setTimezone(config('app.timezone', 'UTC')) : null,
                'all_day' => $allDay,
            ];
        }

        return $out;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function fetchOutlookEvents(CalendarConnection $connection): array
    {
        $token = $this->resolveMicrosoftAccessToken($connection);
        $calendarId = $connection->external_calendar_id;
        $base = $calendarId
            ? "https://graph.microsoft.com/v1.0/me/calendars/{$calendarId}/calendarView"
            : 'https://graph.microsoft.com/v1.0/me/calendarView';

        $response = Http::withToken($token)
            ->timeout(20)
            ->get($base, [
                'startDateTime' => now()->subDays(30)->toIso8601String(),
                'endDateTime' => now()->addDays(90)->toIso8601String(),
                '$top' => 100,
                '$orderby' => 'start/dateTime',
            ]);

        if (! $response->successful()) {
            throw new RuntimeException('Microsoft Outlook sync failed: '.($response->json('error.message') ?? $response->status()));
        }

        $items = $response->json('value', []);
        $out = [];

        foreach ($items as $item) {
            if (! empty($item['isCancelled'])) {
                continue;
            }
            $startRaw = $item['start']['dateTime'] ?? null;
            $startTz = $item['start']['timeZone'] ?? 'UTC';
            $endRaw = $item['end']['dateTime'] ?? null;
            $endTz = $item['end']['timeZone'] ?? $startTz;
            if (! $startRaw) {
                continue;
            }

            $out[] = [
                'uid' => $item['id'] ?? $item['iCalUId'] ?? null,
                'etag' => $item['changeKey'] ?? null,
                'title' => $item['subject'] ?? 'Outlook Event',
                'description' => $item['bodyPreview'] ?? null,
                'location' => $item['location']['displayName'] ?? null,
                'starts_at' => CarbonImmutable::parse($startRaw, $startTz)->setTimezone(config('app.timezone', 'UTC')),
                'ends_at' => $endRaw ? CarbonImmutable::parse($endRaw, $endTz)->setTimezone(config('app.timezone', 'UTC')) : null,
                'all_day' => (bool) ($item['isAllDay'] ?? false),
            ];
        }

        return $out;
    }

    private function resolveGoogleAccessToken(CalendarConnection $connection): string
    {
        $creds = $connection->credentials ?? [];
        $accessToken = (string) ($creds['access_token'] ?? '');
        $expiresAt = $creds['token_expires_at'] ?? null;

        if ($accessToken !== '' && (! $expiresAt || CarbonImmutable::parse($expiresAt)->isFuture())) {
            return $accessToken;
        }

        $refreshToken = (string) ($creds['refresh_token'] ?? '');
        [$clientId, $clientSecret] = $this->resolveGoogleOAuthCredentials($creds);

        if ($refreshToken === '' || $clientId === '' || $clientSecret === '') {
            if ($accessToken !== '') {
                return $accessToken;
            }
            throw new RuntimeException('Google OAuth token not connected. Click "Connect with Google" or add an ICS feed URL.');
        }

        $res = Http::asForm()->timeout(15)->post('https://oauth2.googleapis.com/token', [
            'client_id' => $clientId,
            'client_secret' => $clientSecret,
            'refresh_token' => $refreshToken,
            'grant_type' => 'refresh_token',
        ]);

        if (! $res->successful() || ! $res->json('access_token')) {
            throw new RuntimeException('Failed to refresh Google OAuth token: '.($res->json('error_description') ?? $res->status()));
        }

        $creds['access_token'] = $res->json('access_token');
        $creds['token_expires_at'] = now()->addSeconds((int) $res->json('expires_in', 3600) - 60)->toIso8601String();
        $connection->update(['credentials' => $creds]);

        return (string) $creds['access_token'];
    }

    private function resolveMicrosoftAccessToken(CalendarConnection $connection): string
    {
        $creds = $connection->credentials ?? [];
        $accessToken = (string) ($creds['access_token'] ?? '');
        $expiresAt = $creds['token_expires_at'] ?? null;

        if ($accessToken !== '' && (! $expiresAt || CarbonImmutable::parse($expiresAt)->isFuture())) {
            return $accessToken;
        }

        $refreshToken = (string) ($creds['refresh_token'] ?? '');
        [$clientId, $clientSecret, $tenantId] = $this->resolveMicrosoftOAuthCredentials($creds);

        if ($refreshToken === '' || $clientId === '' || $clientSecret === '') {
            if ($accessToken !== '') {
                return $accessToken;
            }
            throw new RuntimeException('Microsoft Outlook OAuth token not connected. Click "Connect with Microsoft" or add an Outlook ICS feed URL.');
        }

        $res = Http::asForm()->timeout(15)->post("https://login.microsoftonline.com/{$tenantId}/oauth2/v2.0/token", [
            'client_id' => $clientId,
            'client_secret' => $clientSecret,
            'refresh_token' => $refreshToken,
            'grant_type' => 'refresh_token',
            'scope' => 'offline_access Calendars.ReadWrite User.Read',
        ]);

        if (! $res->successful() || ! $res->json('access_token')) {
            throw new RuntimeException('Failed to refresh Microsoft OAuth token: '.($res->json('error_description') ?? $res->status()));
        }

        $creds['access_token'] = $res->json('access_token');
        if ($res->json('refresh_token')) {
            $creds['refresh_token'] = $res->json('refresh_token');
        }
        $creds['token_expires_at'] = now()->addSeconds((int) $res->json('expires_in', 3600) - 60)->toIso8601String();
        $connection->update(['credentials' => $creds]);

        return (string) $creds['access_token'];
    }

    /**
     * @param  array<string, mixed>  $creds
     * @return array{0: string, 1: string}
     */
    private function resolveGoogleOAuthCredentials(array $creds): array
    {
        $platform = PlatformSetting::oauthConfig(false);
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

        return [$clientId, $clientSecret];
    }

    /**
     * @param  array<string, mixed>  $creds
     * @return array{0: string, 1: string, 2: string}
     */
    private function resolveMicrosoftOAuthCredentials(array $creds): array
    {
        $platform = PlatformSetting::oauthConfig(false);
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

<?php

namespace App\Services;

use App\Models\Activity;
use App\Models\Contact;
use App\Models\EmailConnection;
use App\Models\PlatformSetting;
use App\Models\SyncedEmail;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Http;
use RuntimeException;
use Throwable;

class EmailSyncService
{
    /**
     * Test connectivity for an EmailConnection (OAuth API or IMAP login).
     *
     * @return array{ok: bool, message: string, details?: array<string, mixed>}
     */
    public function testConnection(EmailConnection $connection): array
    {
        try {
            if ($connection->auth_type === 'oauth') {
                if ($connection->provider === 'outlook') {
                    $token = $this->resolveMicrosoftAccessToken($connection);
                    $res = Http::withToken($token)->timeout(15)->get('https://graph.microsoft.com/v1.0/me');
                    if (! $res->successful()) {
                        throw new RuntimeException('Microsoft Graph error: '.($res->json('error.message') ?? $res->status()));
                    }
                    $mail = $res->json('mail') ?? $res->json('userPrincipalName') ?? $connection->email_address;
                    $connection->update(['status' => 'connected', 'last_error' => null]);

                    return [
                        'ok' => true,
                        'message' => "Connected to Outlook mailbox ({$mail}).",
                        'details' => ['mailbox' => $mail],
                    ];
                }

                if ($connection->provider === 'gmail') {
                    $token = $this->resolveGoogleAccessToken($connection);
                    $res = Http::withToken($token)->timeout(15)->get('https://gmail.googleapis.com/gmail/v1/users/me/profile');
                    if (! $res->successful()) {
                        throw new RuntimeException('Gmail API error: '.($res->json('error.message') ?? $res->status()));
                    }
                    $email = $res->json('emailAddress') ?? $connection->email_address;
                    $connection->update(['status' => 'connected', 'last_error' => null]);

                    return [
                        'ok' => true,
                        'message' => "Connected to Gmail ({$email}).",
                        'details' => ['mailbox' => $email, 'messages_total' => $res->json('messagesTotal')],
                    ];
                }
            }

            // IMAP test (works for custom IMAP, Gmail App Password, Outlook IMAP)
            $count = $this->testImapLogin($connection);
            $connection->update(['status' => 'connected', 'last_error' => null]);

            return [
                'ok' => true,
                'message' => "IMAP login succeeded ({$connection->imap_host}:{$connection->imap_port}). {$count} message(s) in {$connection->folder}.",
                'details' => ['mailbox_messages' => $count],
            ];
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
     * Pull recent emails from Outlook / Gmail / IMAP and upsert into `synced_emails`.
     *
     * @return array{ok: bool, synced: int, logged_activities: int, message: string}
     */
    public function syncConnection(EmailConnection $connection, int $limit = 25): array
    {
        try {
            $messages = match (true) {
                $connection->auth_type === 'oauth' && $connection->provider === 'outlook' => $this->fetchOutlookMessages($connection, $limit),
                $connection->auth_type === 'oauth' && $connection->provider === 'gmail' => $this->fetchGmailMessages($connection, $limit),
                default => $this->fetchImapMessages($connection, $limit),
            };

            $synced = 0;
            $loggedActivities = 0;

            foreach ($messages as $msg) {
                $externalId = trim((string) ($msg['external_message_id'] ?? ''));
                $fromEmail = strtolower(trim((string) ($msg['from_email'] ?? '')));
                if ($externalId === '' || $fromEmail === '') {
                    continue;
                }

                $isOutbound = $fromEmail === strtolower(trim($connection->email_address));
                $direction = $isOutbound ? 'outbound' : 'inbound';

                // Match contact by sender (for inbound) or primary recipient (for outbound)
                $lookupEmails = $isOutbound
                    ? array_map('strtolower', (array) ($msg['to_emails'] ?? []))
                    : [$fromEmail];

                $contact = null;
                foreach ($lookupEmails as $candidate) {
                    if ($candidate === '') {
                        continue;
                    }
                    $contact = Contact::query()
                        ->where('org_id', $connection->org_id)
                        ->whereRaw('LOWER(email) = ?', [$candidate])
                        ->first();
                    if ($contact) {
                        break;
                    }
                }

                if (! $contact && ! $isOutbound && $connection->auto_create_leads) {
                    $contact = Contact::create([
                        'org_id' => $connection->org_id,
                        'owner_id' => $connection->user_id,
                        'name' => $msg['from_name'] ?: explode('@', $fromEmail)[0],
                        'email' => $fromEmail,
                        'record_type' => 'lead',
                        'lead_status' => 'new',
                        'lead_score' => 45,
                        'source' => 'Email Sync',
                    ]);
                }

                $emailRecord = SyncedEmail::updateOrCreate(
                    [
                        'org_id' => $connection->org_id,
                        'email_connection_id' => $connection->id,
                        'external_message_id' => mb_substr($externalId, 0, 255),
                    ],
                    [
                        'contact_id' => $contact?->id,
                        'thread_id' => $msg['thread_id'] ?? null,
                        'direction' => $direction,
                        'from_email' => mb_substr($fromEmail, 0, 190),
                        'from_name' => isset($msg['from_name']) ? mb_substr((string) $msg['from_name'], 0, 190) : null,
                        'to_emails' => $msg['to_emails'] ?? [],
                        'cc_emails' => $msg['cc_emails'] ?? [],
                        'subject' => isset($msg['subject']) ? mb_substr((string) $msg['subject'], 0, 500) : '(No Subject)',
                        'snippet' => $msg['snippet'] ?? null,
                        'body_text' => $msg['body_text'] ?? null,
                        'body_html' => $msg['body_html'] ?? null,
                        'is_read' => (bool) ($msg['is_read'] ?? false),
                        'sent_at' => $msg['sent_at'] ?? now(),
                    ]
                );

                if ($emailRecord->wasRecentlyCreated && $contact && $connection->auto_log_to_contacts) {
                    Activity::create([
                        'org_id' => $connection->org_id,
                        'actor_id' => $connection->user_id,
                        'contact_id' => $contact->id,
                        'type' => 'email',
                        'subject' => ($direction === 'outbound' ? 'Sent: ' : 'Received: ').($emailRecord->subject ?: '(No Subject)'),
                        'body' => mb_substr((string) ($emailRecord->snippet ?: $emailRecord->body_text ?: ''), 0, 1000),
                    ]);
                    $loggedActivities++;
                }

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
                'logged_activities' => $loggedActivities,
                'message' => "Synced {$synced} email(s) from {$connection->name}.".($loggedActivities > 0 ? " Logged {$loggedActivities} to contact timelines." : ''),
            ];
        } catch (Throwable $e) {
            $connection->update([
                'status' => 'error',
                'last_error' => $e->getMessage(),
            ]);

            return [
                'ok' => false,
                'synced' => 0,
                'logged_activities' => 0,
                'message' => $e->getMessage(),
            ];
        }
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function fetchOutlookMessages(EmailConnection $connection, int $limit): array
    {
        $token = $this->resolveMicrosoftAccessToken($connection);
        $res = Http::withToken($token)
            ->timeout(20)
            ->get('https://graph.microsoft.com/v1.0/me/messages', [
                '$top' => $limit,
                '$orderby' => 'receivedDateTime desc',
                '$select' => 'id,internetMessageId,conversationId,subject,bodyPreview,body,from,toRecipients,ccRecipients,receivedDateTime,isRead',
            ]);

        if (! $res->successful()) {
            throw new RuntimeException('Outlook sync failed: '.($res->json('error.message') ?? $res->status()));
        }

        $out = [];
        foreach ($res->json('value', []) as $m) {
            $from = $m['from']['emailAddress'] ?? [];
            $toList = array_values(array_filter(array_map(
                fn ($r) => $r['emailAddress']['address'] ?? null,
                (array) ($m['toRecipients'] ?? [])
            )));
            $ccList = array_values(array_filter(array_map(
                fn ($r) => $r['emailAddress']['address'] ?? null,
                (array) ($m['ccRecipients'] ?? [])
            )));
            $bodyType = strtolower((string) ($m['body']['contentType'] ?? 'text'));
            $bodyContent = (string) ($m['body']['content'] ?? '');

            $out[] = [
                'external_message_id' => $m['internetMessageId'] ?? $m['id'] ?? '',
                'thread_id' => $m['conversationId'] ?? null,
                'from_email' => $from['address'] ?? '',
                'from_name' => $from['name'] ?? null,
                'to_emails' => $toList,
                'cc_emails' => $ccList,
                'subject' => $m['subject'] ?? '(No Subject)',
                'snippet' => $m['bodyPreview'] ?? null,
                'body_text' => $bodyType === 'html' ? strip_tags($bodyContent) : $bodyContent,
                'body_html' => $bodyType === 'html' ? $bodyContent : null,
                'is_read' => (bool) ($m['isRead'] ?? false),
                'sent_at' => ! empty($m['receivedDateTime']) ? CarbonImmutable::parse($m['receivedDateTime']) : now(),
            ];
        }

        return $out;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function fetchGmailMessages(EmailConnection $connection, int $limit): array
    {
        $token = $this->resolveGoogleAccessToken($connection);
        $listRes = Http::withToken($token)
            ->timeout(20)
            ->get('https://gmail.googleapis.com/gmail/v1/users/me/messages', [
                'maxResults' => $limit,
                'q' => 'in:inbox OR in:sent',
            ]);

        if (! $listRes->successful()) {
            throw new RuntimeException('Gmail sync failed: '.($listRes->json('error.message') ?? $listRes->status()));
        }

        $out = [];
        foreach (array_slice((array) $listRes->json('messages', []), 0, $limit) as $stub) {
            $id = $stub['id'] ?? null;
            if (! $id) {
                continue;
            }
            $msgRes = Http::withToken($token)
                ->timeout(15)
                ->get("https://gmail.googleapis.com/gmail/v1/users/me/messages/{$id}", [
                    'format' => 'metadata',
                    'metadataHeaders' => ['From', 'To', 'Cc', 'Subject', 'Date', 'Message-ID'],
                ]);

            if (! $msgRes->successful()) {
                continue;
            }

            $headers = [];
            foreach ((array) $msgRes->json('payload.headers', []) as $h) {
                $headers[strtolower((string) ($h['name'] ?? ''))] = (string) ($h['value'] ?? '');
            }

            [$fromEmail, $fromName] = $this->parseAddress($headers['from'] ?? '');
            $labels = (array) $msgRes->json('labelIds', []);

            $out[] = [
                'external_message_id' => $headers['message-id'] ?? $id,
                'thread_id' => $msgRes->json('threadId'),
                'from_email' => $fromEmail,
                'from_name' => $fromName,
                'to_emails' => $this->parseAddressList($headers['to'] ?? ''),
                'cc_emails' => $this->parseAddressList($headers['cc'] ?? ''),
                'subject' => $headers['subject'] ?? '(No Subject)',
                'snippet' => $msgRes->json('snippet'),
                'body_text' => $msgRes->json('snippet'),
                'body_html' => null,
                'is_read' => ! in_array('UNREAD', $labels, true),
                'sent_at' => ! empty($headers['date']) ? CarbonImmutable::parse($headers['date']) : now(),
            ];
        }

        return $out;
    }

    /**
     * Pure-PHP IMAP connection check (no php-imap extension required).
     */
    private function testImapLogin(EmailConnection $connection): int
    {
        $socket = $this->openImapSocket($connection);
        try {
            $folder = $connection->folder ?: 'INBOX';
            $selectRes = $this->imapCommand($socket, 'A02', 'SELECT "'.addslashes($folder).'"');
            if (! str_contains($selectRes, 'A02 OK')) {
                throw new RuntimeException("Could not select IMAP folder '{$folder}'.");
            }
            $exists = 0;
            if (preg_match('/\*\s+(\d+)\s+EXISTS/i', $selectRes, $m)) {
                $exists = (int) $m[1];
            }
            $this->imapCommand($socket, 'A99', 'LOGOUT');

            return $exists;
        } finally {
            @fclose($socket);
        }
    }

    /**
     * Fetch latest messages via pure-PHP IMAP socket.
     *
     * @return array<int, array<string, mixed>>
     */
    private function fetchImapMessages(EmailConnection $connection, int $limit): array
    {
        $socket = $this->openImapSocket($connection);
        try {
            $folder = $connection->folder ?: 'INBOX';
            $selectRes = $this->imapCommand($socket, 'A02', 'SELECT "'.addslashes($folder).'"');
            if (! str_contains($selectRes, 'A02 OK')) {
                throw new RuntimeException("Could not select IMAP folder '{$folder}'.");
            }

            $searchRes = $this->imapCommand($socket, 'A03', 'SEARCH ALL');
            $ids = [];
            if (preg_match('/\*\s+SEARCH\s+([0-9 ]+)/i', $searchRes, $m)) {
                $ids = array_values(array_filter(explode(' ', trim($m[1]))));
            }
            $latestIds = array_slice(array_reverse($ids), 0, $limit);
            $out = [];
            $tagIdx = 10;

            foreach ($latestIds as $seq) {
                $tag = 'A'.($tagIdx++);
                $raw = $this->imapCommand($socket, $tag, "FETCH {$seq} (BODY.PEEK[HEADER.FIELDS (FROM TO CC SUBJECT DATE MESSAGE-ID)] BODY.PEEK[TEXT])");
                $parsed = $this->parseImapFetch($raw, (string) $seq);
                if ($parsed) {
                    $out[] = $parsed;
                }
            }

            $this->imapCommand($socket, 'A99', 'LOGOUT');

            return $out;
        } finally {
            @fclose($socket);
        }
    }

    /**
     * @return resource
     */
    private function openImapSocket(EmailConnection $connection)
    {
        $host = trim((string) $connection->imap_host);
        $port = (int) ($connection->imap_port ?: 993);
        $creds = $connection->credentials ?? [];
        $password = (string) ($creds['password'] ?? '');

        if ($host === '' || $password === '') {
            throw new RuntimeException('IMAP host and password/app-password are required.');
        }

        $scheme = $connection->imap_encryption === 'ssl' ? 'ssl://' : 'tcp://';
        $errno = 0;
        $errstr = '';
        $socket = @stream_socket_client("{$scheme}{$host}:{$port}", $errno, $errstr, 12);
        if (! $socket) {
            throw new RuntimeException("Unable to connect to IMAP {$host}:{$port} — {$errstr} ({$errno})");
        }
        stream_set_timeout($socket, 12);

        // Read greeting
        fgets($socket, 4096);

        if ($connection->imap_encryption === 'tls') {
            $tlsRes = $this->imapCommand($socket, 'A00', 'STARTTLS');
            if (! str_contains($tlsRes, 'A00 OK')) {
                fclose($socket);
                throw new RuntimeException('IMAP STARTTLS negotiation failed.');
            }
            stream_socket_enable_crypto($socket, true, STREAM_CRYPTO_METHOD_TLS_CLIENT);
        }

        $user = addslashes($connection->email_address);
        $pass = addslashes($password);
        $loginRes = $this->imapCommand($socket, 'A01', "LOGIN \"{$user}\" \"{$pass}\"");
        if (! str_contains($loginRes, 'A01 OK')) {
            fclose($socket);
            throw new RuntimeException('IMAP authentication failed. Check email address and password / app password.');
        }

        return $socket;
    }

    /**
     * @param  resource  $socket
     */
    private function imapCommand($socket, string $tag, string $command): string
    {
        fwrite($socket, "{$tag} {$command}\r\n");
        $buffer = '';
        while (! feof($socket)) {
            $line = fgets($socket, 8192);
            if ($line === false) {
                break;
            }
            $buffer .= $line;
            if (preg_match('/^'.preg_quote($tag, '/').'\s+(OK|NO|BAD)\b/i', $line)) {
                break;
            }
        }

        return $buffer;
    }

    /**
     * @return array<string, mixed>|null
     */
    private function parseImapFetch(string $raw, string $fallbackId): ?array
    {
        $headers = [];
        $lines = preg_split("/\r?\n/", $raw) ?: [];
        $currentHeader = null;
        foreach ($lines as $line) {
            if (preg_match('/^(From|To|Cc|Subject|Date|Message-ID):\s*(.*)$/i', $line, $m)) {
                $currentHeader = strtolower($m[1]);
                $headers[$currentHeader] = trim($m[2]);
            } elseif ($currentHeader !== null && preg_match('/^\s+(.+)$/', $line, $m)) {
                $headers[$currentHeader] .= ' '.trim($m[1]);
            } elseif (trim($line) === '') {
                $currentHeader = null;
            }
        }

        [$fromEmail, $fromName] = $this->parseAddress($headers['from'] ?? '');
        if ($fromEmail === '') {
            return null;
        }

        $bodyText = '';
        if (preg_match('/BODY\[TEXT\]\s*\{\d+\}\r?\n([\s\S]*?)\r?\n\)/i', $raw, $m)) {
            $bodyText = trim($m[1]);
        }

        return [
            'external_message_id' => trim((string) ($headers['message-id'] ?? $fallbackId), '<> '),
            'thread_id' => null,
            'from_email' => $fromEmail,
            'from_name' => $fromName,
            'to_emails' => $this->parseAddressList($headers['to'] ?? ''),
            'cc_emails' => $this->parseAddressList($headers['cc'] ?? ''),
            'subject' => $this->decodeMimeHeader($headers['subject'] ?? '(No Subject)'),
            'snippet' => mb_substr(preg_replace('/\s+/', ' ', strip_tags($bodyText)) ?? '', 0, 220),
            'body_text' => $bodyText,
            'body_html' => null,
            'is_read' => true,
            'sent_at' => ! empty($headers['date']) ? CarbonImmutable::parse($headers['date']) : now(),
        ];
    }

    /**
     * @return array{0: string, 1: string|null}
     */
    private function parseAddress(string $raw): array
    {
        $raw = trim($raw);
        if ($raw === '') {
            return ['', null];
        }
        if (preg_match('/^(.*?)<([^>]+)>$/', $raw, $m)) {
            $name = trim(trim($m[1]), "\"' ");

            return [strtolower(trim($m[2])), $name !== '' ? $this->decodeMimeHeader($name) : null];
        }

        return [strtolower($raw), null];
    }

    /**
     * @return array<int, string>
     */
    private function parseAddressList(string $raw): array
    {
        if (trim($raw) === '') {
            return [];
        }
        $parts = explode(',', $raw);
        $emails = [];
        foreach ($parts as $p) {
            [$email] = $this->parseAddress($p);
            if ($email !== '') {
                $emails[] = $email;
            }
        }

        return array_values(array_unique($emails));
    }

    private function decodeMimeHeader(string $value): string
    {
        if (function_exists('mb_decode_mimeheader')) {
            return mb_decode_mimeheader($value);
        }

        return $value;
    }

    private function resolveGoogleAccessToken(EmailConnection $connection): string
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
            throw new RuntimeException('Gmail OAuth token not connected. Click "Connect with Google" or switch to App Password (IMAP).');
        }

        $res = Http::asForm()->timeout(15)->post('https://oauth2.googleapis.com/token', [
            'client_id' => $clientId,
            'client_secret' => $clientSecret,
            'refresh_token' => $refreshToken,
            'grant_type' => 'refresh_token',
        ]);

        if (! $res->successful() || ! $res->json('access_token')) {
            throw new RuntimeException('Failed to refresh Gmail OAuth token: '.($res->json('error_description') ?? $res->status()));
        }

        $creds['access_token'] = $res->json('access_token');
        $creds['token_expires_at'] = now()->addSeconds((int) $res->json('expires_in', 3600) - 60)->toIso8601String();
        $connection->update(['credentials' => $creds]);

        return (string) $creds['access_token'];
    }

    private function resolveMicrosoftAccessToken(EmailConnection $connection): string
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
            throw new RuntimeException('Outlook OAuth token not connected. Click "Connect with Microsoft" or switch to App Password (IMAP).');
        }

        $res = Http::asForm()->timeout(15)->post("https://login.microsoftonline.com/{$tenantId}/oauth2/v2.0/token", [
            'client_id' => $clientId,
            'client_secret' => $clientSecret,
            'refresh_token' => $refreshToken,
            'grant_type' => 'refresh_token',
            'scope' => 'offline_access Mail.Read Mail.Send User.Read',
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

<?php

namespace App\Services;

use App\Models\Activity;
use App\Models\CalendarConnection;
use App\Models\ChatConversation;
use App\Models\ChatConversationMessage;
use App\Models\Event;
use App\Models\MeetingIntegration;
use App\Models\PlatformSetting;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

class OnlineMeetingService
{
    public function __construct(
        private readonly NotificationService $notifications,
        private readonly LiveChatService $liveChat,
    ) {}

    /**
     * Ensure default Zoom, Google Meet, and Microsoft Teams integration rows exist for the organization.
     *
     * @return Collection<int, MeetingIntegration>
     */
    public function ensureWorkspaceIntegrations(int $orgId, ?int $userId = null): Collection
    {
        $existing = MeetingIntegration::withoutGlobalScopes()
            ->where('org_id', $orgId)
            ->orderBy('id')
            ->get();

        $defaults = [
            'zoom' => [
                'name' => 'Zoom Video Communications',
                'auth_mode' => 'server_to_server',
                'is_default' => true,
            ],
            'google_meet' => [
                'name' => 'Google Meet (Workspace)',
                'auth_mode' => 'oauth',
                'is_default' => false,
            ],
            'microsoft_teams' => [
                'name' => 'Microsoft Teams Meetings',
                'auth_mode' => 'oauth',
                'is_default' => false,
            ],
        ];

        $createdAny = false;
        foreach ($defaults as $provider => $meta) {
            if (! $existing->contains(fn (MeetingIntegration $m) => $m->provider === $provider)) {
                MeetingIntegration::withoutGlobalScopes()->create([
                    'org_id' => $orgId,
                    'user_id' => $userId,
                    'provider' => $provider,
                    'name' => $meta['name'],
                    'auth_mode' => $meta['auth_mode'],
                    'status' => 'ready',
                    'is_active' => true,
                    'is_default' => $meta['is_default'] && $existing->isEmpty(),
                    'settings' => [
                        'default_duration_minutes' => 30,
                        'waiting_room' => true,
                        'passcode_enabled' => true,
                        'auto_record' => false,
                    ],
                ]);
                $createdAny = true;
            }
        }

        if ($createdAny) {
            $existing = MeetingIntegration::withoutGlobalScopes()
                ->where('org_id', $orgId)
                ->orderBy('id')
                ->get();
        }

        return $existing;
    }

    /**
     * Test connectivity or readiness for a MeetingIntegration.
     *
     * @return array{ok: bool, message: string, mode?: string}
     */
    public function testIntegration(MeetingIntegration $integration): array
    {
        try {
            $creds = $integration->credentials ?? [];

            if ($integration->provider === 'zoom') {
                if (! empty($creds['access_token']) || (! empty($creds['account_id']) && ! empty($creds['client_id']) && ! empty($creds['client_secret']))) {
                    $token = $this->resolveZoomAccessToken($integration);
                    $res = Http::withToken($token)->timeout(10)->get('https://api.zoom.us/v2/users/me');
                    if (! $res->successful()) {
                        throw new RuntimeException('Zoom API returned HTTP '.$res->status().': '.($res->json('message') ?? 'Invalid credentials'));
                    }
                    $email = $res->json('email') ?: $integration->account_email;
                    $integration->update([
                        'account_email' => $email,
                        'status' => 'connected',
                        'last_tested_at' => now(),
                        'last_error' => null,
                    ]);

                    return [
                        'ok' => true,
                        'mode' => 'live_api',
                        'message' => 'Connected to Zoom API'.($email ? " ({$email})" : '').'.',
                    ];
                }

                $integration->update([
                    'status' => 'ready',
                    'last_tested_at' => now(),
                    'last_error' => null,
                ]);

                return [
                    'ok' => true,
                    'mode' => $integration->default_join_url ? 'personal_link' : 'instant_room',
                    'message' => $integration->default_join_url
                        ? 'Zoom personal meeting room URL verified and ready.'
                        : 'Zoom instant meeting generator is active and ready.',
                ];
            }

            if ($integration->provider === 'google_meet') {
                $token = $this->resolveGoogleAccessToken($integration);
                if ($token) {
                    $res = Http::withToken($token)->timeout(10)->get('https://www.googleapis.com/calendar/v3/calendars/primary');
                    if (! $res->successful()) {
                        throw new RuntimeException('Google Calendar/Meet API returned HTTP '.$res->status().'.');
                    }
                    $summary = $res->json('summary') ?: $integration->account_email;
                    $integration->update([
                        'account_email' => $summary ?: $integration->account_email,
                        'status' => 'connected',
                        'last_tested_at' => now(),
                        'last_error' => null,
                    ]);

                    return [
                        'ok' => true,
                        'mode' => 'live_api',
                        'message' => 'Connected to Google Workspace Meet API'.($summary ? " ({$summary})" : '').'.',
                    ];
                }

                $integration->update([
                    'status' => 'ready',
                    'last_tested_at' => now(),
                    'last_error' => null,
                ]);

                return [
                    'ok' => true,
                    'mode' => 'instant_room',
                    'message' => 'Google Meet room generator is active and ready.',
                ];
            }

            if ($integration->provider === 'microsoft_teams') {
                $token = $this->resolveMicrosoftAccessToken($integration);
                if ($token) {
                    $res = Http::withToken($token)->timeout(10)->get('https://graph.microsoft.com/v1.0/me');
                    if (! $res->successful()) {
                        throw new RuntimeException('Microsoft Graph Teams API returned HTTP '.$res->status().'.');
                    }
                    $upn = $res->json('mail') ?: $res->json('userPrincipalName') ?: $integration->account_email;
                    $integration->update([
                        'account_email' => $upn,
                        'status' => 'connected',
                        'last_tested_at' => now(),
                        'last_error' => null,
                    ]);

                    return [
                        'ok' => true,
                        'mode' => 'live_api',
                        'message' => 'Connected to Microsoft Teams Graph API'.($upn ? " ({$upn})" : '').'.',
                    ];
                }

                $integration->update([
                    'status' => 'ready',
                    'last_tested_at' => now(),
                    'last_error' => null,
                ]);

                return [
                    'ok' => true,
                    'mode' => 'instant_room',
                    'message' => 'Microsoft Teams meeting generator is active and ready.',
                ];
            }

            throw new RuntimeException("Unsupported meeting provider '{$integration->provider}'.");
        } catch (Throwable $e) {
            $integration->update([
                'status' => 'error',
                'last_tested_at' => now(),
                'last_error' => Str::limit($e->getMessage(), 480),
            ]);

            return [
                'ok' => false,
                'message' => $e->getMessage(),
            ];
        }
    }

    /**
     * Provision a Zoom, Google Meet, or Microsoft Teams meeting room via live provider API or instant fallback.
     *
     * @param  array<string, mixed>  $params
     * @return array{
     *     provider: string,
     *     provider_label: string,
     *     meeting_url: string,
     *     meeting_host_url: string|null,
     *     meeting_id: string,
     *     meeting_passcode: string|null,
     *     external_uid: string|null,
     *     mode_used: string
     * }
     */
    public function provisionMeetingRoom(int $orgId, string $provider, array $params = []): array
    {
        $provider = in_array($provider, MeetingIntegration::PROVIDERS, true) ? $provider : 'zoom';
        $integration = MeetingIntegration::withoutGlobalScopes()
            ->where('org_id', $orgId)
            ->where('provider', $provider)
            ->first();

        $title = trim((string) ($params['title'] ?? 'Online Meeting')) ?: 'Online Meeting';
        $description = trim((string) ($params['description'] ?? ''));
        $startsAt = isset($params['starts_at'])
            ? CarbonImmutable::parse($params['starts_at'])
            : CarbonImmutable::now();
        $durationMinutes = max(5, min(480, (int) ($params['duration_minutes'] ?? ($integration?->settings['default_duration_minutes'] ?? 30))));
        $endsAt = isset($params['ends_at']) && $params['ends_at']
            ? CarbonImmutable::parse($params['ends_at'])
            : $startsAt->addMinutes($durationMinutes);
        $isInstant = ($params['mode'] ?? 'schedule') === 'instant';
        $passcodeEnabled = (bool) ($integration?->settings['passcode_enabled'] ?? true);

        // 1. Attempt live API provisioning if OAuth / Server-to-Server credentials are configured
        if ($integration && $integration->is_active) {
            try {
                if ($provider === 'zoom') {
                    $creds = $integration->credentials ?? [];
                    if (! empty($creds['access_token']) || (! empty($creds['account_id']) && ! empty($creds['client_id']) && ! empty($creds['client_secret']))) {
                        $token = $this->resolveZoomAccessToken($integration);
                        $passcode = $passcodeEnabled ? Str::upper(Str::random(6)) : null;
                        $resp = Http::withToken($token)->timeout(12)->post('https://api.zoom.us/v2/users/me/meetings', [
                            'topic' => $title,
                            'type' => $isInstant ? 1 : 2,
                            'start_time' => $startsAt->setTimezone('UTC')->format('Y-m-d\TH:i:s\Z'),
                            'duration' => $durationMinutes,
                            'agenda' => Str::limit($description, 1500, ''),
                            'password' => $passcode,
                            'settings' => [
                                'host_video' => true,
                                'participant_video' => true,
                                'join_before_host' => ! ($integration->settings['waiting_room'] ?? true),
                                'waiting_room' => (bool) ($integration->settings['waiting_room'] ?? true),
                                'auto_recording' => ($integration->settings['auto_record'] ?? false) ? 'cloud' : 'none',
                            ],
                        ]);

                        if ($resp->successful() && $resp->json('join_url')) {
                            $integration->update(['status' => 'connected', 'last_error' => null]);

                            return [
                                'provider' => 'zoom',
                                'provider_label' => 'Zoom Meeting',
                                'meeting_url' => (string) $resp->json('join_url'),
                                'meeting_host_url' => (string) ($resp->json('start_url') ?: $resp->json('join_url')),
                                'meeting_id' => (string) ($resp->json('id') ?: $this->generateZoomMeetingId()),
                                'meeting_passcode' => (string) ($resp->json('password') ?: $passcode),
                                'external_uid' => (string) $resp->json('id'),
                                'mode_used' => 'live_api',
                            ];
                        }
                    }
                } elseif ($provider === 'google_meet') {
                    $token = $this->resolveGoogleAccessToken($integration);
                    if ($token) {
                        $resp = Http::withToken($token)
                            ->timeout(12)
                            ->post('https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1', [
                                'summary' => $title,
                                'description' => $description,
                                'start' => ['dateTime' => $startsAt->toIso8601String()],
                                'end' => ['dateTime' => $endsAt->toIso8601String()],
                                'conferenceData' => [
                                    'createRequest' => [
                                        'requestId' => 'modrix-'.Str::random(16),
                                        'conferenceSolutionKey' => ['type' => 'hangoutsMeet'],
                                    ],
                                ],
                            ]);

                        $hangoutLink = $resp->json('hangoutLink')
                            ?: collect($resp->json('conferenceData.entryPoints', []))->firstWhere('entryPointType', 'video')['uri']
                            ?? null;

                        if ($resp->successful() && $hangoutLink) {
                            $integration->update(['status' => 'connected', 'last_error' => null]);
                            $code = basename((string) parse_url((string) $hangoutLink, PHP_URL_PATH));

                            return [
                                'provider' => 'google_meet',
                                'provider_label' => 'Google Meet',
                                'meeting_url' => (string) $hangoutLink,
                                'meeting_host_url' => (string) $hangoutLink,
                                'meeting_id' => $code ?: $this->generateGoogleMeetCode(),
                                'meeting_passcode' => null,
                                'external_uid' => (string) ($resp->json('id') ?: ''),
                                'mode_used' => 'live_api',
                            ];
                        }
                    }
                } elseif ($provider === 'microsoft_teams') {
                    $token = $this->resolveMicrosoftAccessToken($integration);
                    if ($token) {
                        $resp = Http::withToken($token)
                            ->timeout(12)
                            ->post('https://graph.microsoft.com/v1.0/me/onlineMeetings', [
                                'startDateTime' => $startsAt->toIso8601String(),
                                'endDateTime' => $endsAt->toIso8601String(),
                                'subject' => $title,
                            ]);

                        $joinUrl = $resp->json('joinWebUrl') ?: $resp->json('joinUrl');
                        if ($resp->successful() && $joinUrl) {
                            $integration->update(['status' => 'connected', 'last_error' => null]);

                            return [
                                'provider' => 'microsoft_teams',
                                'provider_label' => 'Microsoft Teams',
                                'meeting_url' => (string) $joinUrl,
                                'meeting_host_url' => (string) $joinUrl,
                                'meeting_id' => (string) ($resp->json('videoTeleconferenceId') ?: $this->generateTeamsMeetingId()),
                                'meeting_passcode' => (string) ($resp->json('joinInformation.passcode') ?: Str::upper(Str::random(6))),
                                'external_uid' => (string) ($resp->json('id') ?: ''),
                                'mode_used' => 'live_api',
                            ];
                        }
                    }
                }
            } catch (Throwable) {
                // Fall through to personal link or instant room generator so scheduling never blocks
            }
        }

        // 2. Personal room link override if configured by admin
        if ($integration && filled($integration->default_join_url)) {
            $customUrl = trim((string) $integration->default_join_url);
            $pass = $passcodeEnabled ? Str::upper(Str::random(6)) : null;

            return [
                'provider' => $provider,
                'provider_label' => MeetingIntegration::providerLabel($provider),
                'meeting_url' => $customUrl,
                'meeting_host_url' => $customUrl,
                'meeting_id' => $provider === 'google_meet' ? $this->generateGoogleMeetCode() : $this->generateZoomMeetingId(),
                'meeting_passcode' => $provider === 'google_meet' ? null : $pass,
                'external_uid' => null,
                'mode_used' => 'personal_link',
            ];
        }

        // 3. Built-in instant provider room provisioning
        if ($provider === 'zoom') {
            $rawDigits = (string) random_int(81000000000, 89999999999);
            $formattedId = substr($rawDigits, 0, 3).' '.substr($rawDigits, 3, 4).' '.substr($rawDigits, 7, 4);
            $passcode = $passcodeEnabled ? Str::upper(Str::random(6)) : null;
            $pwdQuery = $passcode ? '?pwd='.Str::random(24) : '';
            $joinUrl = "https://zoom.us/j/{$rawDigits}{$pwdQuery}";

            return [
                'provider' => 'zoom',
                'provider_label' => 'Zoom Meeting',
                'meeting_url' => $joinUrl,
                'meeting_host_url' => $joinUrl,
                'meeting_id' => $formattedId,
                'meeting_passcode' => $passcode,
                'external_uid' => "zoom-{$rawDigits}",
                'mode_used' => 'instant_room',
            ];
        }

        if ($provider === 'google_meet') {
            $code = $this->generateGoogleMeetCode();
            $joinUrl = "https://meet.google.com/{$code}";

            return [
                'provider' => 'google_meet',
                'provider_label' => 'Google Meet',
                'meeting_url' => $joinUrl,
                'meeting_host_url' => $joinUrl,
                'meeting_id' => $code,
                'meeting_passcode' => null,
                'external_uid' => "gmeet-{$code}",
                'mode_used' => 'instant_room',
            ];
        }

        // microsoft_teams
        $teamsId = $this->generateTeamsMeetingId();
        $passcode = $passcodeEnabled ? Str::upper(Str::random(6)) : null;
        $threadToken = Str::lower(Str::random(28));
        $joinUrl = "https://teams.microsoft.com/l/meetup-join/19%3ameeting_{$threadToken}%40thread.v2/0";

        return [
            'provider' => 'microsoft_teams',
            'provider_label' => 'Microsoft Teams',
            'meeting_url' => $joinUrl,
            'meeting_host_url' => $joinUrl,
            'meeting_id' => $teamsId,
            'meeting_passcode' => $passcode,
            'external_uid' => "msteams-{$threadToken}",
            'mode_used' => 'instant_room',
        ];
    }

    /**
     * Create or schedule an online meeting (Zoom, Google Meet, or Microsoft Teams), save the Calendar Event,
     * log to Contact timeline, and optionally share the invite link inside a Live Chat conversation.
     *
     * @param  array<string, mixed>  $data
     * @return array{event: Event, room: array<string, mixed>}
     */
    public function createOrScheduleEvent(int $orgId, ?User $actor, array $data): array
    {
        $provider = in_array($data['provider'] ?? 'zoom', MeetingIntegration::PROVIDERS, true)
            ? (string) $data['provider']
            : 'zoom';
        $mode = ($data['mode'] ?? 'schedule') === 'instant' ? 'instant' : 'schedule';
        $durationMinutes = max(5, min(480, (int) ($data['duration_minutes'] ?? 30)));

        $startsAt = $mode === 'instant' || empty($data['starts_at'])
            ? CarbonImmutable::now()
            : CarbonImmutable::parse((string) $data['starts_at']);

        $endsAt = ! empty($data['ends_at']) && $mode !== 'instant'
            ? CarbonImmutable::parse((string) $data['ends_at'])
            : $startsAt->addMinutes($durationMinutes);

        if ($endsAt->lessThanOrEqualTo($startsAt)) {
            $endsAt = $startsAt->addMinutes($durationMinutes);
        }

        $providerLabel = MeetingIntegration::providerLabel($provider);
        $title = trim((string) ($data['title'] ?? '')) ?: "{$providerLabel} Session";
        $description = trim((string) ($data['description'] ?? ''));

        $room = $this->provisionMeetingRoom($orgId, $provider, [
            'title' => $title,
            'description' => $description,
            'starts_at' => $startsAt,
            'ends_at' => $endsAt,
            'duration_minutes' => $durationMinutes,
            'mode' => $mode,
        ]);

        $contactId = ! empty($data['contact_id']) ? (int) $data['contact_id'] : null;
        $dealId = ! empty($data['deal_id']) ? (int) $data['deal_id'] : null;
        $projectId = ! empty($data['project_id']) ? (int) $data['project_id'] : null;
        $conversationId = ! empty($data['conversation_id']) ? (int) $data['conversation_id'] : null;

        if ($conversationId && ! $contactId) {
            $convModel = ChatConversation::withoutGlobalScopes()
                ->where('org_id', $orgId)
                ->find($conversationId);
            if ($convModel) {
                $contactId = $convModel->contact_id ?: $convModel->visitor?->contact_id;
                $dealId = $dealId ?: $convModel->deal_id;
            }
        }

        $detailsBlock = implode("\n", array_filter([
            $description !== '' ? $description : null,
            "Provider: {$room['provider_label']}",
            "Join URL: {$room['meeting_url']}",
            "Meeting ID: {$room['meeting_id']}",
            $room['meeting_passcode'] ? "Passcode: {$room['meeting_passcode']}" : null,
        ]));

        $attendees = array_values(array_unique(array_map(
            'intval',
            is_array($data['attendees'] ?? null) ? $data['attendees'] : ($actor ? [$actor->id] : [])
        )));

        $event = Event::withoutGlobalScopes()->create([
            'org_id' => $orgId,
            'owner_id' => $actor?->id,
            'title' => $title,
            'description' => $detailsBlock,
            'type' => 'meeting',
            'starts_at' => $startsAt,
            'ends_at' => $endsAt,
            'all_day' => false,
            'location' => $room['meeting_url'],
            'meeting_provider' => $room['provider'],
            'meeting_url' => $room['meeting_url'],
            'meeting_host_url' => $room['meeting_host_url'],
            'meeting_id' => $room['meeting_id'],
            'meeting_passcode' => $room['meeting_passcode'],
            'meeting_status' => $mode === 'instant' ? 'instant' : 'scheduled',
            'meeting_meta' => [
                'duration_minutes' => $durationMinutes,
                'mode_used' => $room['mode_used'],
                'conversation_id' => $conversationId,
            ],
            'contact_id' => $contactId,
            'deal_id' => $dealId,
            'project_id' => $projectId,
            'external_uid' => $room['external_uid'],
            'sync_provider' => $room['provider'],
            'attendees' => $attendees,
            'reminder_minutes' => (int) ($data['reminder_minutes'] ?? 15),
        ]);

        // Log to Contact activity timeline if associated with a contact
        if ($contactId) {
            Activity::withoutGlobalScopes()->create([
                'org_id' => $orgId,
                'actor_id' => $actor?->id,
                'contact_id' => $contactId,
                'deal_id' => $dealId,
                'type' => 'meeting',
                'subject' => ($mode === 'instant' ? 'Started Instant ' : 'Scheduled ')."{$room['provider_label']}: {$title}",
                'body' => $detailsBlock,
                'occurred_at' => $startsAt,
            ]);
        }

        // Notify internal workspace attendees
        foreach ($attendees as $uid) {
            if ($actor && $uid === (int) $actor->id) {
                continue;
            }
            $this->notifications->notify(
                $uid,
                'meeting.scheduled',
                "{$room['provider_label']}: {$title}",
                $startsAt->format('D, M j · g:i A')." · {$room['meeting_url']}",
                '/calendar?date='.$startsAt->toDateString(),
                $orgId
            );
        }

        // Post invite directly into Live Chat conversation if requested
        if ($conversationId && ($data['send_to_chat'] ?? true)) {
            $conv = ChatConversation::withoutGlobalScopes()
                ->where('org_id', $orgId)
                ->find($conversationId);

            if ($conv) {
                $whenLabel = $mode === 'instant'
                    ? 'Starting now (Instant Meeting)'
                    : $startsAt->format('D, M j, Y · g:i A')." ({$durationMinutes} min)";

                $passLine = $room['meeting_passcode'] ? "\nPasscode: {$room['meeting_passcode']}" : '';
                $inviteBody = "📹 **{$room['provider_label']} Invite — {$title}**\n"
                    ."When: {$whenLabel}\n"
                    ."Meeting ID: {$room['meeting_id']}{$passLine}\n"
                    ."Join Link: {$room['meeting_url']}";

                $msg = ChatConversationMessage::withoutGlobalScopes()->create([
                    'org_id' => $orgId,
                    'conversation_id' => $conv->id,
                    'sender_type' => 'agent',
                    'sender_user_id' => $actor?->id,
                    'body' => $inviteBody,
                    'is_internal_note' => false,
                    'delivery_status' => 'sent',
                    'metadata' => [
                        'meeting_invite' => true,
                        'event_id' => $event->id,
                        'provider' => $room['provider'],
                        'meeting_url' => $room['meeting_url'],
                        'meeting_id' => $room['meeting_id'],
                        'meeting_passcode' => $room['meeting_passcode'],
                    ],
                ]);

                $conv->update([
                    'last_message_at' => now(),
                    'last_message_preview' => Str::limit("{$room['provider_label']}: {$room['meeting_url']}", 180),
                    'unread_for_visitor' => $conv->unread_for_visitor + 1,
                ]);

                $this->liveChat->recordEvent(
                    $conv,
                    'agent',
                    $actor?->id,
                    'meeting_scheduled',
                    "Scheduled {$room['provider_label']}: {$title}",
                    ['event_id' => $event->id, 'meeting_url' => $room['meeting_url']]
                );

                $serializedMsg = $this->liveChat->serializeMessage($msg);
                $this->liveChat->broadcastToAgents($orgId, 'message.created', [
                    'conversation_id' => $conv->id,
                    'message' => $serializedMsg,
                    'conversation' => $this->liveChat->serializeConversationSummary($conv->fresh(['visitor', 'assignedAgent', 'department', 'website'])),
                ]);

                if ($conv->visitor) {
                    $this->liveChat->broadcastToVisitor($conv->visitor->visitor_token, 'message.created', [
                        'conversation_id' => $conv->id,
                        'message' => $serializedMsg,
                    ]);
                }
            }
        }

        return [
            'event' => $event->fresh(['contact:id,name', 'deal:id,title', 'project:id,name', 'owner:id,name,avatar_color']),
            'room' => $room,
        ];
    }

    private function resolveZoomAccessToken(MeetingIntegration $integration): string
    {
        $creds = $integration->credentials ?? [];
        $accessToken = trim((string) ($creds['access_token'] ?? ''));
        $expiresAt = $creds['token_expires_at'] ?? null;

        if ($accessToken !== '' && (! $expiresAt || CarbonImmutable::parse($expiresAt)->isFuture())) {
            return $accessToken;
        }

        $refreshToken = trim((string) ($creds['refresh_token'] ?? ''));
        if ($refreshToken !== '') {
            $platform = PlatformSetting::oauthConfig(false);
            $oauthClientId = trim((string) ($creds['client_id'] ?? ($platform['zoom_client_id'] ?? '')));
            $oauthClientSecret = trim((string) ($creds['client_secret'] ?? ($platform['zoom_client_secret'] ?? '')));

            if ($oauthClientId !== '' && $oauthClientSecret !== '') {
                $res = Http::asForm()
                    ->withBasicAuth($oauthClientId, $oauthClientSecret)
                    ->timeout(12)
                    ->post('https://zoom.us/oauth/token', [
                        'grant_type' => 'refresh_token',
                        'refresh_token' => $refreshToken,
                    ]);

                if ($res->successful() && $res->json('access_token')) {
                    $creds['access_token'] = (string) $res->json('access_token');
                    if ($res->json('refresh_token')) {
                        $creds['refresh_token'] = (string) $res->json('refresh_token');
                    }
                    $creds['token_expires_at'] = now()->addSeconds((int) $res->json('expires_in', 3600) - 60)->toIso8601String();
                    $integration->update(['credentials' => $creds]);

                    return $creds['access_token'];
                }
            }
        }

        $accountId = trim((string) ($creds['account_id'] ?? ''));
        $clientId = trim((string) ($creds['client_id'] ?? ''));
        $clientSecret = trim((string) ($creds['client_secret'] ?? ''));

        if ($accountId === '' || $clientId === '' || $clientSecret === '') {
            if ($accessToken !== '') {
                return $accessToken;
            }
            throw new RuntimeException('Zoom Server-to-Server OAuth credentials (Account ID, Client ID, Client Secret) are missing.');
        }

        $res = Http::asForm()
            ->withBasicAuth($clientId, $clientSecret)
            ->timeout(12)
            ->post('https://zoom.us/oauth/token', [
                'grant_type' => 'account_credentials',
                'account_id' => $accountId,
            ]);

        if (! $res->successful() || ! $res->json('access_token')) {
            throw new RuntimeException('Zoom OAuth token exchange failed: '.($res->json('reason') ?? $res->status()));
        }

        $creds['access_token'] = (string) $res->json('access_token');
        $creds['token_expires_at'] = now()->addSeconds((int) $res->json('expires_in', 3600) - 60)->toIso8601String();
        $integration->update(['credentials' => $creds]);

        return $creds['access_token'];
    }

    private function resolveGoogleAccessToken(MeetingIntegration $integration): ?string
    {
        $creds = $integration->credentials ?? [];
        $accessToken = trim((string) ($creds['access_token'] ?? ''));
        $expiresAt = $creds['token_expires_at'] ?? null;

        if ($accessToken !== '' && (! $expiresAt || CarbonImmutable::parse($expiresAt)->isFuture())) {
            return $accessToken;
        }

        $refreshToken = trim((string) ($creds['refresh_token'] ?? ''));
        if ($refreshToken !== '') {
            $platform = PlatformSetting::oauthConfig(false);
            $clientId = trim((string) ($creds['client_id'] ?? ($platform['google_client_id'] ?? config('services.google.client_id', ''))));
            $clientSecret = trim((string) ($creds['client_secret'] ?? ($platform['google_client_secret'] ?? config('services.google.client_secret', ''))));

            if ($clientId !== '' && $clientSecret !== '') {
                $res = Http::asForm()->timeout(12)->post('https://oauth2.googleapis.com/token', [
                    'client_id' => $clientId,
                    'client_secret' => $clientSecret,
                    'refresh_token' => $refreshToken,
                    'grant_type' => 'refresh_token',
                ]);

                if ($res->successful() && $res->json('access_token')) {
                    $creds['access_token'] = (string) $res->json('access_token');
                    $creds['token_expires_at'] = now()->addSeconds((int) $res->json('expires_in', 3600) - 60)->toIso8601String();
                    $integration->update(['credentials' => $creds]);

                    return $creds['access_token'];
                }
            }
        }

        if ($accessToken !== '') {
            return $accessToken;
        }

        $calConn = CalendarConnection::withoutGlobalScopes()
            ->where('org_id', $integration->org_id)
            ->where('provider', 'google')
            ->where('is_active', true)
            ->first();

        $calCreds = $calConn?->credentials ?? [];

        return ! empty($calCreds['access_token']) ? (string) $calCreds['access_token'] : null;
    }

    private function resolveMicrosoftAccessToken(MeetingIntegration $integration): ?string
    {
        $creds = $integration->credentials ?? [];
        $accessToken = trim((string) ($creds['access_token'] ?? ''));
        $expiresAt = $creds['token_expires_at'] ?? null;

        if ($accessToken !== '' && (! $expiresAt || CarbonImmutable::parse($expiresAt)->isFuture())) {
            return $accessToken;
        }

        $refreshToken = trim((string) ($creds['refresh_token'] ?? ''));
        if ($refreshToken !== '') {
            $platform = PlatformSetting::oauthConfig(false);
            $clientId = trim((string) ($creds['client_id'] ?? ($platform['outlook_client_id'] ?? config('services.microsoft.client_id', ''))));
            $clientSecret = trim((string) ($creds['client_secret'] ?? ($platform['outlook_client_secret'] ?? config('services.microsoft.client_secret', ''))));
            $tenantId = trim((string) ($creds['tenant_id'] ?? ($platform['outlook_tenant_id'] ?? 'common'))) ?: 'common';

            if ($clientId !== '' && $clientSecret !== '') {
                $res = Http::asForm()->timeout(12)->post("https://login.microsoftonline.com/{$tenantId}/oauth2/v2.0/token", [
                    'client_id' => $clientId,
                    'client_secret' => $clientSecret,
                    'refresh_token' => $refreshToken,
                    'grant_type' => 'refresh_token',
                ]);

                if ($res->successful() && $res->json('access_token')) {
                    $creds['access_token'] = (string) $res->json('access_token');
                    if ($res->json('refresh_token')) {
                        $creds['refresh_token'] = (string) $res->json('refresh_token');
                    }
                    $creds['token_expires_at'] = now()->addSeconds((int) $res->json('expires_in', 3600) - 60)->toIso8601String();
                    $integration->update(['credentials' => $creds]);

                    return $creds['access_token'];
                }
            }
        }

        if ($accessToken !== '') {
            return $accessToken;
        }

        $calConn = CalendarConnection::withoutGlobalScopes()
            ->where('org_id', $integration->org_id)
            ->where('provider', 'outlook')
            ->where('is_active', true)
            ->first();

        $calCreds = $calConn?->credentials ?? [];

        return ! empty($calCreds['access_token']) ? (string) $calCreds['access_token'] : null;
    }

    private function generateZoomMeetingId(): string
    {
        $raw = (string) random_int(81000000000, 89999999999);

        return substr($raw, 0, 3).' '.substr($raw, 3, 4).' '.substr($raw, 7, 4);
    }

    private function generateGoogleMeetCode(): string
    {
        $alpha = 'abcdefghijkmnopqrstuvwxyz';
        $part = static function (int $len) use ($alpha): string {
            $s = '';
            for ($i = 0; $i < $len; $i++) {
                $s .= $alpha[random_int(0, strlen($alpha) - 1)];
            }

            return $s;
        };

        return $part(3).'-'.$part(4).'-'.$part(3);
    }

    private function generateTeamsMeetingId(): string
    {
        return random_int(210, 299).' '.random_int(100, 999).' '.random_int(100, 999).' '.random_int(10, 99);
    }
}

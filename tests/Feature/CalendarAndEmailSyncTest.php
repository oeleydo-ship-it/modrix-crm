<?php

namespace Tests\Feature;

use App\Models\Activity;
use App\Models\CalendarConnection;
use App\Models\Contact;
use App\Models\EmailConnection;
use App\Models\Event;
use App\Models\Organization;
use App\Models\SyncedEmail;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class CalendarAndEmailSyncTest extends TestCase
{
    use RefreshDatabase;

    private function createOrgAdmin(): array
    {
        $user = User::factory()->create();
        $org = Organization::create([
            'name' => 'Sync Test Org',
            'slug' => 'sync-test-org',
            'owner_id' => $user->id,
        ]);
        $org->users()->attach($user->id, ['role' => 'owner']);
        $user->update(['current_org_id' => $org->id]);

        return [$user, $org];
    }

    public function test_setup_integrations_section_loads_and_saves_config(): void
    {
        [$user, $org] = $this->createOrgAdmin();

        $this->actingAs($user)
            ->get('/setup?section=integrations')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('Setup/Index')
                ->where('initialSection', 'integrations')
                ->has('setup.integrations')
                ->has('oauthCallbacks.google')
                ->has('oauthCallbacks.outlook')
            );

        $this->actingAs($user)
            ->patchJson('/setup/integrations', [
                'calendar_sync_enabled' => true,
                'calendar_sync_interval_minutes' => 30,
                'calendar_default_event_type' => 'call',
                'email_sync_enabled' => true,
                'email_sync_interval_minutes' => 15,
                'email_auto_log_to_contacts' => true,
                'email_auto_create_leads' => true,
            ])
            ->assertOk()
            ->assertJsonPath('setup.integrations.calendar_sync_interval_minutes', 30)
            ->assertJsonPath('setup.integrations.email_auto_create_leads', true);
    }

    public function test_ics_calendar_connection_test_and_sync_upserts_events(): void
    {
        [$user, $org] = $this->createOrgAdmin();

        $icsPayload = implode("\r\n", [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'PRODID:-//Test//Outlook ICS//EN',
            'BEGIN:VEVENT',
            'UID:outlook-evt-001',
            'SUMMARY:Quarterly Roadmap Review',
            'DESCRIPTION:Review Q4 targets\\nWith leadership team',
            'LOCATION:Microsoft Teams',
            'DTSTART:20261120T140000Z',
            'DTEND:20261120T150000Z',
            'END:VEVENT',
            'BEGIN:VEVENT',
            'UID:outlook-evt-002',
            'SUMMARY:Company Holiday',
            'DTSTART;VALUE=DATE:20261125',
            'DTEND;VALUE=DATE:20261126',
            'END:VEVENT',
            'END:VCALENDAR',
        ]);

        Http::fake([
            'https://outlook.example.com/calendar.ics' => Http::response($icsPayload, 200),
        ]);

        $createRes = $this->actingAs($user)
            ->postJson('/setup/calendar-connections', [
                'provider' => 'outlook',
                'name' => 'Outlook ICS Feed',
                'account_email' => 'alex@company.com',
                'feed_url' => 'https://outlook.example.com/calendar.ics',
                'sync_direction' => 'pull',
                'default_event_type' => 'meeting',
            ])
            ->assertCreated();

        $connId = $createRes->json('connection.id');

        $this->actingAs($user)
            ->postJson("/setup/calendar-connections/{$connId}/test")
            ->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('details.event_count', 2);

        $this->actingAs($user)
            ->postJson("/setup/calendar-connections/{$connId}/sync")
            ->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('synced', 2);

        $this->assertDatabaseCount('events', 2);
        $this->assertDatabaseHas('events', [
            'org_id' => $org->id,
            'calendar_connection_id' => $connId,
            'external_uid' => 'outlook-evt-001',
            'title' => 'Quarterly Roadmap Review',
            'location' => 'Microsoft Teams',
            'sync_provider' => 'outlook',
            'all_day' => false,
        ]);
        $this->assertDatabaseHas('events', [
            'org_id' => $org->id,
            'external_uid' => 'outlook-evt-002',
            'title' => 'Company Holiday',
            'all_day' => true,
        ]);

        // Re-syncing should update in place, not duplicate
        $this->actingAs($user)
            ->post('/calendar/sync')
            ->assertRedirect();

        $this->assertDatabaseCount('events', 2);
    }

    public function test_google_and_outlook_oauth_calendar_sync(): void
    {
        [$user, $org] = $this->createOrgAdmin();

        $googleConn = CalendarConnection::create([
            'org_id' => $org->id,
            'user_id' => $user->id,
            'provider' => 'google',
            'name' => 'Google Primary',
            'external_calendar_id' => 'primary',
            'credentials' => [
                'access_token' => 'fake-google-token',
                'token_expires_at' => now()->addHour()->toIso8601String(),
            ],
            'is_active' => true,
        ]);

        $outlookConn = CalendarConnection::create([
            'org_id' => $org->id,
            'user_id' => $user->id,
            'provider' => 'outlook',
            'name' => 'Outlook Graph',
            'credentials' => [
                'access_token' => 'fake-ms-token',
                'token_expires_at' => now()->addHour()->toIso8601String(),
            ],
            'is_active' => true,
        ]);

        Http::fake([
            'https://www.googleapis.com/calendar/v3/calendars/primary/events*' => Http::response([
                'items' => [
                    [
                        'id' => 'gcal-101',
                        'summary' => 'Google Partner Sync',
                        'location' => 'Google Meet',
                        'start' => ['dateTime' => '2026-11-21T10:00:00Z'],
                        'end' => ['dateTime' => '2026-11-21T11:00:00Z'],
                    ],
                ],
            ], 200),
            'https://graph.microsoft.com/v1.0/me/calendarView*' => Http::response([
                'value' => [
                    [
                        'id' => 'ms-202',
                        'subject' => 'Microsoft Architecture Call',
                        'bodyPreview' => 'Discuss API sync',
                        'location' => ['displayName' => 'Teams Room'],
                        'start' => ['dateTime' => '2026-11-22T15:00:00', 'timeZone' => 'UTC'],
                        'end' => ['dateTime' => '2026-11-22T16:00:00', 'timeZone' => 'UTC'],
                        'isAllDay' => false,
                    ],
                ],
            ], 200),
        ]);

        $this->actingAs($user)
            ->postJson("/setup/calendar-connections/{$googleConn->id}/sync")
            ->assertOk()
            ->assertJsonPath('synced', 1);

        $this->actingAs($user)
            ->postJson("/setup/calendar-connections/{$outlookConn->id}/sync")
            ->assertOk()
            ->assertJsonPath('synced', 1);

        $this->assertDatabaseHas('events', [
            'org_id' => $org->id,
            'external_uid' => 'gcal-101',
            'sync_provider' => 'google',
        ]);
        $this->assertDatabaseHas('events', [
            'org_id' => $org->id,
            'external_uid' => 'ms-202',
            'sync_provider' => 'outlook',
        ]);
    }

    public function test_email_sync_connection_and_contact_activity_logging(): void
    {
        [$user, $org] = $this->createOrgAdmin();

        $contact = Contact::create([
            'org_id' => $org->id,
            'owner_id' => $user->id,
            'name' => 'Elena Rostova',
            'email' => 'elena@clientcorp.com',
            'record_type' => 'contact',
        ]);

        $createRes = $this->actingAs($user)
            ->postJson('/setup/email-connections', [
                'provider' => 'outlook',
                'name' => 'Sales Outlook',
                'email_address' => 'sales@modrixcrm.test',
                'auth_type' => 'oauth',
                'access_token' => 'fake-outlook-mail-token',
                'auto_log_to_contacts' => true,
            ])
            ->assertCreated()
            ->assertJsonPath('connection.imap_host', 'outlook.office365.com')
            ->assertJsonMissingPath('connection.credentials');

        $connId = $createRes->json('connection.id');

        Http::fake([
            'https://graph.microsoft.com/v1.0/me' => Http::response([
                'mail' => 'sales@modrixcrm.test',
            ], 200),
            'https://graph.microsoft.com/v1.0/me/messages*' => Http::response([
                'value' => [
                    [
                        'id' => 'msg-1',
                        'internetMessageId' => '<msg-1@clientcorp.com>',
                        'conversationId' => 'conv-1',
                        'subject' => 'Contract Redlines Attached',
                        'bodyPreview' => 'Please review the updated MSA.',
                        'body' => ['contentType' => 'text', 'content' => 'Please review the updated MSA.'],
                        'from' => ['emailAddress' => ['address' => 'elena@clientcorp.com', 'name' => 'Elena Rostova']],
                        'toRecipients' => [['emailAddress' => ['address' => 'sales@modrixcrm.test']]],
                        'ccRecipients' => [],
                        'receivedDateTime' => '2026-11-17T12:00:00Z',
                        'isRead' => false,
                    ],
                ],
            ], 200),
        ]);

        $this->actingAs($user)
            ->postJson("/setup/email-connections/{$connId}/test")
            ->assertOk()
            ->assertJsonPath('ok', true);

        $this->actingAs($user)
            ->postJson("/setup/email-connections/{$connId}/sync")
            ->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('synced', 1)
            ->assertJsonPath('logged_activities', 1);

        $this->assertDatabaseHas('synced_emails', [
            'org_id' => $org->id,
            'email_connection_id' => $connId,
            'contact_id' => $contact->id,
            'from_email' => 'elena@clientcorp.com',
            'subject' => 'Contract Redlines Attached',
            'direction' => 'inbound',
        ]);

        $this->assertDatabaseHas('activities', [
            'org_id' => $org->id,
            'contact_id' => $contact->id,
            'type' => 'email',
            'subject' => 'Received: Contract Redlines Attached',
        ]);

        $this->actingAs($user)
            ->getJson("/setup/email-connections/{$connId}/messages")
            ->assertOk()
            ->assertJsonCount(1, 'messages');
    }
}

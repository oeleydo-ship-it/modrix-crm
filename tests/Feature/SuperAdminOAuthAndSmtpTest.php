<?php

namespace Tests\Feature;

use App\Models\CalendarConnection;
use App\Models\EmailConnection;
use App\Models\Organization;
use App\Models\PlatformSetting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class SuperAdminOAuthAndSmtpTest extends TestCase
{
    use RefreshDatabase;

    private function createSuperAdmin(): User
    {
        return User::factory()->create([
            'is_superadmin' => true,
            'email' => 'superadmin-oauth@modrixcrm.io',
        ]);
    }

    private function createOrgAdmin(): array
    {
        $user = User::factory()->create([
            'is_superadmin' => false,
        ]);
        $org = Organization::create([
            'name' => 'OAuth Sync Org',
            'slug' => 'oauth-sync-org',
            'owner_id' => $user->id,
        ]);
        $org->users()->attach($user->id, ['role' => 'owner']);
        $user->update(['current_org_id' => $org->id]);

        return [$user, $org];
    }

    public function test_superadmin_settings_loads_oauth_and_smtp_props_and_saves_masked_oauth_credentials(): void
    {
        $superAdmin = $this->createSuperAdmin();
        [$regularUser] = $this->createOrgAdmin();

        // Non-superadmin is forbidden
        $this->actingAs($regularUser)
            ->patch('/superadmin/settings/oauth', [
                'google_enabled' => true,
                'google_login_enabled' => true,
                'google_sync_enabled' => true,
                'outlook_enabled' => true,
                'outlook_login_enabled' => true,
                'outlook_sync_enabled' => true,
            ])
            ->assertForbidden();

        // Initial load has oauth, oauthCallbacks, and smtp props
        $this->actingAs($superAdmin)
            ->get('/superadmin/settings')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('SuperAdmin/Settings')
                ->has('oauth')
                ->has('oauthCallbacks.google_login')
                ->has('oauthCallbacks.google_sync')
                ->has('oauthCallbacks.outlook_login')
                ->has('oauthCallbacks.outlook_sync')
                ->has('smtp')
            );

        // Save Google & Outlook OAuth credentials
        $this->actingAs($superAdmin)
            ->patch('/superadmin/settings/oauth', [
                'google_enabled' => true,
                'google_client_id' => 'google-platform-client-id',
                'google_client_secret' => 'google-super-secret-9876',
                'google_login_enabled' => true,
                'google_sync_enabled' => true,
                'outlook_enabled' => true,
                'outlook_client_id' => 'outlook-platform-client-id',
                'outlook_client_secret' => 'outlook-super-secret-4321',
                'outlook_tenant_id' => 'contoso-tenant-id',
                'outlook_login_enabled' => true,
                'outlook_sync_enabled' => true,
            ])
            ->assertRedirect();

        // Verify props mask secrets and never expose raw secrets
        $this->actingAs($superAdmin)
            ->get('/superadmin/settings')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('oauth.google_enabled', true)
                ->where('oauth.google_client_id', 'google-platform-client-id')
                ->where('oauth.google_has_secret', true)
                ->where('oauth.google_client_secret_preview', '••••••••9876')
                ->where('oauth.google_configured', true)
                ->missing('oauth.google_client_secret')
                ->where('oauth.outlook_enabled', true)
                ->where('oauth.outlook_client_id', 'outlook-platform-client-id')
                ->where('oauth.outlook_tenant_id', 'contoso-tenant-id')
                ->where('oauth.outlook_has_secret', true)
                ->where('oauth.outlook_client_secret_preview', '••••••••4321')
                ->where('oauth.outlook_configured', true)
                ->missing('oauth.outlook_client_secret')
            );

        // Updating with blank/masked secrets preserves stored secrets
        $this->actingAs($superAdmin)
            ->patch('/superadmin/settings/oauth', [
                'google_enabled' => true,
                'google_client_id' => 'google-platform-client-id-v2',
                'google_client_secret' => '',
                'google_login_enabled' => true,
                'google_sync_enabled' => false,
                'outlook_enabled' => true,
                'outlook_client_id' => 'outlook-platform-client-id',
                'outlook_client_secret' => '••••••••4321',
                'outlook_tenant_id' => '',
                'outlook_login_enabled' => false,
                'outlook_sync_enabled' => true,
            ])
            ->assertRedirect();

        $unmasked = PlatformSetting::oauthConfig(false);
        $this->assertSame('google-platform-client-id-v2', $unmasked['google_client_id']);
        $this->assertSame('google-super-secret-9876', $unmasked['google_client_secret']);
        $this->assertSame('outlook-super-secret-4321', $unmasked['outlook_client_secret']);
        $this->assertSame('common', $unmasked['outlook_tenant_id']);
    }

    public function test_superadmin_smtp_settings_update_and_test_email_cleanly(): void
    {
        $superAdmin = $this->createSuperAdmin();

        $this->actingAs($superAdmin)
            ->patch('/superadmin/settings/smtp', [
                'mailer' => 'smtp',
                'host' => 'smtp.office365.com',
                'port' => 587,
                'encryption' => 'tls',
                'username' => 'crm@contoso.com',
                'password' => 'smtp-app-password-5678',
                'from_address' => 'crm@contoso.com',
                'from_name' => 'Contoso CRM',
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->actingAs($superAdmin)
            ->get('/superadmin/settings')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('smtp.mailer', 'smtp')
                ->where('smtp.host', 'smtp.office365.com')
                ->where('smtp.port', '587')
                ->where('smtp.encryption', 'tls')
                ->where('smtp.username', 'crm@contoso.com')
                ->where('smtp.has_password', true)
                ->where('smtp.password_preview', '••••••••5678')
                ->where('smtp.from_address', 'crm@contoso.com')
                ->where('smtp.from_name', 'Contoso CRM')
            );

        // Blank/masked password preserves existing password
        $this->actingAs($superAdmin)
            ->patch('/superadmin/settings/smtp', [
                'mailer' => 'smtp',
                'host' => 'smtp.gmail.com',
                'port' => 587,
                'encryption' => 'tls',
                'username' => 'crm@gmail.com',
                'password' => '••••••••5678',
                'from_address' => 'crm@gmail.com',
                'from_name' => 'Gmail CRM',
            ])
            ->assertRedirect();

        $this->assertSame('smtp-app-password-5678', PlatformSetting::getValue('smtp.password'));

        Mail::fake();
        $this->actingAs($superAdmin)
            ->post('/superadmin/settings/smtp/test', [
                'to' => 'verify@example.com',
            ])
            ->assertRedirect()
            ->assertSessionHas('success');
    }

    public function test_calendar_and_email_oauth_redirect_and_sync_fallback_to_superadmin_platform_oauth(): void
    {
        $superAdmin = $this->createSuperAdmin();
        [$user, $org] = $this->createOrgAdmin();

        // Configure SuperAdmin Platform OAuth for Google & Outlook
        $this->actingAs($superAdmin)
            ->patch('/superadmin/settings/oauth', [
                'google_enabled' => true,
                'google_client_id' => 'platform-google-cid',
                'google_client_secret' => 'platform-google-secret',
                'google_login_enabled' => true,
                'google_sync_enabled' => true,
                'outlook_enabled' => true,
                'outlook_client_id' => 'platform-outlook-cid',
                'outlook_client_secret' => 'platform-outlook-secret',
                'outlook_tenant_id' => 'platform-tenant-123',
                'outlook_login_enabled' => true,
                'outlook_sync_enabled' => true,
            ])
            ->assertRedirect();

        // Setup/Index shows platformOauthStatus configured
        $this->actingAs($user)
            ->get('/setup?section=integrations')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('platformOauth.google_configured', true)
                ->where('platformOauth.outlook_configured', true)
            );

        // Create CalendarConnection (Google) and EmailConnection (Outlook) WITHOUT connection-level client_id/secret
        $calendarConn = CalendarConnection::create([
            'org_id' => $org->id,
            'user_id' => $user->id,
            'provider' => 'google',
            'name' => 'Platform Google Cal',
            'account_email' => 'cal@example.com',
            'sync_direction' => 'pull',
            'default_event_type' => 'meeting',
            'is_active' => true,
            'credentials' => [
                'access_token' => 'expired-google-token',
                'refresh_token' => 'google-refresh-xyz',
                'token_expires_at' => now()->subHour()->toIso8601String(),
            ],
        ]);

        $emailConn = EmailConnection::create([
            'org_id' => $org->id,
            'user_id' => $user->id,
            'provider' => 'outlook',
            'name' => 'Platform Outlook Mail',
            'email_address' => 'mail@contoso.com',
            'auth_type' => 'oauth',
            'folder' => 'INBOX',
            'sync_interval_minutes' => 10,
            'auto_log_to_contacts' => true,
            'auto_create_leads' => false,
            'is_active' => true,
            'credentials' => [
                'access_token' => 'expired-outlook-token',
                'refresh_token' => 'outlook-refresh-xyz',
                'token_expires_at' => now()->subHour()->toIso8601String(),
            ],
        ]);

        // 1) OAuth Redirect falls back to platform client_id & tenant_id
        $calRedirect = $this->actingAs($user)
            ->get("/integrations/oauth/google/redirect?kind=calendar&connection_id={$calendarConn->id}");
        $calRedirect->assertRedirect();
        $calLocation = (string) $calRedirect->headers->get('Location');
        $this->assertStringContainsString('accounts.google.com', $calLocation);
        $this->assertStringContainsString('client_id=platform-google-cid', $calLocation);

        $mailRedirect = $this->actingAs($user)
            ->get("/integrations/oauth/outlook/redirect?kind=email&connection_id={$emailConn->id}");
        $mailRedirect->assertRedirect();
        $mailLocation = (string) $mailRedirect->headers->get('Location');
        $this->assertStringContainsString('login.microsoftonline.com/platform-tenant-123/', $mailLocation);
        $this->assertStringContainsString('client_id=platform-outlook-cid', $mailLocation);

        // 2) Sync token refresh falls back to platform client_id & client_secret
        Http::fake([
            'https://oauth2.googleapis.com/token' => Http::response([
                'access_token' => 'refreshed-google-token',
                'expires_in' => 3600,
            ], 200),
            'https://www.googleapis.com/calendar/v3/calendars/primary/events*' => Http::response([
                'items' => [
                    [
                        'id' => 'gcal-platform-evt-1',
                        'summary' => 'Platform Fallback Event',
                        'start' => ['dateTime' => '2026-11-22T10:00:00Z'],
                        'end' => ['dateTime' => '2026-11-22T11:00:00Z'],
                    ],
                ],
            ], 200),
            'https://login.microsoftonline.com/platform-tenant-123/oauth2/v2.0/token' => Http::response([
                'access_token' => 'refreshed-outlook-token',
                'expires_in' => 3600,
            ], 200),
            'https://graph.microsoft.com/v1.0/me/messages*' => Http::response([
                'value' => [
                    [
                        'id' => 'outlook-platform-msg-1',
                        'internetMessageId' => '<platform-msg-1@contoso.com>',
                        'subject' => 'Platform OAuth Email',
                        'bodyPreview' => 'Synced via SuperAdmin OAuth fallback.',
                        'from' => ['emailAddress' => ['address' => 'lead@client.com', 'name' => 'Client Lead']],
                        'toRecipients' => [['emailAddress' => ['address' => 'mail@contoso.com']]],
                        'receivedDateTime' => '2026-11-22T09:00:00Z',
                        'isRead' => false,
                    ],
                ],
            ], 200),
        ]);

        $this->actingAs($user)
            ->postJson("/setup/calendar-connections/{$calendarConn->id}/sync")
            ->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('synced', 1);

        $this->actingAs($user)
            ->postJson("/setup/email-connections/{$emailConn->id}/sync")
            ->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('synced', 1);

        Http::assertSent(function ($request) {
            return $request->url() === 'https://oauth2.googleapis.com/token'
                && $request['client_id'] === 'platform-google-cid'
                && $request['client_secret'] === 'platform-google-secret';
        });

        Http::assertSent(function ($request) {
            return $request->url() === 'https://login.microsoftonline.com/platform-tenant-123/oauth2/v2.0/token'
                && $request['client_id'] === 'platform-outlook-cid'
                && $request['client_secret'] === 'platform-outlook-secret';
        });

        $this->assertDatabaseHas('events', [
            'org_id' => $org->id,
            'external_uid' => 'gcal-platform-evt-1',
            'title' => 'Platform Fallback Event',
        ]);
        $this->assertDatabaseHas('synced_emails', [
            'org_id' => $org->id,
            'email_connection_id' => $emailConn->id,
            'from_email' => 'lead@client.com',
            'subject' => 'Platform OAuth Email',
        ]);
    }

    public function test_social_login_redirect_and_callback_authenticate_existing_user(): void
    {
        $superAdmin = $this->createSuperAdmin();
        [$user, $org] = $this->createOrgAdmin();
        $user->update(['email' => 'alice@company.com']);

        // Disabled by default -> redirects to login with error
        $this->get('/auth/oauth/google/redirect')
            ->assertRedirect(route('login'))
            ->assertSessionHas('error');

        // Enable Google & Outlook login in SuperAdmin
        $this->actingAs($superAdmin)
            ->patch('/superadmin/settings/oauth', [
                'google_enabled' => true,
                'google_client_id' => 'social-google-cid',
                'google_client_secret' => 'social-google-secret',
                'google_login_enabled' => true,
                'google_sync_enabled' => true,
                'outlook_enabled' => true,
                'outlook_client_id' => 'social-outlook-cid',
                'outlook_client_secret' => 'social-outlook-secret',
                'outlook_tenant_id' => 'common',
                'outlook_login_enabled' => true,
                'outlook_sync_enabled' => true,
            ])
            ->assertRedirect();

        // Log out SuperAdmin so guest routes (/login, /auth/oauth/*) are tested as a guest
        $this->post('/logout');
        $this->assertGuest();

        // Login page receives enabled flags
        $this->get('/login')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('Auth/Login')
                ->where('googleLoginEnabled', true)
                ->where('outlookLoginEnabled', true)
            );

        // Google redirect sets session state & redirects to Google
        $googleRedirect = $this->get('/auth/oauth/google/redirect');
        $googleRedirect->assertRedirect();
        $googleUrl = (string) $googleRedirect->headers->get('Location');
        $this->assertStringContainsString('accounts.google.com/o/oauth2/v2/auth', $googleUrl);
        $this->assertStringContainsString('client_id=social-google-cid', $googleUrl);

        parse_str((string) parse_url($googleUrl, PHP_URL_QUERY), $googleQuery);
        $googleState = $googleQuery['state'] ?? '';
        $this->assertNotEmpty($googleState);

        Http::fake([
            'https://oauth2.googleapis.com/token' => Http::response([
                'access_token' => 'google-login-token',
            ], 200),
            'https://www.googleapis.com/oauth2/v2/userinfo' => Http::response([
                'email' => 'alice@company.com',
                'verified_email' => true,
                'name' => 'Alice',
            ], 200),
            'https://login.microsoftonline.com/common/oauth2/v2.0/token' => Http::response([
                'access_token' => 'outlook-login-token',
            ], 200),
            'https://graph.microsoft.com/v1.0/me' => Http::response([
                'mail' => 'alice@company.com',
                'userPrincipalName' => 'alice@company.com',
                'displayName' => 'Alice',
            ], 200),
        ]);

        // Google callback authenticates Alice
        $this->get("/auth/oauth/google/callback?code=auth-code-123&state={$googleState}")
            ->assertRedirect('/');
        $this->assertAuthenticatedAs($user);
        $this->assertSame($org->id, session('current_org_id'));

        // Log out and test Outlook social login
        $this->post('/logout');
        $this->assertGuest();

        $outlookRedirect = $this->get('/auth/oauth/outlook/redirect');
        $outlookRedirect->assertRedirect();
        $outlookUrl = (string) $outlookRedirect->headers->get('Location');
        $this->assertStringContainsString('login.microsoftonline.com/common/oauth2/v2.0/authorize', $outlookUrl);
        $this->assertStringContainsString('client_id=social-outlook-cid', $outlookUrl);

        parse_str((string) parse_url($outlookUrl, PHP_URL_QUERY), $outlookQuery);
        $outlookState = $outlookQuery['state'] ?? '';
        $this->assertNotEmpty($outlookState);

        $this->get("/auth/oauth/outlook/callback?code=ms-code-456&state={$outlookState}")
            ->assertRedirect('/');
        $this->assertAuthenticatedAs($user);
    }
}

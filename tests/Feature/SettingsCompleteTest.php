<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Organization;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class SettingsCompleteTest extends TestCase
{
    use RefreshDatabase;

    private Organization $acme;

    private Organization $starter;

    private User $owner;

    private User $admin;

    private User $member;

    private User $viewer;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed();
        TenantContext::clear();

        $this->acme = Organization::where('slug', 'acme-corp')->firstOrFail();
        $this->starter = Organization::where('slug', 'starter-labs')->firstOrFail();
        $this->owner = User::where('email', 'alex@modrixcrm.io')->firstOrFail();
        $this->admin = User::where('email', 'maya@modrixcrm.io')->firstOrFail();
        $this->member = User::where('email', 'liam@modrixcrm.io')->firstOrFail();
        $this->viewer = User::where('email', 'noah@modrixcrm.io')->firstOrFail();
    }

    protected function tearDown(): void
    {
        TenantContext::clear();
        parent::tearDown();
    }

    public function test_settings_index_shares_org_settings_notification_prefs_and_usage(): void
    {
        $this->actingAs($this->admin)
            ->withSession(['current_org_id' => $this->acme->id])
            ->get('/settings')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Settings/Index')
                ->where('orgSettings.default_currency', 'USD')
                ->where('orgSettings.timezone', 'UTC')
                ->where('orgSettings.invoice_prefix', 'INV-')
                ->where('orgSettings.quote_prefix', 'Q-')
                ->where('orgSettings.invoice_payment_terms', 30)
                ->where('notificationPrefs.task_assigned', true)
                ->where('notificationPrefs.weekly_summary', false)
                ->has('usage.membersCount')
                ->has('usage.contactsCount')
                ->has('usage.dealsCount')
                ->has('usage.projectsCount')
                ->has('usage.ticketsCount')
                ->has('usage.automationsCount')
            );
    }

    public function test_member_and_viewer_can_update_their_own_profile(): void
    {
        $this->actingAs($this->member)
            ->withSession(['current_org_id' => $this->acme->id])
            ->from('/settings')
            ->patch('/settings/profile', [
                'name' => 'Liam Updated',
                'title' => 'Senior AE',
                'avatar_color' => '#10b981',
                'timezone' => 'America/New_York',
            ])
            ->assertRedirect('/settings')
            ->assertSessionHas('success', 'Profile updated.');

        $this->member->refresh();
        $this->assertSame('Liam Updated', $this->member->name);
        $this->assertSame('Senior AE', $this->member->title);
        $this->assertSame('#10B981', $this->member->avatar_color);
        $this->assertSame('America/New_York', $this->member->timezone);

        $this->assertDatabaseHas('audit_logs', [
            'org_id' => $this->acme->id,
            'actor_id' => $this->member->id,
            'action' => 'user.profile_updated',
            'resource_type' => 'user',
            'resource_id' => $this->member->id,
        ]);

        $this->actingAs($this->viewer)
            ->withSession(['current_org_id' => $this->acme->id])
            ->from('/settings')
            ->patch('/settings/profile', [
                'name' => 'Noah Viewer',
                'title' => 'Observer',
                'avatar_color' => '#0EA5E9',
                'timezone' => 'Europe/London',
            ])
            ->assertRedirect('/settings');

        $this->viewer->refresh();
        $this->assertSame('Noah Viewer', $this->viewer->name);
        $this->assertSame('Europe/London', $this->viewer->timezone);
    }

    public function test_user_can_update_password_and_wrong_current_password_is_rejected(): void
    {
        $oldHash = $this->viewer->password;

        $this->actingAs($this->viewer)
            ->withSession(['current_org_id' => $this->acme->id])
            ->from('/settings')
            ->patch('/settings/password', [
                'current_password' => 'wrong-password',
                'password' => 'new-secret-123',
                'password_confirmation' => 'new-secret-123',
            ])
            ->assertRedirect('/settings')
            ->assertSessionHasErrors(['current_password']);

        $this->viewer->refresh();
        $this->assertSame($oldHash, $this->viewer->password);

        $this->actingAs($this->member)
            ->withSession(['current_org_id' => $this->acme->id])
            ->from('/settings')
            ->patch('/settings/password', [
                'current_password' => 'password',
                'password' => 'NewPassw0rd!',
                'password_confirmation' => 'NewPassw0rd!',
            ])
            ->assertRedirect('/settings')
            ->assertSessionHas('success', 'Password updated.');

        $this->member->refresh();
        $this->assertTrue(Hash::check('NewPassw0rd!', $this->member->password));
        $this->assertDatabaseHas('audit_logs', [
            'org_id' => $this->acme->id,
            'actor_id' => $this->member->id,
            'action' => 'user.password_updated',
            'resource_type' => 'user',
            'resource_id' => $this->member->id,
        ]);
    }

    public function test_any_org_user_can_update_notification_preferences(): void
    {
        $this->actingAs($this->viewer)
            ->withSession(['current_org_id' => $this->acme->id])
            ->from('/settings')
            ->patch('/settings/notifications', [
                'task_assigned' => false,
                'task_mentioned' => true,
                'deal_won' => false,
                'ticket_assigned' => true,
                'event_reminder' => false,
                'weekly_summary' => true,
            ])
            ->assertRedirect('/settings')
            ->assertSessionHas('success', 'Notification preferences updated.');

        $this->viewer->refresh();
        $resolved = $this->viewer->resolvedNotificationPrefs();
        $this->assertFalse($resolved['task_assigned']);
        $this->assertTrue($resolved['task_mentioned']);
        $this->assertFalse($resolved['deal_won']);
        $this->assertTrue($resolved['ticket_assigned']);
        $this->assertFalse($resolved['event_reminder']);
        $this->assertTrue($resolved['weekly_summary']);
    }

    public function test_admin_can_update_workspace_preferences_and_member_viewer_get_403(): void
    {
        $payload = [
            'default_currency' => 'eur',
            'timezone' => 'Europe/Berlin',
            'date_format' => 'Y-m-d',
            'fiscal_year_start' => 4,
            'default_tax_rate' => 19,
            'quote_prefix' => 'QUO-',
            'invoice_prefix' => 'RE-',
            'invoice_payment_terms' => 45,
            'company_address' => 'Friedrichstrasse 100, Berlin',
            'billing_email' => 'finance@acme.io',
            'ai_auto_score_deals' => false,
            'ai_weekly_digest' => true,
        ];

        $this->actingAs($this->member)
            ->withSession(['current_org_id' => $this->acme->id])
            ->patch('/settings/preferences', $payload)
            ->assertForbidden();

        $this->actingAs($this->viewer)
            ->withSession(['current_org_id' => $this->acme->id])
            ->patch('/settings/preferences', $payload)
            ->assertForbidden();

        $this->actingAs($this->admin)
            ->withSession(['current_org_id' => $this->acme->id])
            ->from('/settings')
            ->patch('/settings/preferences', $payload)
            ->assertRedirect('/settings')
            ->assertSessionHas('success', 'Workspace preferences updated.');

        $this->acme->refresh();
        $resolved = $this->acme->resolvedSettings();
        $this->assertSame('EUR', $resolved['default_currency']);
        $this->assertSame('Europe/Berlin', $resolved['timezone']);
        $this->assertSame('Y-m-d', $resolved['date_format']);
        $this->assertSame(4, $resolved['fiscal_year_start']);
        $this->assertSame(19.0, $resolved['default_tax_rate']);
        $this->assertSame('QUO-', $resolved['quote_prefix']);
        $this->assertSame('RE-', $resolved['invoice_prefix']);
        $this->assertSame(45, $resolved['invoice_payment_terms']);
        $this->assertSame('Friedrichstrasse 100, Berlin', $resolved['company_address']);
        $this->assertSame('finance@acme.io', $resolved['billing_email']);
        $this->assertFalse($resolved['ai_auto_score_deals']);
        $this->assertTrue($resolved['ai_weekly_digest']);

        $this->assertDatabaseHas('audit_logs', [
            'org_id' => $this->acme->id,
            'actor_id' => $this->admin->id,
            'action' => 'organization.preferences_updated',
            'resource_type' => 'organization',
            'resource_id' => $this->acme->id,
        ]);

        // Reflected on Inertia shared props
        $this->actingAs($this->viewer)
            ->withSession(['current_org_id' => $this->acme->id])
            ->get('/')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('orgSettings.default_currency', 'EUR')
                ->where('orgSettings.invoice_prefix', 'RE-')
                ->where('orgSettings.ai_auto_score_deals', false)
            );
    }

    public function test_admin_can_export_audit_csv_scoped_to_org_and_member_viewer_get_403(): void
    {
        AuditLog::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'actor_id' => $this->admin->id,
            'action' => 'acme.only_event',
            'resource_type' => 'organization',
            'resource_id' => $this->acme->id,
        ]);

        AuditLog::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'actor_id' => $this->owner->id,
            'action' => 'starter.secret_event',
            'resource_type' => 'organization',
            'resource_id' => $this->starter->id,
        ]);

        $this->actingAs($this->member)
            ->withSession(['current_org_id' => $this->acme->id])
            ->get('/settings/audit/export.csv')
            ->assertForbidden();

        $this->actingAs($this->viewer)
            ->withSession(['current_org_id' => $this->acme->id])
            ->get('/settings/audit/export.csv')
            ->assertForbidden();

        $response = $this->actingAs($this->admin)
            ->withSession(['current_org_id' => $this->acme->id])
            ->get('/settings/audit/export.csv');

        $response->assertOk();
        $this->assertStringContainsString('text/csv', (string) $response->headers->get('content-type'));

        $csv = $response->streamedContent();
        $this->assertStringContainsString('acme.only_event', $csv);
        $this->assertStringNotContainsString('starter.secret_event', $csv);
    }

    public function test_owner_organization_deletion_protection_and_success(): void
    {
        // Non-owners receive 403
        $this->actingAs($this->admin)
            ->withSession(['current_org_id' => $this->acme->id])
            ->delete('/settings/organization', ['confirm_name' => $this->acme->name])
            ->assertForbidden();

        $this->actingAs($this->member)
            ->withSession(['current_org_id' => $this->acme->id])
            ->delete('/settings/organization', ['confirm_name' => $this->acme->name])
            ->assertForbidden();

        // Single-org owner cannot delete their only organization (422 on JSON)
        $soloOwner = User::factory()->create();
        $soloOrg = Organization::create([
            'name' => 'Solo Workspace',
            'slug' => 'solo-workspace',
            'plan' => 'free',
            'seats_limit' => 5,
            'ai_credits_used' => 0,
            'ai_credits_limit' => 500,
        ]);
        $soloOrg->users()->attach($soloOwner->id, ['role' => 'owner']);

        $this->actingAs($soloOwner)
            ->withSession(['current_org_id' => $soloOrg->id])
            ->deleteJson('/settings/organization', ['confirm_name' => 'Solo Workspace'])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['confirm_name']);

        $this->assertDatabaseHas('organizations', ['id' => $soloOrg->id]);

        // Mismatched confirm_name is rejected
        $this->actingAs($this->owner)
            ->withSession(['current_org_id' => $this->acme->id])
            ->deleteJson('/settings/organization', ['confirm_name' => 'Wrong Name'])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['confirm_name']);

        $this->assertDatabaseHas('organizations', ['id' => $this->acme->id]);

        // Multi-org owner can delete org when confirm_name matches
        $acmeId = $this->acme->id;
        $acmeName = $this->acme->name;

        $this->actingAs($this->owner)
            ->withSession(['current_org_id' => $acmeId])
            ->delete('/settings/organization', ['confirm_name' => $acmeName])
            ->assertRedirect('/')
            ->assertSessionMissing('current_org_id');

        $this->assertDatabaseMissing('organizations', ['id' => $acmeId]);
        $this->assertDatabaseHas('organizations', ['id' => $this->starter->id]);

        // Subsequent dashboard visit falls back cleanly to remaining org
        $this->actingAs($this->owner)
            ->get('/')
            ->assertOk()
            ->assertSessionHas('current_org_id', $this->starter->id);
    }

    public function test_user_can_upload_replace_and_remove_profile_photo(): void
    {
        Storage::fake('public');

        $firstImage = UploadedFile::fake()->image('avatar1.png', 200, 200);

        $this->actingAs($this->member)
            ->withSession(['current_org_id' => $this->acme->id])
            ->from('/settings')
            ->post('/settings/profile/avatar', [
                'avatar' => $firstImage,
            ])
            ->assertRedirect('/settings')
            ->assertSessionHas('success', 'Profile photo updated.');

        $this->member->refresh();
        $this->assertNotNull($this->member->avatar_path);
        $this->assertStringStartsWith('avatars/user-'.$this->member->id.'-', $this->member->avatar_path);
        $this->assertSame('/storage/'.$this->member->avatar_path, $this->member->avatar_url);
        Storage::disk('public')->assertExists($this->member->avatar_path);

        $this->assertDatabaseHas('audit_logs', [
            'org_id' => $this->acme->id,
            'actor_id' => $this->member->id,
            'action' => 'user.avatar_updated',
            'resource_type' => 'user',
            'resource_id' => $this->member->id,
        ]);

        // Shared auth.user.avatar_url is reflected in Inertia props
        $this->actingAs($this->member)
            ->withSession(['current_org_id' => $this->acme->id])
            ->get('/settings')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('auth.user.avatar_url', $this->member->avatar_url)
            );

        // Replacing removes previous file
        $firstPath = $this->member->avatar_path;
        $secondImage = UploadedFile::fake()->image('avatar2.jpg', 200, 200);

        $this->actingAs($this->member)
            ->withSession(['current_org_id' => $this->acme->id])
            ->from('/settings')
            ->post('/settings/profile/avatar', [
                'avatar' => $secondImage,
            ])
            ->assertRedirect('/settings')
            ->assertSessionHas('success', 'Profile photo updated.');

        $this->member->refresh();
        $this->assertNotSame($firstPath, $this->member->avatar_path);
        Storage::disk('public')->assertMissing($firstPath);
        Storage::disk('public')->assertExists($this->member->avatar_path);

        // Invalid non-image file is rejected
        $badFile = UploadedFile::fake()->create('script.txt', 10, 'text/plain');
        $this->actingAs($this->member)
            ->withSession(['current_org_id' => $this->acme->id])
            ->from('/settings')
            ->post('/settings/profile/avatar', [
                'avatar' => $badFile,
            ])
            ->assertRedirect('/settings')
            ->assertSessionHasErrors(['avatar']);

        // Removing deletes file and clears avatar_path / avatar_url
        $secondPath = $this->member->avatar_path;
        $this->actingAs($this->member)
            ->withSession(['current_org_id' => $this->acme->id])
            ->from('/settings')
            ->delete('/settings/profile/avatar')
            ->assertRedirect('/settings')
            ->assertSessionHas('success', 'Profile photo removed.');

        $this->member->refresh();
        $this->assertNull($this->member->avatar_path);
        $this->assertNull($this->member->avatar_url);
        Storage::disk('public')->assertMissing($secondPath);

        $this->assertDatabaseHas('audit_logs', [
            'org_id' => $this->acme->id,
            'actor_id' => $this->member->id,
            'action' => 'user.avatar_removed',
            'resource_type' => 'user',
            'resource_id' => $this->member->id,
        ]);
    }
}

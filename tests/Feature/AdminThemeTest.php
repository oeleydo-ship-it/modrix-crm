<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Organization;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class AdminThemeTest extends TestCase
{
    use RefreshDatabase;

    private Organization $acme;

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

    public function test_default_admin_theme_is_shared_via_inertia(): void
    {
        $this->actingAs($this->admin)
            ->withSession(['current_org_id' => $this->acme->id])
            ->get('/')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('adminTheme.preset', 'polaris-classic')
                ->where('adminTheme.mode', 'light')
                ->where('adminTheme.sidebarBg', '#1A1A1A')
                ->where('adminTheme.canvasBg', '#F1F1F1')
                ->where('adminTheme.cardBg', '#FFFFFF')
                ->where('adminTheme.primaryColor', '#303030')
                ->where('adminTheme.accentColor', '#008060')
                ->where('adminTheme.radius', '12')
                ->where('adminTheme.density', 'compact')
            );
    }

    public function test_admin_can_update_organization_theme_and_inertia_reflects_saved_values(): void
    {
        $payload = [
            'preset' => 'emerald-studio',
            'mode' => 'light',
            'sidebarBg' => '#11221d',
            'sidebarText' => '#e2f1ec',
            'canvasBg' => '#f2f5f3',
            'cardBg' => '#ffffff',
            'primaryColor' => '#006e52',
            'accentColor' => '#008060',
            'radius' => '10',
            'density' => 'comfortable',
        ];

        $this->actingAs($this->admin)
            ->withSession(['current_org_id' => $this->acme->id])
            ->from('/settings')
            ->patch('/settings/theme', $payload)
            ->assertRedirect('/settings')
            ->assertSessionHas('success', 'Workspace theme updated.');

        $this->acme->refresh();
        $this->assertSame('emerald-studio', $this->acme->theme['preset']);
        $this->assertSame('#11221D', $this->acme->theme['sidebarBg']);
        $this->assertSame('10', $this->acme->theme['radius']);
        $this->assertSame('comfortable', $this->acme->theme['density']);

        $this->assertDatabaseHas('audit_logs', [
            'org_id' => $this->acme->id,
            'actor_id' => $this->admin->id,
            'action' => 'organization.theme_updated',
            'resource_type' => 'organization',
            'resource_id' => $this->acme->id,
        ]);

        $this->actingAs($this->viewer)
            ->withSession(['current_org_id' => $this->acme->id])
            ->get('/')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('adminTheme.preset', 'emerald-studio')
                ->where('adminTheme.sidebarBg', '#11221D')
                ->where('adminTheme.primaryColor', '#006E52')
                ->where('adminTheme.radius', '10')
                ->where('adminTheme.density', 'comfortable')
            );
    }

    public function test_owner_can_update_theme_to_dark_mode(): void
    {
        $payload = [
            'preset' => 'midnight-obsidian',
            'mode' => 'dark',
            'sidebarBg' => '#111215',
            'sidebarText' => '#E5E7EB',
            'canvasBg' => '#0B0D11',
            'cardBg' => '#151820',
            'primaryColor' => '#6366F1',
            'accentColor' => '#10B981',
            'radius' => '14',
            'density' => 'compact',
        ];

        $this->actingAs($this->owner)
            ->withSession(['current_org_id' => $this->acme->id])
            ->patch('/settings/theme', $payload)
            ->assertRedirect();

        $this->acme->refresh();
        $this->assertSame('dark', $this->acme->resolvedTheme()['mode']);
        $this->assertSame('#0B0D11', $this->acme->resolvedTheme()['canvasBg']);
        $this->assertSame('14', $this->acme->resolvedTheme()['radius']);
    }

    public function test_member_and_viewer_receive_403_when_updating_theme(): void
    {
        $payload = Organization::defaultTheme();

        $this->actingAs($this->member)
            ->withSession(['current_org_id' => $this->acme->id])
            ->patch('/settings/theme', $payload)
            ->assertForbidden();

        $this->actingAs($this->viewer)
            ->withSession(['current_org_id' => $this->acme->id])
            ->patch('/settings/theme', $payload)
            ->assertForbidden();

        $this->assertSame(0, AuditLog::withoutGlobalScopes()->where('action', 'organization.theme_updated')->count());
    }

    public function test_invalid_hex_and_invalid_options_are_rejected(): void
    {
        $base = Organization::defaultTheme();

        $this->actingAs($this->admin)
            ->withSession(['current_org_id' => $this->acme->id])
            ->from('/settings')
            ->patch('/settings/theme', array_merge($base, [
                'sidebarBg' => 'not-a-hex',
                'primaryColor' => '#123',
                'mode' => 'sepia',
                'radius' => '99',
                'density' => 'ultra',
            ]))
            ->assertRedirect('/settings')
            ->assertSessionHasErrors([
                'sidebarBg',
                'primaryColor',
                'mode',
                'radius',
                'density',
            ]);

        $this->acme->refresh();
        $this->assertNull($this->acme->theme);
    }
}

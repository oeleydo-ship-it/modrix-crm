<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\EmailTemplate;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SuperAdminEnhancementsTest extends TestCase
{
    use RefreshDatabase;

    public function test_superadmin_dashboard_and_audit_page_load_with_enhanced_telemetry(): void
    {
        $admin = User::factory()->create([
            'is_superadmin' => true,
            'status' => 'active',
        ]);

        $org = Organization::create([
            'name' => 'Telemetry Org',
            'slug' => 'telemetry-org',
            'plan' => 'pro',
            'status' => 'active',
            'seats_limit' => 10,
            'ai_credits_used' => 25,
            'ai_credits_limit' => 1000,
        ]);

        AuditLog::create([
            'org_id' => $org->id,
            'actor_id' => $admin->id,
            'action' => 'deal.created',
            'resource_type' => 'deal',
            'resource_id' => 1,
            'metadata' => ['title' => 'Enterprise Deal'],
        ]);

        $this->actingAs($admin)
            ->get('/superadmin')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('SuperAdmin/Dashboard')
                ->has('kpis.estimated_mrr')
                ->has('growthSeries', 6)
                ->has('systemHealth.php_version')
                ->has('recentAuditLogs', 1)
            );

        $this->actingAs($admin)
            ->get('/superadmin/audit')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('SuperAdmin/AuditLogs')
                ->has('logs.data', 1)
                ->has('systemHealth.db_healthy')
            );
    }

    public function test_superadmin_can_bulk_manage_workspaces_and_seed_templates(): void
    {
        $admin = User::factory()->create(['is_superadmin' => true, 'status' => 'active']);
        $ws1 = Organization::create([
            'name' => 'Bulk One',
            'slug' => 'bulk-one',
            'plan' => 'free',
            'status' => 'active',
            'seats_limit' => 5,
            'ai_credits_used' => 120,
            'ai_credits_limit' => 500,
        ]);
        $ws2 = Organization::create([
            'name' => 'Bulk Two',
            'slug' => 'bulk-two',
            'plan' => 'pro',
            'status' => 'active',
            'seats_limit' => 15,
            'ai_credits_used' => 300,
            'ai_credits_limit' => 2000,
        ]);

        $this->actingAs($admin)
            ->post('/superadmin/workspaces/bulk-action', [
                'action' => 'suspend',
                'workspace_ids' => [$ws1->id, $ws2->id],
            ])
            ->assertRedirect();

        $this->assertSame('suspended', $ws1->fresh()->status);
        $this->assertSame('suspended', $ws2->fresh()->status);

        $this->actingAs($admin)
            ->post('/superadmin/workspaces/bulk-action', [
                'action' => 'reset_ai_credits',
                'workspace_ids' => [$ws1->id, $ws2->id],
            ])
            ->assertRedirect();

        $this->assertSame(0, $ws1->fresh()->ai_credits_used);
        $this->assertSame(0, $ws2->fresh()->ai_credits_used);

        $this->actingAs($admin)
            ->post("/superadmin/workspaces/{$ws1->id}/seed-templates")
            ->assertRedirect();

        $this->assertSame(
            4,
            EmailTemplate::withoutGlobalScopes()->where('org_id', $ws1->id)->count()
        );
    }

    public function test_superadmin_can_impersonate_user_stop_impersonating_and_verify_email(): void
    {
        $admin = User::factory()->create(['is_superadmin' => true, 'status' => 'active']);
        $member = User::factory()->create([
            'is_superadmin' => false,
            'status' => 'active',
            'email_verified_at' => null,
        ]);

        $org = Organization::create([
            'name' => 'Member Org',
            'slug' => 'member-org',
            'plan' => 'free',
            'status' => 'active',
            'seats_limit' => 5,
            'ai_credits_used' => 0,
            'ai_credits_limit' => 500,
        ]);
        $org->users()->attach($member->id, ['role' => 'owner']);

        $this->actingAs($admin)
            ->post("/superadmin/users/{$member->id}/verify-email")
            ->assertRedirect();

        $this->assertNotNull($member->fresh()->email_verified_at);

        $this->actingAs($admin)
            ->post("/superadmin/users/{$member->id}/impersonate")
            ->assertRedirect('/');

        $this->assertAuthenticatedAs($member);
        $this->assertSame($admin->id, session('impersonating_from_id'));

        $this->post('/stop-impersonating')
            ->assertRedirect('/superadmin/users');

        $this->assertAuthenticatedAs($admin);
        $this->assertNull(session('impersonating_from_id'));
    }
}

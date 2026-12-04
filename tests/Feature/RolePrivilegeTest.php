<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Organization;
use App\Models\Role;
use App\Models\Ticket;
use App\Models\User;
use App\Support\PermissionCatalog;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class RolePrivilegeTest extends TestCase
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

    public function test_roles_index_renders_built_in_and_seeded_custom_roles_with_inertia_shared_permissions(): void
    {
        $acting = $this->actingAs($this->admin)->withSession(['current_org_id' => $this->acme->id]);

        $acting->get('/roles')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Roles/Index')
                ->has('roles', 7) // 4 built-in + 3 seeded custom roles
                ->has('permissionGroups', 5)
                ->has('baseRoleDefaults.owner')
                ->has('baseRoleDefaults.admin')
                ->has('baseRoleDefaults.member')
                ->has('baseRoleDefaults.viewer')
                ->has('members', 4)
                ->where('currentRole', 'admin')
                ->where('currentCustomRole', null)
                ->where('currentPermissions', PermissionCatalog::defaultsForBaseRole('admin'))
            );
    }

    public function test_admin_can_create_update_and_delete_custom_roles_with_audit_logs(): void
    {
        $acting = $this->actingAs($this->admin)->withSession(['current_org_id' => $this->acme->id]);

        // Create
        $acting->post('/roles', [
            'name' => 'Deal Desk Analyst',
            'description' => 'Handles quotes and contracts.',
            'base_role' => 'viewer',
            'permissions' => ['crm.view', 'deals.view', 'quotes.view', 'quotes.manage'],
            'color' => '#8b5cf6',
        ])->assertRedirect();

        $role = Role::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('slug', 'deal-desk-analyst')
            ->firstOrFail();

        $this->assertSame('Deal Desk Analyst', $role->name);
        $this->assertSame('viewer', $role->base_role);
        $this->assertSame('#8B5CF6', $role->color);
        $this->assertFalse($role->is_system);
        $this->assertSame(['crm.view', 'deals.view', 'quotes.view', 'quotes.manage'], $role->permissions);

        $this->assertTrue(
            AuditLog::withoutGlobalScopes()
                ->where('org_id', $this->acme->id)
                ->where('action', 'role.created')
                ->where('resource_type', 'role')
                ->where('resource_id', $role->id)
                ->exists()
        );

        // Update
        $acting->put("/roles/{$role->id}", [
            'name' => 'Deal Desk Lead',
            'description' => 'Updated description',
            'base_role' => 'member',
            'permissions' => ['crm.view', 'deals.view', 'quotes.view', 'quotes.manage', 'contracts.manage'],
            'color' => '#0ea5e9',
        ])->assertRedirect();

        $role->refresh();
        $this->assertSame('Deal Desk Lead', $role->name);
        $this->assertSame('member', $role->base_role);
        $this->assertContains('contracts.manage', $role->permissions);

        // Assign to viewer, then delete role -> nullOnDelete clears custom_role_id
        $acting->patch("/roles/members/{$this->viewer->id}", [
            'custom_role_id' => $role->id,
        ])->assertRedirect();

        $this->assertSame(
            $role->id,
            $this->acme->users()->where('users.id', $this->viewer->id)->firstOrFail()->pivot->custom_role_id
        );

        $acting->delete("/roles/{$role->id}")->assertRedirect();
        $this->assertDatabaseMissing('roles', ['id' => $role->id]);
        $this->assertNull(
            $this->acme->users()->where('users.id', $this->viewer->id)->firstOrFail()->pivot->custom_role_id
        );
    }

    public function test_system_roles_cannot_be_modified_or_deleted(): void
    {
        $systemRole = Role::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'name' => 'Protected System Role',
            'slug' => 'protected-system-role',
            'base_role' => 'member',
            'permissions' => ['crm.view'],
            'is_system' => true,
            'color' => '#6366f1',
        ]);

        $acting = $this->actingAs($this->owner)->withSession(['current_org_id' => $this->acme->id]);

        $acting->put("/roles/{$systemRole->id}", [
            'name' => 'Hacked',
            'base_role' => 'member',
            'permissions' => ['crm.view'],
        ])->assertForbidden();

        $acting->delete("/roles/{$systemRole->id}")->assertForbidden();
        $this->assertDatabaseHas('roles', ['id' => $systemRole->id]);
    }

    public function test_custom_role_grants_tickets_manage_to_viewer_while_blocking_deals_and_shares_inertia_props(): void
    {
        $supportRole = Role::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('slug', 'support-specialist')
            ->firstOrFail();

        // Admin assigns Support Specialist custom role to Noah (viewer base role)
        $this->actingAs($this->admin)
            ->withSession(['current_org_id' => $this->acme->id])
            ->patch("/roles/members/{$this->viewer->id}", [
                'custom_role_id' => $supportRole->id,
            ])
            ->assertRedirect();

        $viewerActing = $this->actingAs($this->viewer)->withSession(['current_org_id' => $this->acme->id]);

        // Viewer with Support Specialist role CAN create a ticket (tickets.manage)
        $viewerActing->post('/tickets', [
            'subject' => 'Custom Role Allowed Ticket',
            'description' => 'Created by viewer with Support Specialist custom role.',
            'priority' => 'high',
            'category' => 'support',
        ])->assertRedirect();

        $this->assertTrue(
            Ticket::withoutGlobalScopes()
                ->where('org_id', $this->acme->id)
                ->where('subject', 'Custom Role Allowed Ticket')
                ->exists()
        );

        // Same user is BLOCKED from creating a deal (no deals.manage)
        $viewerActing->post('/deals', [
            'title' => 'Blocked Deal From Support Specialist',
            'value' => 15000,
        ])->assertForbidden();

        // Inertia shared props reflect currentPermissions and currentCustomRole
        $viewerActing->get('/roles')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('currentRole', 'viewer')
                ->where('currentCustomRole.id', $supportRole->id)
                ->where('currentCustomRole.name', 'Support Specialist')
                ->where('currentCustomRole.slug', 'support-specialist')
                ->where('currentPermissions', $supportRole->permissions)
            );
    }

    public function test_per_member_deny_override_blocks_invoices_while_allow_override_grants_deals(): void
    {
        $adminActing = $this->actingAs($this->admin)->withSession(['current_org_id' => $this->acme->id]);

        // Deny invoices.manage for Liam (member)
        $adminActing->patch("/roles/members/{$this->member->id}", [
            'custom_role_id' => null,
            'custom_permissions' => [
                'allow' => [],
                'deny' => ['invoices.manage'],
            ],
        ])->assertRedirect();

        $memberActing = $this->actingAs($this->member)->withSession(['current_org_id' => $this->acme->id]);

        // POST /invoices is blocked (403)
        $memberActing->post('/invoices', [
            'line_items' => [
                ['description' => 'Consulting', 'quantity' => 1, 'unit_price' => 500],
            ],
        ])->assertForbidden();

        // POST /deals still succeeds for Liam
        $memberActing->post('/deals', [
            'title' => 'Allowed Deal Despite Invoice Deny',
            'value' => 25000,
        ])->assertRedirect();

        $this->assertDatabaseHas('deals', [
            'org_id' => $this->acme->id,
            'title' => 'Allowed Deal Despite Invoice Deny',
        ]);

        // Grant deals.manage via per-member allow override to Noah (viewer)
        $this->actingAs($this->admin)
            ->withSession(['current_org_id' => $this->acme->id])
            ->patch("/roles/members/{$this->viewer->id}", [
                'custom_role_id' => null,
                'custom_permissions' => [
                    'allow' => ['deals.manage'],
                    'deny' => [],
                ],
            ])->assertRedirect();

        $viewerActing = $this->actingAs($this->viewer)->withSession(['current_org_id' => $this->acme->id]);

        $viewerActing->post('/deals', [
            'title' => 'Viewer Allowed Deal Override',
            'value' => 9000,
        ])->assertRedirect();

        $viewerActing->post('/tickets', [
            'subject' => 'Still Blocked Ticket',
        ])->assertForbidden();
    }

    public function test_cross_org_role_isolation(): void
    {
        $starterRole = Role::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'name' => 'Starter Exclusive Role',
            'slug' => 'starter-exclusive',
            'base_role' => 'member',
            'permissions' => ['crm.view', 'crm.manage'],
            'is_system' => false,
            'color' => '#ef4444',
        ]);

        $acmeOwnerActing = $this->actingAs($this->owner)->withSession(['current_org_id' => $this->acme->id]);

        // Cannot view Starter Labs role in Acme /roles
        $acmeOwnerActing->get('/roles')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('roles', function ($roles): bool {
                    foreach ($roles as $r) {
                        if (($r['slug'] ?? null) === 'starter-exclusive') {
                            return false;
                        }
                    }

                    return true;
                })
            );

        // Cannot update or delete Starter Labs role from Acme context
        $acmeOwnerActing->put("/roles/{$starterRole->id}", [
            'name' => 'Cross Org Hijack',
            'base_role' => 'member',
            'permissions' => ['crm.view'],
        ])->assertNotFound();

        $acmeOwnerActing->delete("/roles/{$starterRole->id}")->assertNotFound();

        // Cannot assign Starter Labs role to an Acme Corp member
        $acmeOwnerActing->patch("/roles/members/{$this->member->id}", [
            'custom_role_id' => $starterRole->id,
        ])->assertSessionHasErrors('custom_role_id');

        $this->assertNull(
            $this->acme->users()->where('users.id', $this->member->id)->firstOrFail()->pivot->custom_role_id
        );
    }

    public function test_member_and_viewer_receive_403_on_role_mutations_and_owner_is_protected(): void
    {
        $salesRole = Role::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('slug', 'sales-representative')
            ->firstOrFail();

        foreach ([$this->member, $this->viewer] as $user) {
            $acting = $this->actingAs($user)->withSession(['current_org_id' => $this->acme->id]);

            $acting->post('/roles', [
                'name' => 'Unauthorized Role',
                'base_role' => 'member',
                'permissions' => ['crm.view'],
            ])->assertForbidden();

            $acting->put("/roles/{$salesRole->id}", [
                'name' => 'Unauthorized Edit',
                'base_role' => 'member',
                'permissions' => ['crm.view'],
            ])->assertForbidden();

            $acting->delete("/roles/{$salesRole->id}")->assertForbidden();

            $acting->patch("/roles/members/{$this->viewer->id}", [
                'custom_role_id' => $salesRole->id,
            ])->assertForbidden();
        }

        // Admin cannot promote someone to owner or modify owner's privileges
        $adminActing = $this->actingAs($this->admin)->withSession(['current_org_id' => $this->acme->id]);

        $adminActing->patch("/roles/members/{$this->member->id}", [
            'role' => 'owner',
        ])->assertForbidden();

        $adminActing->patch("/roles/members/{$this->owner->id}", [
            'custom_permissions' => ['allow' => [], 'deny' => ['deals.manage']],
        ])->assertForbidden();

        // Owner cannot demote the last owner
        $this->actingAs($this->owner)
            ->withSession(['current_org_id' => $this->acme->id])
            ->patch("/roles/members/{$this->owner->id}", [
                'role' => 'admin',
            ])
            ->assertRedirect()
            ->assertSessionHas('error');

        $this->assertSame(
            'owner',
            $this->acme->users()->where('users.id', $this->owner->id)->firstOrFail()->pivot->role
        );
    }
}

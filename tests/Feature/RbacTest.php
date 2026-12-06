<?php

namespace Tests\Feature;

use App\Models\AiInsight;
use App\Models\ApiKey;
use App\Models\Company;
use App\Models\Deal;
use App\Models\Organization;
use App\Models\Project;
use App\Models\Task;
use App\Models\User;
use App\Models\Webhook;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class RbacTest extends TestCase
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

    public function test_viewer_can_read_pages_but_gets_403_on_all_mutations(): void
    {
        $company = Company::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $deal = Deal::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $project = Project::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $task = Task::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $insight = AiInsight::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();

        $acting = $this->actingAs($this->viewer)->withSession(['current_org_id' => $this->acme->id]);

        // Read routes succeed
        $acting->get('/')->assertOk();
        $acting->get('/companies')->assertOk();
        $acting->get('/contacts')->assertOk();
        $acting->get('/deals')->assertOk();
        $acting->get('/projects')->assertOk();
        $acting->get('/tasks')->assertOk();
        $acting->get('/ai/insights')->assertOk();
        $acting->get('/settings')->assertOk();

        // CRM mutations return 403
        $acting->post('/companies', ['name' => 'Blocked Co'])->assertForbidden();
        $acting->put("/companies/{$company->id}", ['name' => 'Blocked'])->assertForbidden();
        $acting->delete("/companies/{$company->id}")->assertForbidden();
        $acting->post('/contacts', ['name' => 'Blocked Contact'])->assertForbidden();
        $acting->post('/deals', ['title' => 'Blocked Deal'])->assertForbidden();
        $acting->patch("/deals/{$deal->id}/stage", ['stage' => 'won'])->assertForbidden();
        $acting->post("/deals/{$deal->id}/convert-project", ['name' => 'Blocked'])->assertForbidden();
        $acting->post('/activities', ['type' => 'note', 'subject' => 'Blocked'])->assertForbidden();

        // Project & Task mutations return 403
        $acting->post('/projects', ['name' => 'Blocked Project'])->assertForbidden();
        $acting->post("/projects/{$project->id}/milestones", ['title' => 'Blocked Milestone'])->assertForbidden();
        $acting->post("/projects/{$project->id}/tasks", ['title' => 'Blocked Task'])->assertForbidden();
        $acting->patch("/tasks/{$task->id}/status", ['status' => 'done'])->assertForbidden();
        $acting->post("/tasks/{$task->id}/comments", ['body' => 'Blocked'])->assertForbidden();
        $acting->post("/projects/{$project->id}/time-entries", ['hours' => 1.5])->assertForbidden();

        // AI mutations return 403
        $acting->postJson('/ai/chat', ['message' => 'Hello'])->assertForbidden();
        $acting->postJson("/ai/deals/{$deal->id}/score")->assertForbidden();
        $acting->postJson("/ai/projects/{$project->id}/generate-tasks")->assertForbidden();
        $acting->postJson('/ai/insights/scan')->assertForbidden();
        $acting->patch("/ai/insights/{$insight->id}/dismiss")->assertForbidden();

        // Settings admin routes return 403
        $acting->patch('/settings/organization', ['name' => 'Blocked Org'])->assertForbidden();
        $acting->post('/settings/members', ['email' => 'new@modrixcrm.io', 'role' => 'viewer'])->assertForbidden();
        $acting->post('/settings/api-keys', ['name' => 'Blocked Key', 'scopes' => ['contacts:read']])->assertForbidden();
        $acting->post('/settings/webhooks', ['url' => 'https://example.com/hook', 'events' => ['deal.won']])->assertForbidden();
    }

    public function test_member_can_mutate_crm_projects_tasks_ai_but_gets_403_on_settings_admin_routes(): void
    {
        $project = Project::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $task = Task::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $apiKey = ApiKey::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $webhook = Webhook::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();

        $acting = $this->actingAs($this->member)->withSession(['current_org_id' => $this->acme->id]);

        // Allowed workspace mutations
        $acting->post('/companies', ['name' => 'Member Created Co'])->assertRedirect();
        $this->assertDatabaseHas('companies', ['org_id' => $this->acme->id, 'name' => 'Member Created Co']);

        $acting->post('/contacts', ['name' => 'Member Created Contact'])->assertRedirect();
        $this->assertDatabaseHas('contacts', ['org_id' => $this->acme->id, 'name' => 'Member Created Contact']);

        $acting->post('/deals', ['title' => 'Member Created Deal', 'value' => 12000])->assertRedirect();
        $this->assertDatabaseHas('deals', ['org_id' => $this->acme->id, 'title' => 'Member Created Deal']);

        $acting->post('/projects', ['name' => 'Member Created Project'])->assertRedirect();
        $this->assertDatabaseHas('projects', ['org_id' => $this->acme->id, 'name' => 'Member Created Project']);

        $acting->post("/projects/{$project->id}/tasks", ['title' => 'Member Created Task'])->assertRedirect();
        $this->assertDatabaseHas('tasks', ['project_id' => $project->id, 'title' => 'Member Created Task']);

        $acting->patch("/tasks/{$task->id}/status", ['status' => 'review'])->assertRedirect();
        $this->assertDatabaseHas('tasks', ['id' => $task->id, 'status' => 'review']);

        $acting->postJson('/ai/chat', ['message' => 'Summarize open pipeline'])->assertOk();

        // Blocked Settings admin routes
        $acting->patch('/settings/organization', ['name' => 'Denied'])->assertForbidden();
        $acting->post('/settings/members', ['email' => 'invite@example.com', 'role' => 'viewer'])->assertForbidden();
        $acting->patch("/settings/members/{$this->viewer->id}", ['role' => 'member'])->assertForbidden();
        $acting->delete("/settings/members/{$this->viewer->id}")->assertForbidden();
        $acting->post('/settings/api-keys', ['name' => 'Denied', 'scopes' => ['contacts:read']])->assertForbidden();
        $acting->delete("/settings/api-keys/{$apiKey->id}")->assertForbidden();
        $acting->post('/settings/webhooks', ['url' => 'https://example.com/hook', 'events' => ['deal.won']])->assertForbidden();
        $acting->patch("/settings/webhooks/{$webhook->id}", ['active' => false])->assertForbidden();
        $acting->delete("/settings/webhooks/{$webhook->id}")->assertForbidden();
        $acting->post("/settings/webhooks/{$webhook->id}/test")->assertForbidden();
    }

    public function test_admin_can_manage_team_keys_and_webhooks_but_cannot_change_plan_or_owner_roles(): void
    {
        $acting = $this->actingAs($this->admin)->withSession(['current_org_id' => $this->acme->id]);

        // Invite member (including omitting nullable name), update role, and remove member
        $acting->post('/settings/members', [
            'email' => 'teammate@modrixcrm.io',
            'role' => 'member',
        ])->assertRedirect();

        $teammate = User::where('email', 'teammate@modrixcrm.io')->firstOrFail();
        $this->assertSame('teammate', $teammate->name);
        $this->assertTrue($this->acme->users()->where('users.id', $teammate->id)->exists());

        $acting->patch("/settings/members/{$teammate->id}", ['role' => 'admin'])->assertRedirect();
        $this->assertSame(
            'admin',
            $this->acme->users()->where('users.id', $teammate->id)->firstOrFail()->pivot->role
        );

        $acting->delete("/settings/members/{$teammate->id}")->assertRedirect();
        $this->assertFalse($this->acme->users()->where('users.id', $teammate->id)->exists());

        // Admin cannot invite or promote to owner, nor modify/remove an existing owner
        $acting->post('/settings/members', [
            'name' => 'Illegal Owner',
            'email' => 'illegal-owner@modrixcrm.io',
            'role' => 'owner',
        ])->assertForbidden();
        $acting->patch("/settings/members/{$this->viewer->id}", ['role' => 'owner'])->assertForbidden();
        $acting->delete("/settings/members/{$this->owner->id}")->assertForbidden();

        // Manage API keys
        $acting->post('/settings/api-keys', [
            'name' => 'Admin CI Key',
            'scopes' => ['contacts:read', 'deals:read'],
        ])->assertRedirect()->assertSessionHas('newApiKey');

        $createdKey = ApiKey::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('name', 'Admin CI Key')
            ->firstOrFail();

        $acting->delete("/settings/api-keys/{$createdKey->id}")->assertRedirect();
        $this->assertDatabaseMissing('api_keys', ['id' => $createdKey->id]);

        // Manage webhooks
        $acting->post('/settings/webhooks', [
            'url' => 'https://hooks.example.com/crm',
            'events' => ['deal.won', 'task.completed'],
        ])->assertRedirect();

        $createdWebhook = Webhook::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('url', 'https://hooks.example.com/crm')
            ->firstOrFail();

        $acting->patch("/settings/webhooks/{$createdWebhook->id}", ['active' => false])->assertRedirect();
        $this->assertDatabaseHas('webhooks', ['id' => $createdWebhook->id, 'active' => false]);

        $acting->delete("/settings/webhooks/{$createdWebhook->id}")->assertRedirect();
        $this->assertDatabaseMissing('webhooks', ['id' => $createdWebhook->id]);

        // Admin can rename org when keeping the same plan, but gets 403 changing the subscription plan
        $acting->patch('/settings/organization', [
            'name' => 'Acme Corp Renamed',
            'plan' => 'pro',
        ])->assertRedirect();
        $this->assertDatabaseHas('organizations', ['id' => $this->acme->id, 'name' => 'Acme Corp Renamed']);

        $acting->patch('/settings/organization', [
            'name' => 'Acme Corp',
            'plan' => 'enterprise',
        ])->assertForbidden();
    }

    public function test_workspace_owner_cannot_change_their_own_plan(): void
    {
        $acting = $this->actingAs($this->owner)->withSession(['current_org_id' => $this->acme->id]);
        $before = $this->acme->plan;

        $acting->patch('/settings/organization', [
            'name' => 'Acme Corp',
            'plan' => $before === 'enterprise' ? 'pro' : 'enterprise',
        ])->assertForbidden();

        $this->assertSame($before, $this->acme->refresh()->plan);
    }

    public function test_super_admin_can_change_a_workspace_plan_and_update_limits(): void
    {
        $this->owner->forceFill(['is_superadmin' => true])->save();
        $acting = $this->actingAs($this->owner)->withSession(['current_org_id' => $this->acme->id]);

        $acting->patch('/settings/organization', [
            'name' => 'Acme Enterprise',
            'plan' => 'enterprise',
        ])->assertRedirect();

        $this->acme->refresh();
        $this->assertSame('Acme Enterprise', $this->acme->name);
        $this->assertSame('enterprise', $this->acme->plan);
        $this->assertSame(100, $this->acme->seats_limit);
        $this->assertSame(25000, $this->acme->ai_credits_limit);
    }
}

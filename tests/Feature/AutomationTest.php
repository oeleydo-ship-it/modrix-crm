<?php

namespace Tests\Feature;

use App\Models\Activity;
use App\Models\Automation;
use App\Models\Contact;
use App\Models\Deal;
use App\Models\Organization;
use App\Models\Project;
use App\Models\User;
use App\Services\AutomationEngine;
use App\Services\WebhookService;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class AutomationTest extends TestCase
{
    use RefreshDatabase;

    private Organization $acme;

    private Organization $starter;

    private User $alex;

    private User $maya;

    private User $liam;

    private User $noah;

    private User $starterUser;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed();
        TenantContext::clear();

        $this->acme = Organization::where('slug', 'acme-corp')->firstOrFail();
        $this->starter = Organization::where('slug', 'starter-labs')->firstOrFail();
        $this->alex = User::where('email', 'alex@modrixcrm.io')->firstOrFail();
        $this->maya = User::where('email', 'maya@modrixcrm.io')->firstOrFail();
        $this->liam = User::where('email', 'liam@modrixcrm.io')->firstOrFail();
        $this->noah = User::where('email', 'noah@modrixcrm.io')->firstOrFail();
        $this->starterUser = User::factory()->create(['email' => 'starter-auto@modrixcrm.io']);
        $this->starter->users()->attach($this->starterUser->id, ['role' => 'member']);
    }

    protected function tearDown(): void
    {
        TenantContext::clear();
        parent::tearDown();
    }

    public function test_automations_index_and_crud_lifecycle(): void
    {
        $acting = $this->actingAs($this->maya)->withSession(['current_org_id' => $this->acme->id]);

        $acting->get('/automations')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Automations/Index')
                ->has('automations')
                ->has('runs')
                ->has('projects')
                ->has('members')
                ->has('recipes', 6)
            );

        $project = Project::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();

        $acting->post('/automations', [
            'name' => 'VIP Deal Alert',
            'description' => 'Alert team on large deals',
            'trigger_event' => 'deal.won',
            'conditions' => ['min_value' => 15000],
            'actions' => [
                [
                    'type' => 'create_task',
                    'title' => 'Onboard {{title}}',
                    'project_id' => $project->id,
                    'priority' => 'high',
                    'due_days' => 1,
                ],
            ],
            'active' => true,
        ])->assertRedirect();

        $automation = Automation::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('name', 'VIP Deal Alert')
            ->firstOrFail();

        $this->assertTrue($automation->active);
        $this->assertEquals(15000, $automation->conditions['min_value']);

        $acting->put("/automations/{$automation->id}", [
            'name' => 'VIP Deal Alert Updated',
            'description' => 'Updated rule',
            'trigger_event' => 'deal.won',
            'conditions' => ['min_value' => 20000],
            'actions' => [
                [
                    'type' => 'send_notification',
                    'target' => 'admins',
                    'title' => 'Won {{title}}',
                ],
            ],
            'active' => true,
        ])->assertRedirect();

        $automation->refresh();
        $this->assertSame('VIP Deal Alert Updated', $automation->name);
        $this->assertEquals(20000, $automation->conditions['min_value']);

        $acting->patch("/automations/{$automation->id}/toggle")->assertRedirect();
        $this->assertFalse($automation->fresh()->active);

        $acting->delete("/automations/{$automation->id}")->assertRedirect();
        $this->assertNull(Automation::withoutGlobalScopes()->find($automation->id));
    }

    public function test_deal_won_triggers_automation_actions_via_webhook_service(): void
    {
        $project = Project::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();

        $automation = Automation::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'name' => 'Deal Won Kickoff',
            'trigger_event' => 'deal.won',
            'conditions' => ['min_value' => 10000],
            'actions' => [
                [
                    'type' => 'create_task',
                    'title' => 'Kickoff {{title}}',
                    'project_id' => $project->id,
                    'assignee_id' => $this->maya->id,
                    'priority' => 'high',
                ],
                [
                    'type' => 'send_notification',
                    'user_id' => $this->alex->id,
                    'title' => 'Deal Closed: {{title}}',
                    'body' => 'Value: ${{value}}',
                ],
                [
                    'type' => 'create_activity',
                    'activity_type' => 'note',
                    'subject' => 'Won {{title}}',
                    'body' => 'Automated handoff logged.',
                ],
            ],
            'active' => true,
        ]);

        $deal = Deal::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'owner_id' => $this->alex->id,
            'title' => 'Apollo Cloud Expansion',
            'value' => 45000,
            'stage' => 'negotiation',
            'probability' => 80,
        ]);

        $this->actingAs($this->maya)
            ->withSession(['current_org_id' => $this->acme->id])
            ->patch("/deals/{$deal->id}/stage", ['stage' => 'won', 'reason' => 'Moving stage in test', 'activity_type' => 'note', 'activity_subject' => 'Stage move note'])
            ->assertRedirect();

        $this->assertDatabaseHas('tasks', [
            'org_id' => $this->acme->id,
            'project_id' => $project->id,
            'assignee_id' => $this->maya->id,
            'title' => 'Kickoff Apollo Cloud Expansion',
        ]);

        $this->assertDatabaseHas('app_notifications', [
            'org_id' => $this->acme->id,
            'user_id' => $this->alex->id,
            'type' => 'automation.triggered',
            'title' => 'Deal Closed: Apollo Cloud Expansion',
        ]);

        $this->assertDatabaseHas('activities', [
            'org_id' => $this->acme->id,
            'deal_id' => $deal->id,
            'subject' => 'Won Apollo Cloud Expansion',
        ]);

        $automation->refresh();
        $this->assertSame(1, $automation->runs_count);
        $this->assertNotNull($automation->last_run_at);

        $this->assertDatabaseHas('automation_runs', [
            'org_id' => $this->acme->id,
            'automation_id' => $automation->id,
            'trigger_event' => 'deal.won',
            'entity_type' => 'deal',
            'entity_id' => $deal->id,
            'status' => 'success',
        ]);

        $this->assertDatabaseHas('audit_logs', [
            'org_id' => $this->acme->id,
            'action' => 'automation.executed',
            'resource_type' => 'automation',
            'resource_id' => $automation->id,
        ]);
    }

    public function test_contact_created_updates_lead_score_and_creates_activity(): void
    {
        $seededRule = Automation::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('name', 'New Contact → Lead Scoring & Discovery Task')
            ->firstOrFail();
        $seededRunsBefore = $seededRule->runs_count;

        $automation = Automation::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'name' => 'New Lead Scoring',
            'trigger_event' => 'contact.created',
            'conditions' => ['lead_status' => 'new'],
            'actions' => [
                [
                    'type' => 'update_lead_score',
                    'score_delta' => 25,
                    'lead_status' => 'qualified',
                ],
                [
                    'type' => 'create_activity',
                    'activity_type' => 'note',
                    'subject' => 'Auto-qualified {{name}}',
                ],
            ],
            'active' => true,
        ]);

        $this->actingAs($this->liam)
            ->withSession(['current_org_id' => $this->acme->id])
            ->post('/contacts', [
                'name' => 'Nadia Sterling',
                'email' => 'nadia@sterling.io',
                'lead_score' => 50,
                'lead_status' => 'new',
            ])->assertRedirect();

        $contact = Contact::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('email', 'nadia@sterling.io')
            ->firstOrFail();

        // Both the seeded rule (+15) and New Lead Scoring (+25) match lead_status=new
        $this->assertSame(90, $contact->lead_score);
        $this->assertSame('qualified', $contact->lead_status);

        $this->assertDatabaseHas('activities', [
            'org_id' => $this->acme->id,
            'contact_id' => $contact->id,
            'subject' => 'Auto-qualified Nadia Sterling',
        ]);

        $this->assertSame($seededRunsBefore + 1, $seededRule->fresh()->runs_count);
        $this->assertSame(1, $automation->fresh()->runs_count);
    }

    public function test_condition_filtering_skips_non_matching_events(): void
    {
        $seededStageRule = Automation::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('name', 'Negotiation Stage → Executive Review Alert')
            ->firstOrFail();
        $seededStageRunsBefore = $seededStageRule->runs_count;

        $automation = Automation::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'name' => 'High Value Stage Filter',
            'trigger_event' => 'deal.stage_changed',
            'conditions' => [
                'min_value' => 50000,
                'stage' => 'negotiation',
            ],
            'actions' => [
                [
                    'type' => 'send_notification',
                    'user_id' => $this->alex->id,
                    'title' => 'Should Not Fire',
                ],
            ],
            'active' => true,
        ]);

        $smallDeal = Deal::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'owner_id' => $this->alex->id,
            'title' => 'Small Deal',
            'value' => 5000,
            'stage' => 'proposal',
            'probability' => 50,
        ]);

        TenantContext::set($this->acme, 'admin');

        $executed = app(AutomationEngine::class)->evaluate('deal.stage_changed', [
            'deal' => $smallDeal->toArray(),
            'previous_stage' => 'qualified',
            'stage' => 'negotiation',
        ]);

        // Seeded negotiation rule matches stage=negotiation (no min_value), while High Value Stage Filter is skipped
        $this->assertSame(1, $executed);
        $this->assertSame($seededStageRunsBefore + 1, $seededStageRule->fresh()->runs_count);
        $this->assertSame(0, $automation->fresh()->runs_count);

        $this->assertDatabaseHas('automation_runs', [
            'automation_id' => $automation->id,
            'status' => 'skipped',
        ]);

        $this->assertDatabaseMissing('app_notifications', [
            'org_id' => $this->acme->id,
            'title' => 'Should Not Fire',
        ]);

        // Also verify priority condition filtering
        $urgentRule = Automation::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'name' => 'Urgent Ticket Rule',
            'trigger_event' => 'ticket.created',
            'conditions' => ['priority' => 'urgent'],
            'actions' => [
                [
                    'type' => 'send_notification',
                    'user_id' => $this->alex->id,
                    'title' => 'Urgent Ticket Alert',
                ],
            ],
            'active' => true,
        ]);

        $skippedCount = app(AutomationEngine::class)->evaluate('ticket.created', [
            'id' => 101,
            'title' => 'Minor UI Glitch',
            'priority' => 'low',
        ]);
        $this->assertSame(0, $skippedCount);

        $matchedCount = app(AutomationEngine::class)->evaluate('ticket.created', [
            'id' => 102,
            'title' => 'Production Outage',
            'priority' => 'urgent',
        ]);
        $this->assertSame(1, $matchedCount);
        $this->assertSame(1, $urgentRule->fresh()->runs_count);
    }

    public function test_recursion_guard_stops_evaluations_beyond_depth_two(): void
    {
        TenantContext::set($this->acme, 'admin');

        $automation = Automation::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'name' => 'Recursive Guard Rule',
            'trigger_event' => 'deal.created',
            'conditions' => null,
            'actions' => [
                [
                    'type' => 'create_activity',
                    'activity_type' => 'note',
                    'subject' => 'Depth check activity',
                ],
            ],
            'active' => true,
        ]);

        $engine = app(AutomationEngine::class);
        $depthsObserved = [];

        // Simulate nested evaluations via Activity::creating observer temporarily
        $listenerActive = true;
        Activity::creating(function () use ($engine, &$depthsObserved, &$listenerActive): void {
            if (! $listenerActive) {
                return;
            }
            $result = $engine->evaluate('deal.created', ['id' => 999, 'title' => 'Nested']);
            $depthsObserved[] = $result;
        });

        $topResult = $engine->evaluate('deal.created', ['id' => 1, 'title' => 'Root']);
        $listenerActive = false;

        // Depth 0 runs (topResult = 1) -> Depth 1 runs -> Depth 2 blocked (0 pushed first, then 1 pushed on unwind)
        $this->assertSame(1, $topResult);
        $this->assertSame([0, 1], $depthsObserved);
        $this->assertSame(2, $automation->fresh()->runs_count);
    }

    public function test_test_run_endpoint_executes_rule_and_records_run(): void
    {
        $automation = Automation::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'name' => 'Invoice Paid Follow-up',
            'trigger_event' => 'invoice.paid',
            'conditions' => ['min_value' => 500],
            'actions' => [
                [
                    'type' => 'send_notification',
                    'user_id' => $this->maya->id,
                    'title' => 'Invoice {{number}} settled',
                ],
            ],
            'active' => false, // Even paused rules can be test-run manually
        ]);

        $this->actingAs($this->maya)
            ->withSession(['current_org_id' => $this->acme->id])
            ->post("/automations/{$automation->id}/test")
            ->assertRedirect();

        $this->assertSame(1, $automation->fresh()->runs_count);
        $this->assertDatabaseHas('automation_runs', [
            'org_id' => $this->acme->id,
            'automation_id' => $automation->id,
            'status' => 'success',
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'org_id' => $this->acme->id,
            'action' => 'automation.test_run',
            'resource_id' => $automation->id,
        ]);
    }

    public function test_tenant_isolation_blocks_cross_org_access_and_execution(): void
    {
        $acmeRule = Automation::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'name' => 'Acme Secret Workflow',
            'trigger_event' => 'contact.created',
            'conditions' => null,
            'actions' => [
                [
                    'type' => 'create_activity',
                    'activity_type' => 'note',
                    'subject' => 'Acme only note',
                ],
            ],
            'active' => true,
        ]);

        $starterActing = $this->actingAs($this->starterUser)
            ->withSession(['current_org_id' => $this->starter->id]);

        $starterActing->get('/automations')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('automations', fn ($items) => ! collect($items)->pluck('id')->contains($acmeRule->id))
            );

        $starterActing->put("/automations/{$acmeRule->id}", [
            'name' => 'Hijacked',
            'trigger_event' => 'deal.won',
            'actions' => [['type' => 'create_activity', 'subject' => 'x']],
        ])->assertNotFound();

        $starterActing->patch("/automations/{$acmeRule->id}/toggle")->assertNotFound();
        $starterActing->delete("/automations/{$acmeRule->id}")->assertNotFound();
        $starterActing->post("/automations/{$acmeRule->id}/test")->assertNotFound();

        // Dispatching an event in Starter Labs must NOT execute Acme's automation
        TenantContext::set($this->starter, 'member');
        app(WebhookService::class)->dispatch('contact.created', [
            'id' => 555,
            'name' => 'Starter Lead',
        ]);

        $this->assertSame(0, $acmeRule->fresh()->runs_count);
    }

    public function test_viewer_can_read_automations_but_cannot_mutate(): void
    {
        $automation = Automation::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'name' => 'Viewer Read Check',
            'trigger_event' => 'deal.won',
            'actions' => [['type' => 'create_activity', 'subject' => 'Check']],
            'active' => true,
        ]);

        $viewer = $this->actingAs($this->noah)->withSession(['current_org_id' => $this->acme->id]);

        $viewer->get('/automations')->assertOk();

        $viewer->post('/automations', [
            'name' => 'Blocked',
            'trigger_event' => 'deal.won',
            'actions' => [['type' => 'create_activity', 'subject' => 'x']],
        ])->assertForbidden();

        $viewer->put("/automations/{$automation->id}", [
            'name' => 'Blocked Update',
            'trigger_event' => 'deal.won',
            'actions' => [['type' => 'create_activity', 'subject' => 'x']],
        ])->assertForbidden();

        $viewer->patch("/automations/{$automation->id}/toggle")->assertForbidden();
        $viewer->delete("/automations/{$automation->id}")->assertForbidden();
        $viewer->post("/automations/{$automation->id}/test")->assertForbidden();
    }

    public function test_cross_org_project_and_user_ids_in_actions_are_rejected(): void
    {
        $starterProject = Project::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'name' => 'Starter Only Project',
            'status' => 'active',
            'priority' => 'medium',
            'budget' => 1000,
        ]);

        $acmeActing = $this->actingAs($this->maya)->withSession(['current_org_id' => $this->acme->id]);

        $acmeActing->post('/automations', [
            'name' => 'Cross-Org Project Injection',
            'trigger_event' => 'deal.won',
            'actions' => [
                [
                    'type' => 'create_task',
                    'title' => 'Should fail',
                    'project_id' => $starterProject->id,
                ],
            ],
        ])->assertSessionHasErrors('actions.0.project_id');

        $acmeActing->post('/automations', [
            'name' => 'Cross-Org Assignee Injection',
            'trigger_event' => 'deal.won',
            'actions' => [
                [
                    'type' => 'create_task',
                    'title' => 'Should fail',
                    'assignee_id' => $this->starterUser->id,
                ],
            ],
        ])->assertSessionHasErrors('actions.0.assignee_id');

        $acmeActing->post('/automations', [
            'name' => 'Cross-Org User Notification Injection',
            'trigger_event' => 'deal.won',
            'actions' => [
                [
                    'type' => 'send_notification',
                    'title' => 'Should fail',
                    'user_id' => $this->starterUser->id,
                ],
            ],
        ])->assertSessionHasErrors('actions.0.user_id');
    }
}

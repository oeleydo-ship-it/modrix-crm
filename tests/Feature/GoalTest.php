<?php

namespace Tests\Feature;

use App\Models\Contact;
use App\Models\Deal;
use App\Models\Goal;
use App\Models\Invoice;
use App\Models\Organization;
use App\Models\Project;
use App\Models\Task;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class GoalTest extends TestCase
{
    use RefreshDatabase;

    private Organization $acme;

    private Organization $starter;

    private User $alex;

    private User $liam;

    private User $maya;

    private User $viewer;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed();
        TenantContext::clear();

        $this->acme = Organization::where('slug', 'acme-corp')->firstOrFail();
        $this->starter = Organization::where('slug', 'starter-labs')->firstOrFail();
        $this->alex = User::where('email', 'alex@modrixcrm.io')->firstOrFail();
        $this->liam = User::where('email', 'liam@modrixcrm.io')->firstOrFail();
        $this->maya = User::where('email', 'maya@modrixcrm.io')->firstOrFail();
        $this->viewer = User::where('email', 'noah@modrixcrm.io')->firstOrFail();
    }

    protected function tearDown(): void
    {
        TenantContext::clear();
        parent::tearDown();
    }

    public function test_goals_index_renders_with_kpis_and_scope_filters(): void
    {
        $baselineTotal = Goal::withoutGlobalScopes()->where('org_id', $this->acme->id)->count();
        $baselineActive = Goal::withoutGlobalScopes()->where('org_id', $this->acme->id)->where('status', 'active')->count();
        $baselineWorkspace = Goal::withoutGlobalScopes()->where('org_id', $this->acme->id)->whereNull('owner_id')->count();
        $baselineOwner = Goal::withoutGlobalScopes()->where('org_id', $this->acme->id)->whereNotNull('owner_id')->count();
        $baselineRevTarget = (float) Goal::withoutGlobalScopes()->where('org_id', $this->acme->id)->where('metric', 'revenue_won')->sum('target_value');

        Goal::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'owner_id' => null,
            'title' => 'Workspace Revenue Goal',
            'metric' => 'revenue_won',
            'target_value' => 300000,
            'period_start' => now()->subDays(30)->toDateString(),
            'period_end' => now()->addDays(30)->toDateString(),
            'status' => 'active',
        ]);

        Goal::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'owner_id' => $this->liam->id,
            'title' => 'Liam Deals Quota',
            'metric' => 'deals_won',
            'target_value' => 5,
            'period_start' => now()->subDays(30)->toDateString(),
            'period_end' => now()->addDays(30)->toDateString(),
            'status' => 'active',
        ]);

        $acting = $this->actingAs($this->alex)->withSession(['current_org_id' => $this->acme->id]);

        $acting->get('/goals')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Goals/Index')
                ->has('goals', $baselineTotal + 2)
                ->has('kpis', fn (Assert $kpis) => $kpis
                    ->where('activeGoals', $baselineActive + 2)
                    ->has('achievedGoals')
                    ->has('avgCompletion')
                    ->where('teamRevenueTarget', (int) ($baselineRevTarget + 300000))
                )
                ->has('members', 4)
                ->has('filters')
            );

        $acting->get('/goals?scope=workspace')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Goals/Index')
                ->has('goals', $baselineWorkspace + 1)
                ->where('goals', fn ($goals) => collect($goals)->pluck('title')->contains('Workspace Revenue Goal'))
            );

        $acting->get('/goals?scope=owner')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Goals/Index')
                ->has('goals', $baselineOwner + 1)
                ->where('goals', fn ($goals) => collect($goals)->pluck('title')->contains('Liam Deals Quota'))
            );
    }

    public function test_goal_crud_and_audit_logging(): void
    {
        $acting = $this->actingAs($this->liam)->withSession(['current_org_id' => $this->acme->id]);

        $acting->post('/goals', [
            'title' => 'Q1 Pipeline Won Target',
            'metric' => 'revenue_won',
            'owner_id' => $this->liam->id,
            'target_value' => 120000,
            'period_start' => now()->startOfMonth()->toDateString(),
            'period_end' => now()->endOfMonth()->toDateString(),
        ])->assertRedirect();

        $goal = Goal::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('title', 'Q1 Pipeline Won Target')
            ->firstOrFail();

        $this->assertSame($this->liam->id, $goal->owner_id);
        $this->assertSame('active', $goal->status);

        $this->assertDatabaseHas('audit_logs', [
            'org_id' => $this->acme->id,
            'action' => 'goal.created',
            'resource_type' => 'goal',
            'resource_id' => $goal->id,
        ]);

        $acting->put("/goals/{$goal->id}", [
            'title' => 'Q1 Pipeline Won Target (Revised)',
            'metric' => 'revenue_won',
            'owner_id' => null,
            'target_value' => 150000,
            'period_start' => now()->startOfMonth()->toDateString(),
            'period_end' => now()->endOfMonth()->toDateString(),
            'status' => 'completed',
        ])->assertRedirect();

        $goal->refresh();
        $this->assertSame('Q1 Pipeline Won Target (Revised)', $goal->title);
        $this->assertNull($goal->owner_id);
        $this->assertEquals(150000.0, (float) $goal->target_value);
        $this->assertSame('completed', $goal->status);

        $this->assertDatabaseHas('audit_logs', [
            'org_id' => $this->acme->id,
            'action' => 'goal.updated',
            'resource_type' => 'goal',
            'resource_id' => $goal->id,
        ]);

        $acting->delete("/goals/{$goal->id}")->assertRedirect();

        $this->assertDatabaseMissing('goals', ['id' => $goal->id]);
        $this->assertDatabaseHas('audit_logs', [
            'org_id' => $this->acme->id,
            'action' => 'goal.deleted',
            'resource_type' => 'goal',
            'resource_id' => $goal->id,
        ]);
    }

    public function test_live_progress_calculation_for_revenue_won_and_deals_won(): void
    {
        // Use Starter Labs for isolated deterministic counts
        $periodStart = now()->subDays(10)->toDateString();
        $periodEnd = now()->addDays(10)->toDateString();

        Deal::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'owner_id' => $this->alex->id,
            'title' => 'Starter Won 1',
            'value' => 40000,
            'stage' => 'won',
            'probability' => 100,
            'expected_close_date' => now()->toDateString(),
        ]);

        Deal::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'owner_id' => $this->alex->id,
            'title' => 'Starter Won 2',
            'value' => 60000,
            'stage' => 'won',
            'probability' => 100,
            'expected_close_date' => now()->subDays(2)->toDateString(),
        ]);

        // Outside period - should not be counted
        Deal::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'owner_id' => $this->alex->id,
            'title' => 'Starter Old Won',
            'value' => 99000,
            'stage' => 'won',
            'probability' => 100,
            'expected_close_date' => now()->subDays(45)->toDateString(),
        ]);

        // Open deal - should not be counted
        Deal::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'owner_id' => $this->alex->id,
            'title' => 'Starter Open Negotiation',
            'value' => 50000,
            'stage' => 'negotiation',
            'probability' => 80,
            'expected_close_date' => now()->toDateString(),
        ]);

        $revenueGoal = Goal::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'owner_id' => $this->alex->id,
            'title' => 'Starter Revenue Target',
            'metric' => 'revenue_won',
            'target_value' => 100000,
            'period_start' => $periodStart,
            'period_end' => $periodEnd,
            'status' => 'active',
        ]);

        $revProgress = $revenueGoal->computeProgress();
        $this->assertEquals(100000.0, $revProgress['current']);
        $this->assertEquals(100000.0, $revProgress['target']);
        $this->assertSame(100, $revProgress['percentage']);
        $this->assertSame('achieved', $revProgress['paceStatus']);

        $dealsGoal = Goal::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'owner_id' => null,
            'title' => 'Starter Won Deals Count',
            'metric' => 'deals_won',
            'target_value' => 4,
            'period_start' => $periodStart,
            'period_end' => $periodEnd,
            'status' => 'active',
        ]);

        $dealsProgress = $dealsGoal->computeProgress();
        $this->assertEquals(2.0, $dealsProgress['current']);
        $this->assertEquals(4.0, $dealsProgress['target']);
        $this->assertSame(50, $dealsProgress['percentage']);
    }

    public function test_live_progress_calculation_for_contacts_tasks_and_invoices_paid(): void
    {
        $periodStart = now()->subDays(10)->toDateString();
        $periodEnd = now()->addDays(10)->toDateString();

        Contact::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'owner_id' => $this->alex->id,
            'name' => 'Starter Contact 1',
            'lead_status' => 'qualified',
        ]);

        $project = Project::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'owner_id' => $this->alex->id,
            'name' => 'Starter Delivery',
            'status' => 'active',
            'priority' => 'medium',
        ]);

        Task::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'project_id' => $project->id,
            'assignee_id' => $this->alex->id,
            'title' => 'Done Task 1',
            'status' => 'done',
            'priority' => 'medium',
        ]);

        Task::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'project_id' => $project->id,
            'assignee_id' => $this->alex->id,
            'title' => 'Open Task 2',
            'status' => 'in_progress',
            'priority' => 'medium',
        ]);

        Invoice::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'project_id' => $project->id,
            'number' => 'INV-9001',
            'status' => 'paid',
            'issue_date' => now()->subDays(5)->toDateString(),
            'paid_at' => now()->subDays(1),
            'total' => 7500,
            'amount_paid' => 7500,
        ]);

        Invoice::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'project_id' => $project->id,
            'number' => 'INV-9002',
            'status' => 'sent',
            'issue_date' => now()->subDays(3)->toDateString(),
            'total' => 5000,
            'amount_paid' => 0,
        ]);

        $contactsGoal = Goal::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'owner_id' => $this->alex->id,
            'title' => 'Contacts Created',
            'metric' => 'contacts_created',
            'target_value' => 2,
            'period_start' => $periodStart,
            'period_end' => $periodEnd,
            'status' => 'active',
        ]);
        $this->assertGreaterThanOrEqual(1.0, $contactsGoal->computeProgress()['current']);

        $tasksGoal = Goal::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'owner_id' => $this->alex->id,
            'title' => 'Tasks Completed',
            'metric' => 'tasks_completed',
            'target_value' => 2,
            'period_start' => $periodStart,
            'period_end' => $periodEnd,
            'status' => 'active',
        ]);
        $taskProg = $tasksGoal->computeProgress();
        $this->assertEquals(1.0, $taskProg['current']);
        $this->assertSame(50, $taskProg['percentage']);

        $invoicesGoal = Goal::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'owner_id' => null,
            'title' => 'Invoices Collected',
            'metric' => 'invoices_paid',
            'target_value' => 15000,
            'period_start' => $periodStart,
            'period_end' => $periodEnd,
            'status' => 'active',
        ]);
        $invProg = $invoicesGoal->computeProgress();
        $this->assertEquals(7500.0, $invProg['current']);
        $this->assertSame(50, $invProg['percentage']);
    }

    public function test_cross_org_owner_id_is_rejected(): void
    {
        $outsider = User::create([
            'name' => 'Outside Rep',
            'email' => 'outsider@starterlabs.io',
            'password' => Hash::make('password'),
            'avatar_color' => '#6366f1',
            'email_verified_at' => now(),
        ]);
        $this->starter->users()->attach($outsider->id, ['role' => 'member']);

        $acting = $this->actingAs($this->alex)->withSession(['current_org_id' => $this->acme->id]);

        $acting->post('/goals', [
            'title' => 'Cross Org Attempt',
            'metric' => 'revenue_won',
            'owner_id' => $outsider->id,
            'target_value' => 50000,
            'period_start' => now()->startOfMonth()->toDateString(),
            'period_end' => now()->endOfMonth()->toDateString(),
        ])->assertSessionHasErrors('owner_id');

        $this->assertDatabaseMissing('goals', ['title' => 'Cross Org Attempt']);
    }

    public function test_ai_coach_consumes_credit_and_returns_422_when_quota_exhausted(): void
    {
        $goal = Goal::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'owner_id' => $this->liam->id,
            'title' => 'Liam Q4 Quota',
            'metric' => 'revenue_won',
            'target_value' => 200000,
            'period_start' => now()->subDays(15)->toDateString(),
            'period_end' => now()->addDays(15)->toDateString(),
            'status' => 'active',
        ]);

        $usedBefore = (int) $this->acme->ai_credits_used;

        $acting = $this->actingAs($this->alex)->withSession(['current_org_id' => $this->acme->id]);

        $response = $acting->postJson("/goals/{$goal->id}/ai-coach");
        $response->assertOk()
            ->assertJsonStructure([
                'advice',
                'aiQuota' => ['used', 'limit', 'remaining'],
                'progress' => ['current', 'target', 'percentage', 'paceStatus'],
            ]);

        $this->acme->refresh();
        $this->assertSame($usedBefore + 1, (int) $this->acme->ai_credits_used);

        // Exhaust credits and verify 422
        $this->acme->update(['ai_credits_used' => $this->acme->ai_credits_limit]);

        $acting->postJson("/goals/{$goal->id}/ai-coach")
            ->assertStatus(422)
            ->assertJsonStructure(['message']);
    }

    public function test_tenant_isolation_prevents_cross_org_goal_access(): void
    {
        $acmeGoal = Goal::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'owner_id' => null,
            'title' => 'Acme Secret Revenue Goal',
            'metric' => 'revenue_won',
            'target_value' => 500000,
            'period_start' => now()->startOfMonth()->toDateString(),
            'period_end' => now()->endOfMonth()->toDateString(),
            'status' => 'active',
        ]);

        $starterActing = $this->actingAs($this->alex)->withSession(['current_org_id' => $this->starter->id]);

        $starterActing->get('/goals')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Goals/Index')
                ->has('goals', 0)
            );

        $starterActing->put("/goals/{$acmeGoal->id}", [
            'title' => 'Hijacked',
            'metric' => 'revenue_won',
            'target_value' => 1,
            'period_start' => now()->startOfMonth()->toDateString(),
            'period_end' => now()->endOfMonth()->toDateString(),
        ])->assertNotFound();

        $starterActing->delete("/goals/{$acmeGoal->id}")->assertNotFound();
        $starterActing->postJson("/goals/{$acmeGoal->id}/ai-coach")->assertNotFound();
    }

    public function test_viewer_can_read_goals_but_gets_403_on_mutations_and_ai_coach(): void
    {
        $goal = Goal::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'owner_id' => null,
            'title' => 'Acme Team Goal',
            'metric' => 'deals_won',
            'target_value' => 10,
            'period_start' => now()->startOfMonth()->toDateString(),
            'period_end' => now()->endOfMonth()->toDateString(),
            'status' => 'active',
        ]);

        $viewerActing = $this->actingAs($this->viewer)->withSession(['current_org_id' => $this->acme->id]);

        $viewerActing->get('/goals')->assertOk();

        $viewerActing->post('/goals', [
            'title' => 'Viewer Goal',
            'metric' => 'deals_won',
            'target_value' => 5,
            'period_start' => now()->startOfMonth()->toDateString(),
            'period_end' => now()->endOfMonth()->toDateString(),
        ])->assertForbidden();

        $viewerActing->put("/goals/{$goal->id}", [
            'title' => 'Viewer Edit',
            'metric' => 'deals_won',
            'target_value' => 5,
            'period_start' => now()->startOfMonth()->toDateString(),
            'period_end' => now()->endOfMonth()->toDateString(),
        ])->assertForbidden();

        $viewerActing->delete("/goals/{$goal->id}")->assertForbidden();
        $viewerActing->postJson("/goals/{$goal->id}/ai-coach")->assertForbidden();
    }
}

<?php

namespace Tests\Feature;

use App\Models\AppNotification;
use App\Models\AuditLog;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Organization;
use App\Models\Project;
use App\Models\Task;
use App\Models\Ticket;
use App\Models\TicketReply;
use App\Models\User;
use App\Models\Webhook;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class TicketTest extends TestCase
{
    use RefreshDatabase;

    private Organization $acme;

    private Organization $starter;

    private User $alex;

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
        $this->maya = User::where('email', 'maya@modrixcrm.io')->firstOrFail();
        $this->viewer = User::where('email', 'noah@modrixcrm.io')->firstOrFail();
    }

    protected function tearDown(): void
    {
        TenantContext::clear();
        parent::tearDown();
    }

    public function test_per_org_tkt_numbering_and_ticket_lifecycle_with_webhook_and_notification(): void
    {
        Http::fake(['*' => Http::response(['ok' => true], 200)]);

        Webhook::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'url' => 'https://hooks.example.test/tickets',
            'events' => ['ticket.created'],
            'active' => true,
            'secret_prefix' => 'whsec_ticket_test',
        ]);

        $company = Company::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $contact = Contact::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $existingCount = Ticket::withoutGlobalScopes()->where('org_id', $this->acme->id)->count();

        $acting = $this->actingAs($this->alex)->withSession(['current_org_id' => $this->acme->id]);

        $acting->post('/tickets', [
            'company_id' => $company->id,
            'contact_id' => $contact->id,
            'assignee_id' => $this->maya->id,
            'subject' => 'Webhook retries failing with 502',
            'description' => 'Production endpoint intermittently returns 502.',
            'priority' => 'urgent',
            'category' => 'bug',
            'sla_due_at' => now()->addHours(2)->toDateTimeString(),
        ])->assertRedirect();

        $t1 = Ticket::withoutGlobalScopes()->where('org_id', $this->acme->id)->latest('id')->firstOrFail();
        $this->assertSame(sprintf('TKT-%04d', $existingCount + 1), $t1->number);
        $this->assertSame('open', $t1->status);
        $this->assertTrue($t1->isSlaAtRisk());

        Http::assertSent(function ($request) {
            return $request->url() === 'https://hooks.example.test/tickets'
                && ($request->header('X-Modrix-Event')[0] ?? '') === 'ticket.created';
        });

        $this->assertTrue(
            AppNotification::withoutGlobalScopes()
                ->where('org_id', $this->acme->id)
                ->where('user_id', $this->maya->id)
                ->where('type', 'ticket.assigned')
                ->exists()
        );

        $this->assertDatabaseHas('audit_logs', [
            'org_id' => $this->acme->id,
            'action' => 'ticket.created',
            'resource_type' => 'ticket',
            'resource_id' => $t1->id,
        ]);

        // Status transition to resolved without resolution is rejected
        $acting->patch("/tickets/{$t1->id}/status", [
            'status' => 'resolved',
        ])->assertSessionHasErrors('resolution');

        $t1->refresh();
        $this->assertSame('open', $t1->status);
        $this->assertNull($t1->resolved_at);

        // Status transition to resolved with resolution sets resolved_at, resolved_by & clears SLA risk
        $acting->patch("/tickets/{$t1->id}/status", [
            'status' => 'resolved',
            'resolution' => 'Increased upstream webhook gateway timeout and replayed failed queue.',
        ])->assertRedirect();

        $t1->refresh();
        $this->assertSame('resolved', $t1->status);
        $this->assertSame('Increased upstream webhook gateway timeout and replayed failed queue.', $t1->resolution);
        $this->assertSame($this->alex->id, $t1->resolved_by);
        $this->assertNotNull($t1->resolved_at);
        $this->assertFalse($t1->isSlaAtRisk());

        // Starter Labs gets its own TKT-0001 sequence
        $starterActing = $this->actingAs($this->alex)->withSession(['current_org_id' => $this->starter->id]);
        $starterActing->post('/tickets', [
            'subject' => 'Starter workspace onboarding question',
            'priority' => 'low',
            'category' => 'onboarding',
        ])->assertRedirect();

        $st1 = Ticket::withoutGlobalScopes()->where('org_id', $this->starter->id)->latest('id')->firstOrFail();
        $this->assertSame('TKT-0001', $st1->number);
    }

    public function test_replies_and_internal_notes(): void
    {
        $ticket = Ticket::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'assignee_id' => $this->maya->id,
            'subject' => 'Need SSO metadata export',
            'status' => 'open',
            'priority' => 'medium',
            'category' => 'support',
        ]);

        $acting = $this->actingAs($this->alex)->withSession(['current_org_id' => $this->acme->id]);

        $acting->post("/tickets/{$ticket->id}/replies", [
            'body' => 'Hi there, attaching your SAML metadata endpoint instructions.',
            'is_internal' => false,
        ])->assertRedirect();

        $acting->post("/tickets/{$ticket->id}/replies", [
            'body' => 'Internal: escalated cert check to infra team.',
            'is_internal' => true,
        ])->assertRedirect();

        $replies = TicketReply::withoutGlobalScopes()
            ->where('ticket_id', $ticket->id)
            ->orderBy('id')
            ->get();

        $this->assertCount(2, $replies);
        $this->assertFalse($replies[0]->is_internal);
        $this->assertSame($this->alex->id, $replies[0]->author_id);
        $this->assertTrue($replies[1]->is_internal);

        $acting->get("/tickets/{$ticket->id}")->assertOk();
    }

    public function test_convert_ticket_to_project_task(): void
    {
        $project = Project::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $ticket = Ticket::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'project_id' => $project->id,
            'assignee_id' => $this->maya->id,
            'subject' => 'Fix OAuth callback redirect URI',
            'description' => 'Callback URL strips query parameters on Safari.',
            'status' => 'in_progress',
            'priority' => 'high',
            'category' => 'bug',
        ]);

        $acting = $this->actingAs($this->alex)->withSession(['current_org_id' => $this->acme->id]);

        $acting->post("/tickets/{$ticket->id}/convert-task", [
            'title' => 'Patch Safari OAuth redirect query handling',
            'priority' => 'urgent',
        ])->assertRedirect();

        $task = Task::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('project_id', $project->id)
            ->where('title', 'Patch Safari OAuth redirect query handling')
            ->firstOrFail();

        $this->assertSame('urgent', $task->priority);
        $this->assertSame($this->maya->id, $task->assignee_id);
        $this->assertStringContainsString($ticket->number, (string) $task->description);

        $this->assertTrue(
            AuditLog::withoutGlobalScopes()
                ->where('org_id', $this->acme->id)
                ->where('action', 'ticket.converted_to_task')
                ->where('resource_id', $ticket->id)
                ->exists()
        );
    }

    public function test_ai_draft_reply_returns_draft_and_enforces_quota(): void
    {
        $contact = Contact::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $ticket = Ticket::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'contact_id' => $contact->id,
            'subject' => 'Billing export CSV encoding issue',
            'description' => 'UTF-8 characters appear garbled in Excel.',
            'status' => 'open',
            'priority' => 'medium',
            'category' => 'billing',
        ]);

        $beforeUsed = (int) $this->acme->fresh()->ai_credits_used;
        $acting = $this->actingAs($this->alex)->withSession(['current_org_id' => $this->acme->id]);

        $response = $acting->postJson("/tickets/{$ticket->id}/ai-draft");
        $response->assertOk()
            ->assertJsonStructure([
                'draft',
                'aiQuota' => ['used', 'limit', 'remaining'],
            ]);

        $this->assertNotEmpty($response->json('draft'));
        $this->assertSame($beforeUsed + 1, (int) $response->json('aiQuota.used'));

        // Exhaust AI quota -> 422
        $this->acme->update([
            'ai_credits_used' => $this->acme->ai_credits_limit,
        ]);

        $acting->postJson("/tickets/{$ticket->id}/ai-draft")
            ->assertStatus(422)
            ->assertJsonStructure(['message']);
    }

    public function test_cross_org_foreign_keys_are_rejected(): void
    {
        $acmeCompany = Company::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $acmeContact = Contact::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $acmeProject = Project::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();

        $starterActing = $this->actingAs($this->alex)->withSession(['current_org_id' => $this->starter->id]);

        $starterActing->post('/tickets', [
            'subject' => 'Cross-org company attempt',
            'company_id' => $acmeCompany->id,
        ])->assertSessionHasErrors('company_id');

        $starterActing->post('/tickets', [
            'subject' => 'Cross-org contact attempt',
            'contact_id' => $acmeContact->id,
        ])->assertSessionHasErrors('contact_id');

        $starterActing->post('/tickets', [
            'subject' => 'Cross-org project attempt',
            'project_id' => $acmeProject->id,
        ])->assertSessionHasErrors('project_id');

        $starterActing->post('/tickets', [
            'subject' => 'Cross-org assignee attempt',
            'assignee_id' => $this->maya->id,
        ])->assertSessionHasErrors('assignee_id');

        $starterTicket = Ticket::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'subject' => 'Valid Starter ticket',
        ]);

        $starterActing->post("/tickets/{$starterTicket->id}/convert-task", [
            'project_id' => $acmeProject->id,
        ])->assertSessionHasErrors('project_id');
    }

    public function test_tenant_isolation_blocks_cross_org_access(): void
    {
        $acmeTicket = Ticket::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'subject' => 'Confidential Acme Support Issue',
            'status' => 'open',
            'priority' => 'high',
            'category' => 'support',
        ]);

        $starterActing = $this->actingAs($this->alex)->withSession(['current_org_id' => $this->starter->id]);

        $starterActing->get("/tickets/{$acmeTicket->id}")->assertNotFound();
        $starterActing->put("/tickets/{$acmeTicket->id}", ['subject' => 'Tampered'])->assertNotFound();
        $starterActing->patch("/tickets/{$acmeTicket->id}/status", ['status' => 'closed'])->assertNotFound();
        $starterActing->delete("/tickets/{$acmeTicket->id}")->assertNotFound();
        $starterActing->post("/tickets/{$acmeTicket->id}/replies", ['body' => 'Cross-tenant reply'])->assertNotFound();
        $starterActing->post("/tickets/{$acmeTicket->id}/convert-task")->assertNotFound();
        $starterActing->postJson("/tickets/{$acmeTicket->id}/ai-draft")->assertNotFound();
    }

    public function test_viewer_can_read_tickets_but_gets_403_on_mutations(): void
    {
        $project = Project::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $ticket = Ticket::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'project_id' => $project->id,
            'subject' => 'Viewer read check ticket',
            'status' => 'open',
            'priority' => 'medium',
            'category' => 'support',
        ]);

        $viewerActing = $this->actingAs($this->viewer)->withSession(['current_org_id' => $this->acme->id]);

        $viewerActing->get('/tickets')->assertOk();
        $viewerActing->get("/tickets/{$ticket->id}")->assertOk();

        $viewerActing->post('/tickets', ['subject' => 'Blocked'])->assertForbidden();
        $viewerActing->put("/tickets/{$ticket->id}", ['subject' => 'Blocked'])->assertForbidden();
        $viewerActing->patch("/tickets/{$ticket->id}/status", ['status' => 'closed'])->assertForbidden();
        $viewerActing->delete("/tickets/{$ticket->id}")->assertForbidden();
        $viewerActing->post("/tickets/{$ticket->id}/replies", ['body' => 'Blocked'])->assertForbidden();
        $viewerActing->post("/tickets/{$ticket->id}/convert-task", ['project_id' => $project->id])->assertForbidden();
        $viewerActing->postJson("/tickets/{$ticket->id}/ai-draft")->assertForbidden();
    }

    public function test_resolving_via_ticket_update_requires_resolution_and_supports_public_reply(): void
    {
        $ticket = Ticket::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'assignee_id' => $this->maya->id,
            'subject' => 'API not responding',
            'status' => 'in_progress',
            'priority' => 'medium',
            'category' => 'support',
        ]);

        $acting = $this->actingAs($this->alex)->withSession(['current_org_id' => $this->acme->id]);

        // PUT update to resolved without resolution fails validation
        $acting->put("/tickets/{$ticket->id}", [
            'status' => 'resolved',
            'priority' => 'medium',
            'category' => 'support',
        ])->assertSessionHasErrors('resolution');

        $this->assertSame('in_progress', $ticket->fresh()->status);

        // PUT update with resolution and post_public_reply succeeds and records reply
        $acting->put("/tickets/{$ticket->id}", [
            'status' => 'resolved',
            'priority' => 'medium',
            'category' => 'support',
            'resolution' => 'Restored API route and redeployed service.',
            'post_public_reply' => true,
        ])->assertRedirect();

        $ticket->refresh();
        $this->assertSame('resolved', $ticket->status);
        $this->assertSame('Restored API route and redeployed service.', $ticket->resolution);
        $this->assertSame($this->alex->id, $ticket->resolved_by);
        $this->assertNotNull($ticket->resolved_at);

        $this->assertDatabaseHas('ticket_replies', [
            'ticket_id' => $ticket->id,
            'is_internal' => false,
            'body' => 'Resolution: Restored API route and redeployed service.',
        ]);
    }
}

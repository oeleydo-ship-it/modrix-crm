<?php

namespace Tests\Feature;

use App\Models\AppNotification;
use App\Models\AuditLog;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Contract;
use App\Models\ContractTemplate;
use App\Models\Deal;
use App\Models\Organization;
use App\Models\Playbook;
use App\Models\User;
use App\Models\Webhook;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class ContractsPlaybooksTest extends TestCase
{
    use RefreshDatabase;

    private Organization $acme;

    private Organization $starter;

    private User $alex;

    private User $liam;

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
        $this->viewer = User::where('email', 'noah@modrixcrm.io')->firstOrFail();
    }

    protected function tearDown(): void
    {
        TenantContext::clear();
        parent::tearDown();
    }

    public function test_contract_crud_per_org_numbering_and_audit(): void
    {
        $company = Company::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $contact = Contact::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $deal = Deal::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();

        $existingAcmeContracts = Contract::withoutGlobalScopes()->where('org_id', $this->acme->id)->count();
        $acting = $this->actingAs($this->liam)->withSession(['current_org_id' => $this->acme->id]);

        $acting->get('/contracts')->assertOk();

        $acting->post('/contracts', [
            'title' => 'Acme Master Agreement',
            'company_id' => $company->id,
            'contact_id' => $contact->id,
            'deal_id' => $deal->id,
            'owner_id' => $this->liam->id,
            'value' => 85000,
            'start_date' => '2026-03-01',
            'end_date' => '2027-03-01',
            'auto_renew' => true,
            'terms' => 'Standard MSA terms for Acme customer.',
        ])->assertRedirect();

        $c1 = Contract::withoutGlobalScopes()->where('org_id', $this->acme->id)->latest('id')->firstOrFail();
        $this->assertSame(sprintf('CTR-%04d', $existingAcmeContracts + 1), $c1->number);
        $this->assertSame('draft', $c1->status);
        $this->assertTrue($c1->auto_renew);

        // Second contract in Acme increments sequence
        $acting->post('/contracts', [
            'title' => 'Acme Follow-on SOW',
            'value' => 15000,
            'terms' => 'SOW deliverables.',
        ])->assertRedirect();

        $c2 = Contract::withoutGlobalScopes()->where('org_id', $this->acme->id)->latest('id')->firstOrFail();
        $this->assertSame(sprintf('CTR-%04d', $existingAcmeContracts + 2), $c2->number);

        // Starter Labs gets its own CTR-0001 sequence
        $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->starter->id])
            ->post('/contracts', [
                'title' => 'Starter Labs NDA',
                'value' => 5000,
                'terms' => 'Mutual NDA terms.',
            ])->assertRedirect();

        $sc1 = Contract::withoutGlobalScopes()->where('org_id', $this->starter->id)->latest('id')->firstOrFail();
        $this->assertSame('CTR-0001', $sc1->number);

        // Show & Update & Delete in Acme
        $acmeActing = $this->actingAs($this->liam)->withSession(['current_org_id' => $this->acme->id]);
        $acmeActing->get("/contracts/{$c1->id}")->assertOk();

        $acmeActing->put("/contracts/{$c1->id}", [
            'title' => 'Acme Master Agreement v2',
            'value' => 92000,
            'terms' => 'Updated MSA terms.',
        ])->assertRedirect();

        $this->assertSame('Acme Master Agreement v2', $c1->fresh()->title);
        $this->assertEquals(92000.00, (float) $c1->fresh()->value);

        $acmeActing->delete("/contracts/{$c2->id}")->assertRedirect('/contracts');
        $this->assertDatabaseMissing('contracts', ['id' => $c2->id]);

        $this->assertDatabaseHas('audit_logs', [
            'org_id' => $this->acme->id,
            'action' => 'contract.created',
            'resource_id' => $c1->id,
        ]);
    }

    public function test_send_and_public_esign_updates_contract_clears_tenant_context_and_dispatches_webhook(): void
    {
        Http::fake([
            '*' => Http::response(['ok' => true], 200),
        ]);

        Webhook::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'url' => 'https://hooks.example.test/contracts',
            'events' => ['contract.signed'],
            'active' => true,
            'secret_prefix' => 'whsec_test_contract',
        ]);

        $contract = Contract::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'owner_id' => $this->alex->id,
            'title' => 'Public Sign Deal Agreement',
            'value' => 45000,
            'terms' => 'Binding terms for electronic execution.',
        ]);

        $this->actingAs($this->liam)
            ->withSession(['current_org_id' => $this->acme->id])
            ->post("/contracts/{$contract->id}/send")
            ->assertRedirect();

        $contract->refresh();
        $this->assertSame('sent', $contract->status);
        $this->assertNotNull($contract->sent_at);
        $this->assertNotEmpty($contract->sign_token);

        // Log out before visiting public e-sign endpoints
        auth()->logout();
        TenantContext::clear();

        $this->get("/sign/{$contract->sign_token}")->assertOk();
        $this->assertNull(TenantContext::id(), 'TenantContext must be cleared after publicShow.');

        $this->post("/sign/{$contract->sign_token}", [
            'signed_by_name' => 'Sophia Laurent',
            'agreed' => '1',
        ])->assertRedirect();

        $this->assertNull(TenantContext::id(), 'TenantContext must be cleared after publicSign.');

        $contract->refresh();
        $this->assertSame('signed', $contract->status);
        $this->assertNotNull($contract->signed_at);
        $this->assertSame('Sophia Laurent', $contract->signed_by_name);
        $this->assertNotNull($contract->signed_ip);

        // Owner notification created
        $this->assertTrue(
            AppNotification::withoutGlobalScopes()
                ->where('org_id', $this->acme->id)
                ->where('user_id', $this->alex->id)
                ->where('type', 'contract_signed')
                ->exists()
        );

        // Audit recorded
        $this->assertTrue(
            AuditLog::withoutGlobalScopes()
                ->where('org_id', $this->acme->id)
                ->where('action', 'contract.signed')
                ->where('resource_id', $contract->id)
                ->exists()
        );

        // Webhook dispatched
        Http::assertSent(function ($request) {
            return $request->url() === 'https://hooks.example.test/contracts'
                && $request->hasHeader('X-Modrix-Event', 'contract.signed');
        });
    }

    public function test_contract_ai_draft_and_quota_exhaustion(): void
    {
        $contract = Contract::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'owner_id' => $this->alex->id,
            'title' => 'AI Drafted SaaS MSA',
            'value' => 60000,
            'terms' => 'Placeholder terms.',
        ]);

        $acting = $this->actingAs($this->liam)->withSession(['current_org_id' => $this->acme->id]);

        $res = $acting->postJson("/contracts/{$contract->id}/ai-draft", [
            'instructions' => 'Include SOC 2 and Net-45 terms.',
        ])->assertOk();

        $res->assertJsonStructure(['terms', 'aiQuota' => ['used', 'limit', 'remaining']]);
        $this->assertStringContainsString('SOC 2', $res->json('terms'));

        // AI Construct full contract from natural language prompt (with save_immediately)
        $constructRes = $acting->postJson('/contracts/ai-construct', [
            'prompt' => 'Draft a 6-month Statement of Work (SOW) for Vanguard Cloud Systems worth $85,000 with SOC 2 security and 3 delivery milestones.',
            'contract_type' => 'auto',
            'save_immediately' => true,
        ])->assertOk();

        $constructRes->assertJsonStructure([
            'title',
            'contract_type',
            'company_id',
            'value',
            'start_date',
            'end_date',
            'terms',
            'saved_contract_id',
            'redirect_url',
            'aiQuota',
        ]);
        $this->assertSame('sow', $constructRes->json('contract_type'));
        $this->assertEquals(85000, $constructRes->json('value'));
        $this->assertNotNull($constructRes->json('saved_contract_id'));

        // Exhaust AI credits -> 422
        $this->acme->update(['ai_credits_used' => $this->acme->ai_credits_limit]);

        $acting->postJson("/contracts/{$contract->id}/ai-draft", [])
            ->assertStatus(422);
    }

    public function test_playbook_crud_pin_view_and_ai_generate(): void
    {
        $acting = $this->actingAs($this->liam)->withSession(['current_org_id' => $this->acme->id]);

        $acting->get('/playbooks')->assertOk();

        $acting->post('/playbooks', [
            'title' => 'Executive QBR Playbook',
            'category' => 'onboarding',
            'summary' => 'Quarterly business review guide.',
            'content' => 'Prepare adoption metrics and expansion proposals.',
            'pinned' => false,
        ])->assertRedirect();

        $playbook = Playbook::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->latest('id')
            ->firstOrFail();

        $this->assertSame('executive-qbr-playbook', $playbook->slug);
        $this->assertFalse($playbook->pinned);

        // Pin toggle
        $acting->patch("/playbooks/{$playbook->id}/pin")->assertRedirect();
        $this->assertTrue($playbook->fresh()->pinned);

        // View counter
        $acting->postJson("/playbooks/{$playbook->id}/view")
            ->assertOk()
            ->assertJson(['id' => $playbook->id, 'views_count' => 1]);
        $this->assertSame(1, $playbook->fresh()->views_count);

        // Update
        $acting->put("/playbooks/{$playbook->id}", [
            'title' => 'Executive QBR Playbook Updated',
            'category' => 'sales',
            'content' => 'Updated QBR steps.',
        ])->assertRedirect();
        $this->assertSame('sales', $playbook->fresh()->category);

        // AI Generate
        $aiRes = $acting->postJson('/playbooks/ai-generate', [
            'topic' => 'Security Questionnaire Triage',
            'category' => 'engineering',
        ])->assertOk();

        $aiRes->assertJsonStructure(['title', 'category', 'summary', 'content', 'aiQuota']);
        $this->assertSame('engineering', $aiRes->json('category'));

        // Delete
        $acting->delete("/playbooks/{$playbook->id}")->assertRedirect();
        $this->assertDatabaseMissing('playbooks', ['id' => $playbook->id]);
    }

    public function test_cross_org_fk_rejection_tenant_isolation_and_viewer_rbac(): void
    {
        $starterCompany = Company::withoutGlobalScopes()->where('org_id', $this->starter->id)->firstOrFail();
        $starterContact = Contact::withoutGlobalScopes()->where('org_id', $this->starter->id)->firstOrFail();
        $starterDeal = Deal::withoutGlobalScopes()->where('org_id', $this->starter->id)->firstOrFail();

        $acmeActing = $this->actingAs($this->liam)->withSession(['current_org_id' => $this->acme->id]);

        // Cross-org FKs must fail validation
        $acmeActing->post('/contracts', [
            'title' => 'Cross Org Attempt',
            'company_id' => $starterCompany->id,
            'contact_id' => $starterContact->id,
            'deal_id' => $starterDeal->id,
            'value' => 1000,
            'terms' => 'Should fail.',
        ])->assertSessionHasErrors(['company_id', 'contact_id', 'deal_id']);

        // Starter Labs contract/playbook must not be accessible from Acme context
        $starterContract = Contract::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'title' => 'Starter Secret Contract',
            'value' => 9000,
            'terms' => 'Starter terms.',
        ]);
        $starterPlaybook = Playbook::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'title' => 'Starter Secret Playbook',
            'category' => 'general',
            'content' => 'Starter content.',
        ]);

        $acmeActing->get("/contracts/{$starterContract->id}")->assertNotFound();
        $acmeActing->put("/contracts/{$starterContract->id}", ['title' => 'Hack'])->assertNotFound();
        $acmeActing->delete("/contracts/{$starterContract->id}")->assertNotFound();
        $acmeActing->post("/contracts/{$starterContract->id}/send")->assertNotFound();

        $acmeActing->put("/playbooks/{$starterPlaybook->id}", ['title' => 'Hack'])->assertNotFound();
        $acmeActing->patch("/playbooks/{$starterPlaybook->id}/pin")->assertNotFound();
        $acmeActing->delete("/playbooks/{$starterPlaybook->id}")->assertNotFound();

        // Viewer can read & increment playbook view, but gets 403 on all mutations
        $acmeContract = Contract::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'title' => 'Acme Viewer Read Test',
            'value' => 12000,
            'terms' => 'Terms.',
        ]);
        $acmePlaybook = Playbook::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'title' => 'Acme Viewer Playbook',
            'category' => 'general',
            'content' => 'Content.',
        ]);

        $viewerActing = $this->actingAs($this->viewer)->withSession(['current_org_id' => $this->acme->id]);

        $viewerActing->get('/contracts')->assertOk();
        $viewerActing->get("/contracts/{$acmeContract->id}")->assertOk();
        $viewerActing->get('/playbooks')->assertOk();
        $viewerActing->postJson("/playbooks/{$acmePlaybook->id}/view")->assertOk();

        $viewerActing->post('/contracts', ['title' => 'X', 'value' => 10, 'terms' => 'T'])->assertForbidden();
        $viewerActing->put("/contracts/{$acmeContract->id}", ['title' => 'X'])->assertForbidden();
        $viewerActing->delete("/contracts/{$acmeContract->id}")->assertForbidden();
        $viewerActing->post("/contracts/{$acmeContract->id}/send")->assertForbidden();
        $viewerActing->postJson("/contracts/{$acmeContract->id}/ai-draft")->assertForbidden();

        $viewerActing->post('/playbooks', ['title' => 'X', 'category' => 'sales', 'content' => 'C'])->assertForbidden();
        $viewerActing->put("/playbooks/{$acmePlaybook->id}", ['title' => 'X'])->assertForbidden();
        $viewerActing->patch("/playbooks/{$acmePlaybook->id}/pin")->assertForbidden();
        $viewerActing->delete("/playbooks/{$acmePlaybook->id}")->assertForbidden();
        $viewerActing->postJson('/playbooks/ai-generate', ['topic' => 'X'])->assertForbidden();
    }

    public function test_contract_pdf_download_print_templates_duplicate_and_renew(): void
    {
        $company = Company::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $contact = Contact::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();

        $acting = $this->actingAs($this->liam)->withSession(['current_org_id' => $this->acme->id]);

        // Visiting /contracts provisions built-in templates for the organization
        $acting->get('/contracts')->assertOk();
        $templates = ContractTemplate::withoutGlobalScopes()->where('org_id', $this->acme->id)->get();
        $this->assertGreaterThanOrEqual(6, $templates->count());

        // Create a custom contract template
        $acting->post('/contract-templates', [
            'name' => 'Custom Enterprise Addendum',
            'category' => 'custom',
            'description' => 'Special enterprise security & SLA addendum.',
            'content' => '<h2>ENTERPRISE ADDENDUM</h2><p>Custom rich text terms for {{company_name}}.</p>',
        ])->assertRedirect();

        $customTpl = ContractTemplate::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('name', 'Custom Enterprise Addendum')
            ->firstOrFail();

        // Create a contract with rich HTML terms
        $acting->post('/contracts', [
            'title' => 'Rich Text PDF Verification Agreement',
            'company_id' => $company->id,
            'contact_id' => $contact->id,
            'value' => 120000,
            'start_date' => '2026-01-01',
            'end_date' => '2026-12-31',
            'auto_renew' => true,
            'terms' => '<h2>MASTER SERVICES AGREEMENT</h2><h3>1. Scope</h3><p>Rich text clauses and terms.</p><ul><li>Deliverable A</li><li>Deliverable B</li></ul>',
        ])->assertRedirect();

        $contract = Contract::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('title', 'Rich Text PDF Verification Agreement')
            ->firstOrFail();

        // Download PDF (authenticated)
        $pdfRes = $acting->get("/contracts/{$contract->id}/pdf")->assertOk();
        $this->assertSame('application/pdf', $pdfRes->headers->get('content-type'));
        $this->assertStringStartsWith('%PDF-1.4', $pdfRes->getContent());
        $this->assertStringContainsString($contract->number, $pdfRes->getContent());

        // Print view (authenticated)
        $acting->get("/contracts/{$contract->id}/print")->assertOk();

        // Send contract & test public PDF download
        $acting->post("/contracts/{$contract->id}/send")->assertRedirect();
        $contract->refresh();
        $this->assertNotEmpty($contract->sign_token);

        $publicPdfRes = $this->get("/sign/{$contract->sign_token}/pdf")->assertOk();
        $this->assertSame('application/pdf', $publicPdfRes->headers->get('content-type'));
        $this->assertStringStartsWith('%PDF-1.4', $publicPdfRes->getContent());

        // Duplicate contract
        $acting->post("/contracts/{$contract->id}/duplicate")->assertRedirect();
        $duplicated = Contract::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('title', 'Rich Text PDF Verification Agreement (Copy)')
            ->firstOrFail();
        $this->assertSame('draft', $duplicated->status);

        // Renew contract
        $acting->post("/contracts/{$contract->id}/renew")->assertRedirect();
        $renewed = Contract::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('title', 'Rich Text PDF Verification Agreement (Renewal 2027)')
            ->firstOrFail();
        $this->assertSame('2027-01-01', $renewed->start_date?->toDateString());
        $this->assertSame('2027-12-31', $renewed->end_date?->toDateString());

        // Delete custom template
        $acting->delete("/contract-templates/{$customTpl->id}")->assertRedirect();
        $this->assertDatabaseMissing('contract_templates', ['id' => $customTpl->id]);
    }
}

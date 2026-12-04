<?php

namespace Tests\Feature;

use App\Models\Activity;
use App\Models\ClientPortal;
use App\Models\Company;
use App\Models\CompanyVaultItem;
use App\Models\Contact;
use App\Models\Contract;
use App\Models\CreditNote;
use App\Models\Deal;
use App\Models\Expense;
use App\Models\FileAttachment;
use App\Models\Invoice;
use App\Models\Organization;
use App\Models\Payment;
use App\Models\Project;
use App\Models\Quote;
use App\Models\Subscription;
use App\Models\Task;
use App\Models\Ticket;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class CompanyHubTest extends TestCase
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

    public function test_company_show_returns_all_perfex_hub_props_and_accurate_statement_running_balance(): void
    {
        Storage::fake('local');

        $company = Company::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'name' => 'Hub Verification Corp',
            'domain' => 'hubverify.io',
            'industry' => 'Enterprise SaaS',
            'arr' => 120000,
        ]);

        $contact = Contact::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $company->id,
            'owner_id' => $this->liam->id,
            'name' => 'Taylor Brooks',
            'email' => 'taylor@hubverify.io',
        ]);

        $deal = Deal::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $company->id,
            'contact_id' => $contact->id,
            'owner_id' => $this->alex->id,
            'title' => 'Hub Enterprise Expansion',
            'value' => 45000,
            'stage' => 'won',
            'probability' => 100,
        ]);

        $project = Project::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $company->id,
            'deal_id' => $deal->id,
            'owner_id' => $this->alex->id,
            'name' => 'Hub Rollout Phase 1',
            'status' => 'active',
            'priority' => 'high',
            'budget' => 30000,
        ]);

        Task::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'project_id' => $project->id,
            'assignee_id' => $this->liam->id,
            'title' => 'Provision SSO Tenant',
            'status' => 'in_progress',
            'priority' => 'high',
        ]);

        $quote = Quote::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $company->id,
            'contact_id' => $contact->id,
            'deal_id' => $deal->id,
            'status' => 'accepted',
            'issue_date' => '2026-01-05',
            'currency' => 'USD',
        ]);
        $quote->syncLineItems([
            ['description' => 'Platform License', 'quantity' => 1, 'unit_price' => 1000, 'position' => 1],
        ]);

        $inv1 = Invoice::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $company->id,
            'contact_id' => $contact->id,
            'project_id' => $project->id,
            'status' => 'sent',
            'issue_date' => '2026-01-10',
            'due_date' => '2026-02-10',
            'currency' => 'USD',
        ]);
        $inv1->syncLineItems([
            ['description' => 'Initial Milestone', 'quantity' => 1, 'unit_price' => 1000, 'position' => 1],
        ]);

        Payment::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'invoice_id' => $inv1->id,
            'amount' => 400,
            'method' => 'bank_transfer',
            'paid_at' => '2026-01-15 10:00:00',
            'reference' => 'ACH-1001',
        ]);
        $inv1->recalculatePayments();

        $cn = CreditNote::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $company->id,
            'invoice_id' => $inv1->id,
            'status' => 'open',
            'issue_date' => '2026-01-20',
            'currency' => 'USD',
            'reference' => 'SLA-CREDIT',
        ]);
        $cn->syncLineItems([
            ['description' => 'SLA Credit', 'quantity' => 1, 'unit_price' => 150, 'position' => 1],
        ]);

        $inv2 = Invoice::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $company->id,
            'status' => 'sent',
            'issue_date' => '2026-01-25',
            'due_date' => '2026-02-25',
            'currency' => 'USD',
        ]);
        $inv2->syncLineItems([
            ['description' => 'Phase 2 Retainer', 'quantity' => 1, 'unit_price' => 500, 'position' => 1],
        ]);

        // Void invoice should not affect statement totals
        $voidInv = Invoice::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $company->id,
            'status' => 'void',
            'issue_date' => '2026-01-28',
            'currency' => 'USD',
        ]);
        $voidInv->syncLineItems([
            ['description' => 'Cancelled Charge', 'quantity' => 1, 'unit_price' => 999, 'position' => 1],
        ]);

        Subscription::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $company->id,
            'plan_name' => 'Enterprise Annual',
            'billing_cycle' => 'annual',
            'amount' => 12000,
            'seats' => 25,
            'status' => 'active',
            'started_at' => '2026-01-01',
            'current_period_end' => '2027-01-01',
        ]);

        Contract::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $company->id,
            'contact_id' => $contact->id,
            'owner_id' => $this->alex->id,
            'title' => 'Master Services Agreement',
            'status' => 'signed',
            'value' => 45000,
            'terms' => 'Standard MSA terms.',
        ]);

        Expense::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $company->id,
            'project_id' => $project->id,
            'submitted_by' => $this->liam->id,
            'title' => 'Cloud Infra Setup',
            'category' => 'software',
            'amount' => 275.50,
            'currency' => 'USD',
            'expense_date' => '2026-01-12',
            'billable' => true,
            'status' => 'approved',
        ]);

        Ticket::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $company->id,
            'contact_id' => $contact->id,
            'assignee_id' => $this->liam->id,
            'subject' => 'SSO Metadata Exchange',
            'status' => 'open',
            'priority' => 'high',
            'category' => 'onboarding',
        ]);

        FileAttachment::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'attachable_type' => 'company',
            'attachable_id' => $company->id,
            'uploaded_by' => $this->alex->id,
            'original_name' => 'welcome-packet.pdf',
            'stored_path' => "org_{$this->acme->id}/attachments/welcome-packet.pdf",
            'mime_type' => 'application/pdf',
            'size_bytes' => 1024,
            'visible_to_client' => true,
        ]);

        $vault = new CompanyVaultItem([
            'org_id' => $this->acme->id,
            'company_id' => $company->id,
            'created_by' => $this->alex->id,
            'title' => 'API Key',
            'username' => 'svc_hub',
        ]);
        $vault->setSecret('super-secret-value');
        $vault->save();

        Activity::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'actor_id' => $this->alex->id,
            'contact_id' => $contact->id,
            'type' => 'call',
            'subject' => 'Kickoff Call',
            'body' => 'Discussed rollout schedule.',
        ]);

        // Cross-org access is blocked (404)
        $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->starter->id])
            ->get("/companies/{$company->id}")
            ->assertNotFound();

        $response = $this->actingAs($this->liam)
            ->withSession(['current_org_id' => $this->acme->id])
            ->get("/companies/{$company->id}");

        $response->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('Companies/Show')
            ->where('company.id', $company->id)
            ->has('contacts', 1)
            ->has('deals', 1)
            ->has('quotes', 1)
            ->has('invoices', 3)
            ->has('creditNotes', 1)
            ->has('subscriptions', 1)
            ->has('contracts', 1)
            ->has('projects', 1)
            ->has('tasks', 1)
            ->has('expenses', 1)
            ->has('tickets', 1)
            ->has('files', 1)
            ->has('vaultItems', 1)
            ->has('activities', 1)
            ->has('members')
            ->where('statement.totalInvoiced', 1500)
            ->where('statement.totalPaid', 400)
            ->where('statement.totalCredited', 150)
            ->where('statement.balanceDue', 950)
            ->where('statement.activeMrr', 1000)
            ->has('statement.entries', 4)
            ->where('statement.entries.0.type', 'invoice')
            ->where('statement.entries.0.balance', 1000)
            ->where('statement.entries.1.type', 'payment')
            ->where('statement.entries.1.balance', 600)
            ->where('statement.entries.2.type', 'credit_note')
            ->where('statement.entries.2.balance', 450)
            ->where('statement.entries.3.type', 'invoice')
            ->where('statement.entries.3.balance', 950)
        );
    }

    public function test_inline_creations_from_company_context_and_project_files(): void
    {
        Storage::fake('local');

        $company = Company::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->firstOrFail();

        $acting = $this->actingAs($this->liam)->withSession(['current_org_id' => $this->acme->id]);

        // 1. Quote
        $acting->post('/quotes', [
            'company_id' => $company->id,
            'issue_date' => '2026-02-01',
            'currency' => 'USD',
            'line_items' => [
                ['description' => 'Hub Onboarding', 'quantity' => 1, 'unit_price' => 2500, 'position' => 1],
            ],
        ])->assertRedirect();

        $this->assertDatabaseHas('quotes', [
            'org_id' => $this->acme->id,
            'company_id' => $company->id,
            'total' => 2500,
        ]);

        // 2. Invoice
        $acting->post('/invoices', [
            'company_id' => $company->id,
            'issue_date' => '2026-02-02',
            'due_date' => '2026-03-04',
            'currency' => 'USD',
            'line_items' => [
                ['description' => 'Implementation Fee', 'quantity' => 2, 'unit_price' => 750, 'position' => 1],
            ],
        ])->assertRedirect();

        $this->assertDatabaseHas('invoices', [
            'org_id' => $this->acme->id,
            'company_id' => $company->id,
            'total' => 1500,
        ]);

        // 3. Project
        $acting->post('/projects', [
            'company_id' => $company->id,
            'name' => 'Inline Company Project',
            'status' => 'active',
            'priority' => 'high',
            'budget' => 12000,
        ])->assertRedirect();

        $project = Project::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('company_id', $company->id)
            ->where('name', 'Inline Company Project')
            ->firstOrFail();

        // 4. Expense
        $acting->post('/expenses', [
            'company_id' => $company->id,
            'project_id' => $project->id,
            'title' => 'Dedicated Test Runner',
            'category' => 'software',
            'amount' => 199.95,
            'expense_date' => '2026-02-05',
            'billable' => true,
        ])->assertRedirect();

        $this->assertDatabaseHas('expenses', [
            'org_id' => $this->acme->id,
            'company_id' => $company->id,
            'project_id' => $project->id,
            'title' => 'Dedicated Test Runner',
        ]);

        // 5. Ticket
        $acting->post('/tickets', [
            'company_id' => $company->id,
            'project_id' => $project->id,
            'subject' => 'Inline Support Escalation',
            'priority' => 'urgent',
            'category' => 'support',
        ])->assertRedirect();

        $this->assertDatabaseHas('tickets', [
            'org_id' => $this->acme->id,
            'company_id' => $company->id,
            'subject' => 'Inline Support Escalation',
        ]);

        // 6. Company File & Project File
        $acting->post('/files', [
            'file' => UploadedFile::fake()->createWithContent('company-brief.txt', 'Company Brief'),
            'attachable_type' => 'company',
            'attachable_id' => $company->id,
            'visible_to_client' => true,
        ])->assertRedirect();

        $acting->post('/files', [
            'file' => UploadedFile::fake()->createWithContent('project-spec.txt', 'Project Spec'),
            'attachable_type' => 'project',
            'attachable_id' => $project->id,
            'visible_to_client' => false,
        ])->assertRedirect();

        // 7. Vault entry & reveal
        $acting->post("/companies/{$company->id}/vault", [
            'title' => 'Inline SFTP Key',
            'username' => 'sftp_user',
            'secret' => 'inline-vault-secret-123',
            'host_url' => 'https://sftp.example.com',
        ])->assertRedirect();

        $vaultItem = CompanyVaultItem::withoutGlobalScopes()
            ->where('company_id', $company->id)
            ->where('title', 'Inline SFTP Key')
            ->firstOrFail();

        $acting->getJson("/vault/{$vaultItem->id}/reveal")
            ->assertOk()
            ->assertJson(['secret' => 'inline-vault-secret-123']);

        // Project Show includes project files
        $acting->get("/projects/{$project->id}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Projects/Show')
                ->has('files', 1)
                ->where('files.0.original_name', 'project-spec.txt')
            );
    }

    public function test_client_portal_only_exposes_visible_to_client_files_and_blocks_hidden_or_cross_company_downloads(): void
    {
        Storage::fake('local');

        $acmeCompanies = Company::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->orderBy('id')
            ->get();
        $companyA = $acmeCompanies->get(0);
        $companyB = $acmeCompanies->get(1);

        $starterCompany = Company::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'name' => 'Starter Portal Isolation Co',
        ]);

        $portal = ClientPortal::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $companyA->id,
            'name' => 'Company A Files Portal',
            'token' => 'portal-files-test-token-123',
            'active' => true,
        ]);

        // Visible company A file
        Storage::disk('local')->put("org_{$this->acme->id}/attachments/visible-a.txt", 'Public Client Doc');
        $visibleFile = FileAttachment::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'attachable_type' => 'company',
            'attachable_id' => $companyA->id,
            'uploaded_by' => $this->alex->id,
            'original_name' => 'visible-a.txt',
            'stored_path' => "org_{$this->acme->id}/attachments/visible-a.txt",
            'mime_type' => 'text/plain',
            'size_bytes' => 17,
            'visible_to_client' => true,
        ]);

        // Hidden company A file
        Storage::disk('local')->put("org_{$this->acme->id}/attachments/hidden-a.txt", 'Internal Secret');
        $hiddenFile = FileAttachment::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'attachable_type' => 'company',
            'attachable_id' => $companyA->id,
            'uploaded_by' => $this->alex->id,
            'original_name' => 'hidden-a.txt',
            'stored_path' => "org_{$this->acme->id}/attachments/hidden-a.txt",
            'mime_type' => 'text/plain',
            'size_bytes' => 15,
            'visible_to_client' => false,
        ]);

        // Visible company B file (same org, different company)
        Storage::disk('local')->put("org_{$this->acme->id}/attachments/visible-b.txt", 'Company B Doc');
        $otherCompanyFile = FileAttachment::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'attachable_type' => 'company',
            'attachable_id' => $companyB->id,
            'uploaded_by' => $this->alex->id,
            'original_name' => 'visible-b.txt',
            'stored_path' => "org_{$this->acme->id}/attachments/visible-b.txt",
            'mime_type' => 'text/plain',
            'size_bytes' => 13,
            'visible_to_client' => true,
        ]);

        // Visible cross-org file
        Storage::disk('local')->put("org_{$this->starter->id}/attachments/starter.txt", 'Starter Doc');
        $crossOrgFile = FileAttachment::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'attachable_type' => 'company',
            'attachable_id' => $starterCompany->id,
            'uploaded_by' => $this->alex->id,
            'original_name' => 'starter.txt',
            'stored_path' => "org_{$this->starter->id}/attachments/starter.txt",
            'mime_type' => 'text/plain',
            'size_bytes' => 11,
            'visible_to_client' => true,
        ]);

        // Public portal lists only visible_to_client = true files belonging to portal's company
        $this->get("/portal/{$portal->token}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Portals/PublicPortal')
                ->where('files', function ($files) use ($visibleFile, $hiddenFile, $otherCompanyFile, $crossOrgFile) {
                    $ids = collect($files)->pluck('id')->all();

                    return in_array($visibleFile->id, $ids, true)
                        && ! in_array($hiddenFile->id, $ids, true)
                        && ! in_array($otherCompanyFile->id, $ids, true)
                        && ! in_array($crossOrgFile->id, $ids, true)
                        && collect($files)->every(fn ($f) => (bool) ($f['visible_to_client'] ?? false) === true);
                })
            );

        // Allowed download
        $this->get("/portal/{$portal->token}/files/{$visibleFile->id}/download")
            ->assertOk()
            ->assertHeader('content-disposition', 'attachment; filename=visible-a.txt');

        // Blocked downloads (404)
        $this->get("/portal/{$portal->token}/files/{$hiddenFile->id}/download")->assertNotFound();
        $this->get("/portal/{$portal->token}/files/{$otherCompanyFile->id}/download")->assertNotFound();
        $this->get("/portal/{$portal->token}/files/{$crossOrgFile->id}/download")->assertNotFound();
    }
}

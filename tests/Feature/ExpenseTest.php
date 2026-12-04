<?php

namespace Tests\Feature;

use App\Models\AppNotification;
use App\Models\AuditLog;
use App\Models\Company;
use App\Models\Expense;
use App\Models\Invoice;
use App\Models\Organization;
use App\Models\Project;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class ExpenseTest extends TestCase
{
    use RefreshDatabase;

    private Organization $acme;

    private Organization $starter;

    private User $alex;

    private User $maya;

    private User $liam;

    private User $viewer;

    private Company $acmeCompany;

    private Company $starterCompany;

    private Project $acmeProject;

    private Project $starterProject;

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
        $this->viewer = User::where('email', 'noah@modrixcrm.io')->firstOrFail();

        $this->acmeCompany = Company::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->firstOrFail();

        $this->starterCompany = Company::withoutGlobalScopes()
            ->where('org_id', $this->starter->id)
            ->firstOrFail();

        $this->acmeProject = Project::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->firstOrFail();

        $this->starterProject = Project::withoutGlobalScopes()
            ->where('org_id', $this->starter->id)
            ->first();

        if (! $this->starterProject) {
            $this->starterProject = Project::withoutGlobalScopes()->create([
                'org_id' => $this->starter->id,
                'company_id' => $this->starterCompany->id,
                'owner_id' => $this->alex->id,
                'name' => 'Starter Portal Build',
                'status' => 'active',
                'priority' => 'medium',
                'budget' => 15000.00,
            ]);
        }
    }

    protected function tearDown(): void
    {
        TenantContext::clear();
        parent::tearDown();
    }

    public function test_expense_crud_index_filters_and_audit_logs(): void
    {
        $acting = $this->actingAs($this->liam)->withSession(['current_org_id' => $this->acme->id]);

        // Create
        $acting->post('/expenses', [
            'project_id' => $this->acmeProject->id,
            'company_id' => $this->acmeCompany->id,
            'title' => 'Terraform Cloud Team License',
            'vendor' => 'HashiCorp',
            'category' => 'software',
            'amount' => 480.25,
            'currency' => 'usd',
            'expense_date' => '2026-11-10',
            'billable' => true,
            'notes' => 'Monthly infrastructure provisioning seats.',
        ])->assertRedirect('/expenses');

        $expense = Expense::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('title', 'Terraform Cloud Team License')
            ->firstOrFail();

        $this->assertSame('pending', $expense->status);
        $this->assertSame('USD', $expense->currency);
        $this->assertEquals(480.25, (float) $expense->amount);
        $this->assertSame($this->liam->id, $expense->submitted_by);
        $this->assertTrue($expense->billable);

        $this->assertTrue(
            AuditLog::withoutGlobalScopes()
                ->where('org_id', $this->acme->id)
                ->where('action', 'expense.created')
                ->where('resource_type', 'expense')
                ->where('resource_id', $expense->id)
                ->exists()
        );

        $expectedPending = Expense::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('status', 'pending')
            ->count();

        // Index renders Inertia page with expected props & KPIs
        $acting->get('/expenses?status=pending&category=software&search=Terraform')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Expenses/Index')
                ->has('expenses', 1)
                ->where('expenses.0.title', 'Terraform Cloud Team License')
                ->has('kpis', fn (Assert $kpis) => $kpis
                    ->has('totalApproved')
                    ->has('unbilledBillable')
                    ->where('pendingCount', $expectedPending)
                    ->has('reimbursedTotal')
                )
                ->has('projects')
                ->has('companies')
                ->where('filters.status', 'pending')
                ->where('filters.category', 'software')
            );

        // Update
        $acting->put("/expenses/{$expense->id}", [
            'project_id' => $this->acmeProject->id,
            'company_id' => $this->acmeCompany->id,
            'title' => 'Terraform Cloud Enterprise Add-On',
            'vendor' => 'HashiCorp Inc.',
            'category' => 'contractor',
            'amount' => 625.00,
            'currency' => 'USD',
            'expense_date' => '2026-11-11',
            'billable' => false,
            'notes' => 'Updated vendor name and amount.',
        ])->assertRedirect('/expenses');

        $expense->refresh();
        $this->assertSame('Terraform Cloud Enterprise Add-On', $expense->title);
        $this->assertSame('contractor', $expense->category);
        $this->assertEquals(625.00, (float) $expense->amount);
        $this->assertFalse($expense->billable);

        $this->assertTrue(
            AuditLog::withoutGlobalScopes()
                ->where('org_id', $this->acme->id)
                ->where('action', 'expense.updated')
                ->where('resource_id', $expense->id)
                ->exists()
        );

        // Delete
        $acting->delete("/expenses/{$expense->id}")->assertRedirect('/expenses');
        $this->assertDatabaseMissing('expenses', ['id' => $expense->id]);

        $this->assertTrue(
            AuditLog::withoutGlobalScopes()
                ->where('org_id', $this->acme->id)
                ->where('action', 'expense.deleted')
                ->where('resource_id', $expense->id)
                ->exists()
        );
    }

    public function test_cross_org_project_or_company_is_rejected(): void
    {
        $acting = $this->actingAs($this->maya)->withSession(['current_org_id' => $this->acme->id]);

        $acting->post('/expenses', [
            'project_id' => $this->starterProject->id,
            'title' => 'Cross Org Project Expense',
            'category' => 'software',
            'amount' => 100.00,
            'expense_date' => '2026-11-10',
        ])->assertSessionHasErrors('project_id');

        $acting->post('/expenses', [
            'company_id' => $this->starterCompany->id,
            'title' => 'Cross Org Company Expense',
            'category' => 'travel',
            'amount' => 250.00,
            'expense_date' => '2026-11-10',
        ])->assertSessionHasErrors('company_id');

        $expense = Expense::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'submitted_by' => $this->liam->id,
            'title' => 'Valid Acme Expense',
            'category' => 'other',
            'amount' => 50.00,
            'currency' => 'USD',
            'expense_date' => '2026-11-10',
            'billable' => true,
            'status' => 'pending',
        ]);

        $acting->put("/expenses/{$expense->id}", [
            'project_id' => $this->starterProject->id,
            'company_id' => $this->starterCompany->id,
            'title' => 'Updated Cross Org',
            'category' => 'other',
            'amount' => 50.00,
            'expense_date' => '2026-11-10',
        ])->assertSessionHasErrors(['project_id', 'company_id']);
    }

    public function test_member_gets_403_on_decision_and_admin_can_approve_reimburse_and_notify_submitter(): void
    {
        $expense = Expense::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'project_id' => $this->acmeProject->id,
            'company_id' => $this->acmeCompany->id,
            'submitted_by' => $this->liam->id,
            'title' => 'Flight to Client Workshop',
            'vendor' => 'United Airlines',
            'category' => 'travel',
            'amount' => 740.00,
            'currency' => 'USD',
            'expense_date' => '2026-11-12',
            'billable' => true,
            'status' => 'pending',
        ]);

        // Member cannot approve or reject
        $this->actingAs($this->liam)
            ->withSession(['current_org_id' => $this->acme->id])
            ->patch("/expenses/{$expense->id}/decision", ['status' => 'approved'])
            ->assertForbidden();

        $this->actingAs($this->liam)
            ->withSession(['current_org_id' => $this->acme->id])
            ->patch("/expenses/{$expense->id}/decision", ['status' => 'rejected'])
            ->assertForbidden();

        // Admin approves -> updates approved_by, approved_at, notifies submitter, logs audit
        $this->actingAs($this->maya)
            ->withSession(['current_org_id' => $this->acme->id])
            ->patch("/expenses/{$expense->id}/decision", ['status' => 'approved'])
            ->assertRedirect();

        $expense->refresh();
        $this->assertSame('approved', $expense->status);
        $this->assertSame($this->maya->id, $expense->approved_by);
        $this->assertNotNull($expense->approved_at);

        $this->assertTrue(
            AppNotification::withoutGlobalScopes()
                ->where('org_id', $this->acme->id)
                ->where('user_id', $this->liam->id)
                ->where('type', 'expense.approved')
                ->exists()
        );

        $this->assertTrue(
            AuditLog::withoutGlobalScopes()
                ->where('org_id', $this->acme->id)
                ->where('action', 'expense.approved')
                ->where('resource_id', $expense->id)
                ->exists()
        );

        // Admin marks reimbursed -> notifies submitter & logs audit
        $this->actingAs($this->maya)
            ->withSession(['current_org_id' => $this->acme->id])
            ->patch("/expenses/{$expense->id}/decision", ['status' => 'reimbursed'])
            ->assertRedirect();

        $expense->refresh();
        $this->assertSame('reimbursed', $expense->status);
        $this->assertTrue(
            AppNotification::withoutGlobalScopes()
                ->where('org_id', $this->acme->id)
                ->where('user_id', $this->liam->id)
                ->where('type', 'expense.reimbursed')
                ->exists()
        );
    }

    public function test_invoice_billable_creates_sequential_invoice_links_expenses_and_prevents_double_invoicing(): void
    {
        $acting = $this->actingAs($this->liam)->withSession(['current_org_id' => $this->acme->id]);

        $exp1 = Expense::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'project_id' => $this->acmeProject->id,
            'company_id' => $this->acmeCompany->id,
            'submitted_by' => $this->liam->id,
            'approved_by' => $this->maya->id,
            'title' => 'Cloud GPU Sandbox',
            'vendor' => 'AWS',
            'category' => 'software',
            'amount' => 1100.00,
            'currency' => 'USD',
            'expense_date' => '2026-11-05',
            'billable' => true,
            'status' => 'approved',
            'approved_at' => now()->subDays(2),
        ]);

        $exp2 = Expense::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'project_id' => $this->acmeProject->id,
            'company_id' => $this->acmeCompany->id,
            'submitted_by' => $this->maya->id,
            'approved_by' => $this->alex->id,
            'title' => 'Load Testing Contractor',
            'vendor' => 'K6 Advisory',
            'category' => 'contractor',
            'amount' => 1900.00,
            'currency' => 'USD',
            'expense_date' => '2026-11-06',
            'billable' => true,
            'status' => 'approved',
            'approved_at' => now()->subDay(),
        ]);

        $pendingExp = Expense::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'project_id' => $this->acmeProject->id,
            'company_id' => $this->acmeCompany->id,
            'submitted_by' => $this->liam->id,
            'title' => 'Pending Expense',
            'category' => 'travel',
            'amount' => 300.00,
            'currency' => 'USD',
            'expense_date' => '2026-11-07',
            'billable' => true,
            'status' => 'pending',
        ]);

        $nonBillableExp = Expense::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'project_id' => $this->acmeProject->id,
            'company_id' => $this->acmeCompany->id,
            'submitted_by' => $this->liam->id,
            'approved_by' => $this->maya->id,
            'title' => 'Internal Coffee Gear',
            'category' => 'other',
            'amount' => 150.00,
            'currency' => 'USD',
            'expense_date' => '2026-11-08',
            'billable' => false,
            'status' => 'approved',
            'approved_at' => now(),
        ]);

        // Rejects pending or non-billable selections
        $acting->post('/expenses/invoice-billable', [
            'expense_ids' => [$exp1->id, $pendingExp->id],
        ])->assertSessionHasErrors('expense_ids');

        $acting->post('/expenses/invoice-billable', [
            'expense_ids' => [$exp1->id, $nonBillableExp->id],
        ])->assertSessionHasErrors('expense_ids');

        $expectedNumber = Invoice::nextNumberForOrg($this->acme->id);

        // Invoice approved billable expenses
        $acting->post('/expenses/invoice-billable', [
            'expense_ids' => [$exp1->id, $exp2->id],
        ])->assertRedirect('/expenses');

        $exp1->refresh();
        $exp2->refresh();

        $this->assertNotNull($exp1->invoice_id);
        $this->assertSame($exp1->invoice_id, $exp2->invoice_id);

        $invoice = Invoice::withoutGlobalScopes()
            ->with('lineItems')
            ->findOrFail($exp1->invoice_id);

        $this->assertSame($expectedNumber, $invoice->number);
        $this->assertStringStartsWith('INV-', $invoice->number);
        $this->assertSame($this->acme->id, $invoice->org_id);
        $this->assertSame($this->acmeProject->id, $invoice->project_id);
        $this->assertSame($this->acmeCompany->id, $invoice->company_id);
        $this->assertCount(2, $invoice->lineItems);
        $this->assertEquals(3000.00, (float) $invoice->subtotal);
        $this->assertEquals(3000.00, (float) $invoice->total);

        $this->assertTrue(
            AuditLog::withoutGlobalScopes()
                ->where('org_id', $this->acme->id)
                ->where('action', 'expense.invoiced')
                ->where('resource_type', 'invoice')
                ->where('resource_id', $invoice->id)
                ->exists()
        );

        // Prevents double-invoicing
        $acting->post('/expenses/invoice-billable', [
            'expense_ids' => [$exp1->id],
        ])->assertSessionHasErrors('expense_ids');

        // Also supports invoicing remaining eligible expenses by project_id
        $exp3 = Expense::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'project_id' => $this->acmeProject->id,
            'company_id' => $this->acmeCompany->id,
            'submitted_by' => $this->liam->id,
            'approved_by' => $this->maya->id,
            'title' => 'CDN Bandwidth Overage',
            'category' => 'software',
            'amount' => 450.00,
            'currency' => 'USD',
            'expense_date' => '2026-11-09',
            'billable' => true,
            'status' => 'approved',
            'approved_at' => now(),
        ]);

        $expectedProjectBillable = (float) Expense::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('project_id', $this->acmeProject->id)
            ->where('status', 'approved')
            ->where('billable', true)
            ->whereNull('invoice_id')
            ->sum('amount');

        $secondExpectedNumber = Invoice::nextNumberForOrg($this->acme->id);
        $acting->post('/expenses/invoice-billable', [
            'project_id' => $this->acmeProject->id,
        ])->assertRedirect('/expenses');

        $exp3->refresh();
        $this->assertNotNull($exp3->invoice_id);
        $this->assertNotSame($invoice->id, $exp3->invoice_id);
        $secondInvoice = Invoice::withoutGlobalScopes()->findOrFail($exp3->invoice_id);
        $this->assertSame($secondExpectedNumber, $secondInvoice->number);
        $this->assertEquals($expectedProjectBillable, (float) $secondInvoice->total);
    }

    public function test_tenant_isolation_between_organizations(): void
    {
        $acmeExpense = Expense::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'project_id' => $this->acmeProject->id,
            'company_id' => $this->acmeCompany->id,
            'submitted_by' => $this->liam->id,
            'approved_by' => $this->maya->id,
            'title' => 'Acme Confidential Expense',
            'category' => 'software',
            'amount' => 999.00,
            'currency' => 'USD',
            'expense_date' => '2026-11-10',
            'billable' => true,
            'status' => 'approved',
            'approved_at' => now(),
        ]);

        $starterActing = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->starter->id]);

        // Starter Labs index does not expose Acme expenses
        $starterActing->get('/expenses')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Expenses/Index')
                ->has('expenses', 0)
            );

        // Starter Labs cannot mutate, decide on, or delete Acme expense
        $starterActing->put("/expenses/{$acmeExpense->id}", [
            'title' => 'Tampered',
            'category' => 'software',
            'amount' => 1.00,
            'expense_date' => '2026-11-10',
        ])->assertNotFound();

        $starterActing->patch("/expenses/{$acmeExpense->id}/decision", [
            'status' => 'rejected',
        ])->assertNotFound();

        $starterActing->delete("/expenses/{$acmeExpense->id}")
            ->assertNotFound();

        // Starter Labs cannot invoice Acme expense
        $starterActing->post('/expenses/invoice-billable', [
            'expense_ids' => [$acmeExpense->id],
        ])->assertSessionHasErrors('expense_ids');
    }

    public function test_viewer_can_read_expenses_but_gets_403_on_mutations(): void
    {
        $expense = Expense::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'project_id' => $this->acmeProject->id,
            'company_id' => $this->acmeCompany->id,
            'submitted_by' => $this->liam->id,
            'approved_by' => $this->maya->id,
            'title' => 'Viewer Read Only Check',
            'category' => 'hardware',
            'amount' => 300.00,
            'currency' => 'USD',
            'expense_date' => '2026-11-10',
            'billable' => true,
            'status' => 'approved',
            'approved_at' => now(),
        ]);

        $viewerActing = $this->actingAs($this->viewer)
            ->withSession(['current_org_id' => $this->acme->id]);

        $viewerActing->get('/expenses')->assertOk();

        $viewerActing->post('/expenses', [
            'title' => 'Blocked Viewer Expense',
            'category' => 'software',
            'amount' => 100.00,
            'expense_date' => '2026-11-10',
        ])->assertForbidden();

        $viewerActing->put("/expenses/{$expense->id}", [
            'title' => 'Blocked Update',
            'category' => 'hardware',
            'amount' => 300.00,
            'expense_date' => '2026-11-10',
        ])->assertForbidden();

        $viewerActing->delete("/expenses/{$expense->id}")
            ->assertForbidden();

        $viewerActing->patch("/expenses/{$expense->id}/decision", [
            'status' => 'rejected',
        ])->assertForbidden();

        $viewerActing->post('/expenses/invoice-billable', [
            'expense_ids' => [$expense->id],
        ])->assertForbidden();
    }
}

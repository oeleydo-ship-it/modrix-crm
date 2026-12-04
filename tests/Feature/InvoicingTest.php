<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Deal;
use App\Models\Invoice;
use App\Models\Organization;
use App\Models\Project;
use App\Models\Quote;
use App\Models\TimeEntry;
use App\Models\User;
use App\Models\Webhook;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class InvoicingTest extends TestCase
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

    public function test_quote_totals_and_per_org_sequential_numbering(): void
    {
        $company = Company::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $contact = Contact::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();

        $existingAcmeQuotes = Quote::withoutGlobalScopes()->where('org_id', $this->acme->id)->count();
        $acting = $this->actingAs($this->maya)->withSession(['current_org_id' => $this->acme->id]);

        // Subtotal = (2 * 500) + (3 * 100) = 1300
        // Discount = 100 -> Taxable = 1200
        // Tax 10% = 120 -> Total = 1320
        $acting->post('/quotes', [
            'company_id' => $company->id,
            'contact_id' => $contact->id,
            'issue_date' => '2026-02-01',
            'valid_until' => '2026-03-01',
            'currency' => 'USD',
            'tax_rate' => 10,
            'discount' => 100,
            'notes' => 'Test quote',
            'line_items' => [
                ['description' => 'Platform Setup', 'quantity' => 2, 'unit_price' => 500],
                ['description' => 'Training Hours', 'quantity' => 3, 'unit_price' => 100],
            ],
        ])->assertRedirect();

        $q1 = Quote::withoutGlobalScopes()->where('org_id', $this->acme->id)->latest('id')->firstOrFail();
        $this->assertSame(sprintf('Q-%04d', $existingAcmeQuotes + 1), $q1->number);
        $this->assertEquals(1300.00, (float) $q1->subtotal);
        $this->assertEquals(100.00, (float) $q1->discount);
        $this->assertEquals(120.00, (float) $q1->tax_total);
        $this->assertEquals(1320.00, (float) $q1->total);
        $this->assertCount(2, $q1->lineItems);

        // Second quote in Acme increments sequence
        $acting->post('/quotes', [
            'company_id' => $company->id,
            'line_items' => [
                ['description' => 'Addon', 'quantity' => 1, 'unit_price' => 250],
            ],
        ])->assertRedirect();

        $q2 = Quote::withoutGlobalScopes()->where('org_id', $this->acme->id)->latest('id')->firstOrFail();
        $this->assertSame(sprintf('Q-%04d', $existingAcmeQuotes + 2), $q2->number);

        // Starter Labs gets its own Q-0001 sequence
        $starterActing = $this->actingAs($this->alex)->withSession(['current_org_id' => $this->starter->id]);
        $starterActing->post('/quotes', [
            'line_items' => [
                ['description' => 'Starter Plan', 'quantity' => 1, 'unit_price' => 99],
            ],
        ])->assertRedirect();

        $sq1 = Quote::withoutGlobalScopes()->where('org_id', $this->starter->id)->latest('id')->firstOrFail();
        $this->assertSame('Q-0001', $sq1->number);

        // Update line items recalculates totals (re-set Acme session after Starter Labs request)
        $this->actingAs($this->maya)
            ->withSession(['current_org_id' => $this->acme->id])
            ->put("/quotes/{$q1->id}", [
                'tax_rate' => 5,
                'discount' => 0,
                'line_items' => [
                    ['description' => 'Revised Scope', 'quantity' => 4, 'unit_price' => 200],
                ],
            ])->assertRedirect();

        $q1->refresh();
        $this->assertEquals(800.00, (float) $q1->subtotal);
        $this->assertEquals(40.00, (float) $q1->tax_total);
        $this->assertEquals(840.00, (float) $q1->total);
    }

    public function test_create_quote_from_deal_send_and_accept_converts_to_invoice(): void
    {
        $deal = Deal::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $existingAcmeInvoices = Invoice::withoutGlobalScopes()->where('org_id', $this->acme->id)->count();
        $acting = $this->actingAs($this->maya)->withSession(['current_org_id' => $this->acme->id]);

        $acting->post("/deals/{$deal->id}/quote")->assertRedirect();

        $quote = Quote::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('deal_id', $deal->id)
            ->latest('id')
            ->firstOrFail();

        $this->assertSame('draft', $quote->status);
        $this->assertEquals((float) $deal->value, (float) $quote->total);

        // Mark sent
        $acting->post("/quotes/{$quote->id}/send")->assertRedirect();
        $this->assertSame('sent', $quote->fresh()->status);

        // Accept -> converts to invoice
        $acting->post("/quotes/{$quote->id}/accept")->assertRedirect();

        $quote->refresh();
        $this->assertSame('accepted', $quote->status);

        $invoice = Invoice::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('quote_id', $quote->id)
            ->firstOrFail();

        $this->assertSame(sprintf('INV-%04d', $existingAcmeInvoices + 1), $invoice->number);
        $this->assertSame('draft', $invoice->status);
        $this->assertEquals((float) $quote->total, (float) $invoice->total);
        $this->assertCount($quote->lineItems()->count(), $invoice->lineItems);

        $this->assertDatabaseHas('audit_logs', [
            'org_id' => $this->acme->id,
            'action' => 'quote.accepted',
            'resource_type' => 'quote',
            'resource_id' => $quote->id,
        ]);
    }

    public function test_invoice_project_time_and_payment_marks_paid_with_webhook(): void
    {
        Http::fake(['*' => Http::response(['ok' => true], 200)]);

        Webhook::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'url' => 'https://hooks.example.test/invoicing',
            'events' => ['invoice.paid'],
            'active' => true,
            'secret_prefix' => 'whsec_test',
        ]);

        $project = Project::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        TimeEntry::withoutGlobalScopes()
            ->where('project_id', $project->id)
            ->delete();

        TimeEntry::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'project_id' => $project->id,
            'user_id' => $this->maya->id,
            'hours' => 4.5,
            'note' => 'API architecture',
            'logged_at' => now()->subDay(),
        ]);
        TimeEntry::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'project_id' => $project->id,
            'user_id' => $this->maya->id,
            'hours' => 2.5,
            'note' => 'Database migration',
            'logged_at' => now(),
        ]);

        $acting = $this->actingAs($this->maya)->withSession(['current_org_id' => $this->acme->id]);

        // Invoice unbilled time @ $100/hr -> 7.0 hrs * 100 = $700
        $acting->post("/projects/{$project->id}/invoice", [
            'hourly_rate' => 100,
        ])->assertRedirect();

        $invoice = Invoice::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('project_id', $project->id)
            ->latest('id')
            ->firstOrFail();

        $this->assertEquals(700.00, (float) $invoice->total);
        $this->assertSame(2, TimeEntry::withoutGlobalScopes()->where('invoice_id', $invoice->id)->count());

        // Second call fails because all entries are already billed
        $acting->post("/projects/{$project->id}/invoice", [
            'hourly_rate' => 100,
        ])->assertSessionHasErrors('time_entries');

        // Printable view loads
        $acting->get("/invoices/{$invoice->id}/print")->assertOk();

        // Mark sent
        $acting->post("/invoices/{$invoice->id}/send")->assertRedirect();
        $this->assertSame('sent', $invoice->fresh()->status);

        // Partial payment ($300) keeps status sent
        $acting->post("/invoices/{$invoice->id}/payments", [
            'amount' => 300,
            'method' => 'card',
            'reference' => 'CH_PARTIAL',
        ])->assertRedirect();

        $invoice->refresh();
        $this->assertSame('sent', $invoice->status);
        $this->assertEquals(300.00, (float) $invoice->amount_paid);
        Http::assertNotSent(fn ($request) => $request->url() === 'https://hooks.example.test/invoicing');

        // Remaining payment ($400) auto-marks paid and dispatches invoice.paid webhook
        $acting->post("/invoices/{$invoice->id}/payments", [
            'amount' => 400,
            'method' => 'bank_transfer',
            'reference' => 'ACH_FINAL',
        ])->assertRedirect();

        $invoice->refresh();
        $this->assertSame('paid', $invoice->status);
        $this->assertNotNull($invoice->paid_at);
        $this->assertEquals(700.00, (float) $invoice->amount_paid);

        Http::assertSent(function ($request) {
            return $request->url() === 'https://hooks.example.test/invoicing'
                && $request->header('X-Modrix-Event')[0] === 'invoice.paid';
        });

        $this->assertTrue(
            AuditLog::withoutGlobalScopes()
                ->where('org_id', $this->acme->id)
                ->where('action', 'invoice.payment_recorded')
                ->where('resource_id', $invoice->id)
                ->exists()
        );
    }

    public function test_tenant_isolation_blocks_cross_org_access(): void
    {
        $acmeCompany = Company::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();

        $acmeQuote = Quote::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $acmeCompany->id,
            'status' => 'draft',
            'issue_date' => now()->toDateString(),
        ]);
        $acmeQuote->syncLineItems([['description' => 'Secret Item', 'quantity' => 1, 'unit_price' => 500]]);

        $acmeInvoice = Invoice::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $acmeCompany->id,
            'status' => 'sent',
            'issue_date' => now()->toDateString(),
        ]);
        $acmeInvoice->syncLineItems([['description' => 'Secret Invoice', 'quantity' => 1, 'unit_price' => 900]]);

        $starterActing = $this->actingAs($this->alex)->withSession(['current_org_id' => $this->starter->id]);

        $starterActing->get("/quotes/{$acmeQuote->id}")->assertNotFound();
        $starterActing->put("/quotes/{$acmeQuote->id}", ['notes' => 'Hacked'])->assertNotFound();
        $starterActing->post("/quotes/{$acmeQuote->id}/accept")->assertNotFound();
        $starterActing->delete("/quotes/{$acmeQuote->id}")->assertNotFound();

        $starterActing->get("/invoices/{$acmeInvoice->id}")->assertNotFound();
        $starterActing->get("/invoices/{$acmeInvoice->id}/print")->assertNotFound();
        $starterActing->post("/invoices/{$acmeInvoice->id}/payments", ['amount' => 100])->assertNotFound();
        $starterActing->delete("/invoices/{$acmeInvoice->id}")->assertNotFound();

        // Cross-org foreign key validation blocked
        $starterActing->post('/quotes', [
            'company_id' => $acmeCompany->id,
            'line_items' => [['description' => 'Cross', 'quantity' => 1, 'unit_price' => 10]],
        ])->assertSessionHasErrors('company_id');
    }

    public function test_viewer_can_read_invoicing_but_gets_403_on_mutations(): void
    {
        $deal = Deal::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $project = Project::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $company = Company::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();

        $quote = Quote::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $company->id,
            'status' => 'draft',
            'issue_date' => now()->toDateString(),
        ]);
        $quote->syncLineItems([['description' => 'Item', 'quantity' => 1, 'unit_price' => 100]]);

        $invoice = Invoice::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $company->id,
            'status' => 'draft',
            'issue_date' => now()->toDateString(),
        ]);
        $invoice->syncLineItems([['description' => 'Item', 'quantity' => 1, 'unit_price' => 100]]);

        $viewerActing = $this->actingAs($this->viewer)->withSession(['current_org_id' => $this->acme->id]);

        // Read endpoints succeed
        $viewerActing->get('/quotes')->assertOk();
        $viewerActing->get("/quotes/{$quote->id}")->assertOk();
        $viewerActing->get('/invoices')->assertOk();
        $viewerActing->get("/invoices/{$invoice->id}")->assertOk();
        $viewerActing->get("/invoices/{$invoice->id}/print")->assertOk();

        // All mutations return 403
        $viewerActing->post('/quotes', ['line_items' => [['description' => 'x', 'quantity' => 1, 'unit_price' => 1]]])->assertForbidden();
        $viewerActing->put("/quotes/{$quote->id}", ['notes' => 'blocked'])->assertForbidden();
        $viewerActing->delete("/quotes/{$quote->id}")->assertForbidden();
        $viewerActing->post("/quotes/{$quote->id}/send")->assertForbidden();
        $viewerActing->post("/quotes/{$quote->id}/accept")->assertForbidden();
        $viewerActing->post("/quotes/{$quote->id}/decline")->assertForbidden();
        $viewerActing->post("/deals/{$deal->id}/quote")->assertForbidden();

        $viewerActing->post('/invoices', ['line_items' => [['description' => 'x', 'quantity' => 1, 'unit_price' => 1]]])->assertForbidden();
        $viewerActing->put("/invoices/{$invoice->id}", ['notes' => 'blocked'])->assertForbidden();
        $viewerActing->delete("/invoices/{$invoice->id}")->assertForbidden();
        $viewerActing->post("/invoices/{$invoice->id}/send")->assertForbidden();
        $viewerActing->post("/invoices/{$invoice->id}/void")->assertForbidden();
        $viewerActing->post("/invoices/{$invoice->id}/payments", ['amount' => 50])->assertForbidden();
        $viewerActing->post("/projects/{$project->id}/invoice", ['hourly_rate' => 100])->assertForbidden();
    }
}

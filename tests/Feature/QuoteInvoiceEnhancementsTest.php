<?php

namespace Tests\Feature;

use App\Models\Activity;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Invoice;
use App\Models\Organization;
use App\Models\Quote;
use App\Models\User;
use App\Models\WorkspacePaymentGateway;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class QuoteInvoiceEnhancementsTest extends TestCase
{
    use RefreshDatabase;

    private Organization $acme;

    private User $maya;

    private Company $company;

    private Contact $contact;

    private WorkspacePaymentGateway $gateway;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed();
        TenantContext::clear();

        $this->acme = Organization::where('slug', 'acme-corp')->firstOrFail();
        $this->maya = User::where('email', 'maya@modrixcrm.io')->firstOrFail();
        $this->company = Company::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $this->contact = Contact::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();

        $this->gateway = WorkspacePaymentGateway::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'provider' => 'stripe',
            'display_name' => 'Acme Stripe Sandbox',
            'mode' => 'sandbox',
            'is_enabled' => true,
            'is_default' => true,
            'credentials' => ['publishable_key' => 'pk_test_123', 'secret_key' => 'sk_test_123'],
            'supported_currencies' => ['USD', 'EUR'],
        ]);
    }

    protected function tearDown(): void
    {
        TenantContext::clear();
        parent::tearDown();
    }

    public function test_create_and_update_quote_with_payment_and_terms_fields(): void
    {
        $acting = $this->actingAs($this->maya)->withSession(['current_org_id' => $this->acme->id]);

        $acting->post('/quotes', [
            'company_id' => $this->company->id,
            'contact_id' => $this->contact->id,
            'title' => 'Q4 Enterprise Retainer',
            'po_number' => 'PO-9001',
            'reference' => 'REF-ALPHA',
            'preferred_payment_method' => 'bank_transfer',
            'requested_payment_methods' => ['bank_transfer', 'stripe', 'ach'],
            'payment_gateway_id' => $this->gateway->id,
            'payment_instructions' => 'Wire to Account #123456789, Routing #021000021',
            'terms_conditions' => 'Net 30 days. 50% upfront deposit.',
            'line_items' => [
                ['description' => 'Retainer Phase 1', 'quantity' => 1, 'unit_price' => 5000],
            ],
        ])->assertRedirect();

        $quote = Quote::withoutGlobalScopes()->where('org_id', $this->acme->id)->latest('id')->firstOrFail();

        $this->assertSame('Q4 Enterprise Retainer', $quote->title);
        $this->assertSame('PO-9001', $quote->po_number);
        $this->assertSame('REF-ALPHA', $quote->reference);
        $this->assertSame('bank_transfer', $quote->preferred_payment_method);
        $this->assertSame(['bank_transfer', 'stripe', 'ach'], $quote->requested_payment_methods);
        $this->assertSame($this->gateway->id, $quote->payment_gateway_id);
        $this->assertSame('Wire to Account #123456789, Routing #021000021', $quote->payment_instructions);
        $this->assertSame('Net 30 days. 50% upfront deposit.', $quote->terms_conditions);

        // Update fields
        $acting->put("/quotes/{$quote->id}", [
            'title' => 'Q4 Enterprise Retainer (Revised)',
            'po_number' => 'PO-9002',
            'preferred_payment_method' => 'stripe',
            'requested_payment_methods' => ['stripe', 'paypal'],
            'payment_instructions' => 'Pay online via Stripe checkout link.',
            'terms_conditions' => 'Due upon receipt.',
        ])->assertRedirect();

        $quote->refresh();
        $this->assertSame('Q4 Enterprise Retainer (Revised)', $quote->title);
        $this->assertSame('PO-9002', $quote->po_number);
        $this->assertSame('stripe', $quote->preferred_payment_method);
        $this->assertSame(['stripe', 'paypal'], $quote->requested_payment_methods);
        $this->assertSame('Pay online via Stripe checkout link.', $quote->payment_instructions);
        $this->assertSame('Due upon receipt.', $quote->terms_conditions);
    }

    public function test_create_and_update_invoice_with_payment_and_terms_fields(): void
    {
        $acting = $this->actingAs($this->maya)->withSession(['current_org_id' => $this->acme->id]);

        $acting->post('/invoices', [
            'company_id' => $this->company->id,
            'contact_id' => $this->contact->id,
            'title' => 'November Implementation Invoice',
            'po_number' => 'PO-INV-100',
            'reference' => 'SOW-2026-11',
            'preferred_payment_method' => 'ach',
            'requested_payment_methods' => ['ach', 'bank_transfer'],
            'payment_gateway_id' => $this->gateway->id,
            'payment_instructions' => 'ACH Routing 021000021, Ref PO-INV-100',
            'terms_conditions' => 'Net 15 days.',
            'line_items' => [
                ['description' => 'Implementation Services', 'quantity' => 10, 'unit_price' => 200],
            ],
        ])->assertRedirect();

        $invoice = Invoice::withoutGlobalScopes()->where('org_id', $this->acme->id)->latest('id')->firstOrFail();

        $this->assertSame('November Implementation Invoice', $invoice->title);
        $this->assertSame('PO-INV-100', $invoice->po_number);
        $this->assertSame('SOW-2026-11', $invoice->reference);
        $this->assertSame('ach', $invoice->preferred_payment_method);
        $this->assertSame(['ach', 'bank_transfer'], $invoice->requested_payment_methods);
        $this->assertSame($this->gateway->id, $invoice->payment_gateway_id);
        $this->assertSame('ACH Routing 021000021, Ref PO-INV-100', $invoice->payment_instructions);
        $this->assertSame('Net 15 days.', $invoice->terms_conditions);

        $acting->put("/invoices/{$invoice->id}", [
            'title' => 'November Implementation Invoice v2',
            'po_number' => 'PO-INV-101',
            'preferred_payment_method' => 'wise',
            'requested_payment_methods' => ['wise', 'stripe'],
            'payment_instructions' => 'Send via Wise USD balance.',
            'terms_conditions' => 'Net 30 days.',
        ])->assertRedirect();

        $invoice->refresh();
        $this->assertSame('November Implementation Invoice v2', $invoice->title);
        $this->assertSame('PO-INV-101', $invoice->po_number);
        $this->assertSame('wise', $invoice->preferred_payment_method);
        $this->assertSame(['wise', 'stripe'], $invoice->requested_payment_methods);
        $this->assertSame('Send via Wise USD balance.', $invoice->payment_instructions);
        $this->assertSame('Net 30 days.', $invoice->terms_conditions);
    }

    public function test_accepting_quote_carries_over_payment_methods_instructions_po_and_terms_to_invoice(): void
    {
        $acting = $this->actingAs($this->maya)->withSession(['current_org_id' => $this->acme->id]);

        $acting->post('/quotes', [
            'company_id' => $this->company->id,
            'contact_id' => $this->contact->id,
            'title' => 'Annual Security Audit',
            'po_number' => 'PO-AUDIT-77',
            'reference' => 'SEC-2026',
            'preferred_payment_method' => 'bank_transfer',
            'requested_payment_methods' => ['bank_transfer', 'stripe'],
            'payment_gateway_id' => $this->gateway->id,
            'payment_instructions' => 'Include PO-AUDIT-77 on wire memo.',
            'terms_conditions' => '50% on acceptance, 50% on delivery.',
            'line_items' => [
                ['description' => 'Penetration Test', 'quantity' => 1, 'unit_price' => 4500],
            ],
        ])->assertRedirect();

        $quote = Quote::withoutGlobalScopes()->where('org_id', $this->acme->id)->latest('id')->firstOrFail();

        $acting->post("/quotes/{$quote->id}/accept")->assertRedirect();

        $invoice = Invoice::withoutGlobalScopes()->where('quote_id', $quote->id)->firstOrFail();

        $this->assertSame('Annual Security Audit', $invoice->title);
        $this->assertSame('PO-AUDIT-77', $invoice->po_number);
        $this->assertSame('SEC-2026', $invoice->reference);
        $this->assertSame('bank_transfer', $invoice->preferred_payment_method);
        $this->assertSame(['bank_transfer', 'stripe'], $invoice->requested_payment_methods);
        $this->assertSame($this->gateway->id, $invoice->payment_gateway_id);
        $this->assertSame('Include PO-AUDIT-77 on wire memo.', $invoice->payment_instructions);
        $this->assertSame('50% on acceptance, 50% on delivery.', $invoice->terms_conditions);
        $this->assertEquals(4500.00, (float) $invoice->total);
    }

    public function test_duplicating_quote_and_invoice_preserves_fields_and_creates_draft_copy(): void
    {
        $acting = $this->actingAs($this->maya)->withSession(['current_org_id' => $this->acme->id]);

        // Duplicate Quote
        $acting->post('/quotes', [
            'company_id' => $this->company->id,
            'contact_id' => $this->contact->id,
            'status' => 'sent',
            'title' => 'Design Sprint Proposal',
            'po_number' => 'PO-DES-10',
            'preferred_payment_method' => 'paypal',
            'requested_payment_methods' => ['paypal', 'stripe'],
            'payment_gateway_id' => $this->gateway->id,
            'payment_instructions' => 'Pay via PayPal or card.',
            'terms_conditions' => 'Valid for 14 days.',
            'line_items' => [
                ['description' => 'UX Workshop', 'quantity' => 2, 'unit_price' => 750],
            ],
        ])->assertRedirect();

        $quote = Quote::withoutGlobalScopes()->where('org_id', $this->acme->id)->latest('id')->firstOrFail();
        $acting->post("/quotes/{$quote->id}/duplicate")->assertRedirect();

        $quoteCopy = Quote::withoutGlobalScopes()->where('org_id', $this->acme->id)->latest('id')->firstOrFail();
        $this->assertNotSame($quote->id, $quoteCopy->id);
        $this->assertNotSame($quote->number, $quoteCopy->number);
        $this->assertSame('draft', $quoteCopy->status);
        $this->assertSame('Design Sprint Proposal', $quoteCopy->title);
        $this->assertSame('PO-DES-10', $quoteCopy->po_number);
        $this->assertSame('paypal', $quoteCopy->preferred_payment_method);
        $this->assertSame(['paypal', 'stripe'], $quoteCopy->requested_payment_methods);
        $this->assertSame($this->gateway->id, $quoteCopy->payment_gateway_id);
        $this->assertSame('Pay via PayPal or card.', $quoteCopy->payment_instructions);
        $this->assertSame('Valid for 14 days.', $quoteCopy->terms_conditions);
        $this->assertCount(1, $quoteCopy->lineItems);
        $this->assertEquals(1500.00, (float) $quoteCopy->total);

        // Duplicate Invoice
        $acting->post('/invoices', [
            'company_id' => $this->company->id,
            'contact_id' => $this->contact->id,
            'status' => 'sent',
            'title' => 'Monthly Hosting',
            'po_number' => 'PO-HOST-5',
            'preferred_payment_method' => 'stripe',
            'requested_payment_methods' => ['stripe'],
            'payment_gateway_id' => $this->gateway->id,
            'payment_instructions' => 'Auto-charge card on file.',
            'terms_conditions' => 'Due on 1st of month.',
            'line_items' => [
                ['description' => 'Managed Cluster', 'quantity' => 1, 'unit_price' => 300],
            ],
        ])->assertRedirect();

        $invoice = Invoice::withoutGlobalScopes()->where('org_id', $this->acme->id)->latest('id')->firstOrFail();
        $acting->post("/invoices/{$invoice->id}/duplicate")->assertRedirect();

        $invoiceCopy = Invoice::withoutGlobalScopes()->where('org_id', $this->acme->id)->latest('id')->firstOrFail();
        $this->assertNotSame($invoice->id, $invoiceCopy->id);
        $this->assertNotSame($invoice->number, $invoiceCopy->number);
        $this->assertSame('draft', $invoiceCopy->status);
        $this->assertSame('Monthly Hosting', $invoiceCopy->title);
        $this->assertSame('PO-HOST-5', $invoiceCopy->po_number);
        $this->assertSame('stripe', $invoiceCopy->preferred_payment_method);
        $this->assertSame(['stripe'], $invoiceCopy->requested_payment_methods);
        $this->assertSame($this->gateway->id, $invoiceCopy->payment_gateway_id);
        $this->assertSame('Auto-charge card on file.', $invoiceCopy->payment_instructions);
        $this->assertSame('Due on 1st of month.', $invoiceCopy->terms_conditions);
        $this->assertCount(1, $invoiceCopy->lineItems);
        $this->assertEquals(300.00, (float) $invoiceCopy->total);
    }

    public function test_sending_invoice_payment_reminder_updates_counter_and_timestamp(): void
    {
        Mail::fake();

        $acting = $this->actingAs($this->maya)->withSession(['current_org_id' => $this->acme->id]);

        $acting->post('/invoices', [
            'company_id' => $this->company->id,
            'contact_id' => $this->contact->id,
            'status' => 'sent',
            'title' => 'Overdue Consulting Balance',
            'preferred_payment_method' => 'bank_transfer',
            'requested_payment_methods' => ['bank_transfer', 'stripe'],
            'payment_instructions' => 'Please wire to Chase #998877.',
            'line_items' => [
                ['description' => 'Advisory Hours', 'quantity' => 5, 'unit_price' => 200],
            ],
        ])->assertRedirect();

        $invoice = Invoice::withoutGlobalScopes()->where('org_id', $this->acme->id)->latest('id')->firstOrFail();
        $this->assertSame(0, (int) $invoice->reminder_count);
        $this->assertNull($invoice->reminder_sent_at);

        $acting->post("/invoices/{$invoice->id}/remind")->assertRedirect();

        $invoice->refresh();
        $this->assertSame(1, (int) $invoice->reminder_count);
        $this->assertNotNull($invoice->reminder_sent_at);
        $this->assertNotNull($invoice->payment_token);

        $activity = Activity::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('type', 'email')
            ->latest('id')
            ->first();
        $this->assertNotNull($activity);
        $this->assertStringContainsString($invoice->number, (string) $activity->subject);
        $this->assertStringContainsString('bank_transfer', (string) $activity->body);

        // Sending a second reminder increments to 2
        $acting->post("/invoices/{$invoice->id}/remind")->assertRedirect();
        $invoice->refresh();
        $this->assertSame(2, (int) $invoice->reminder_count);
    }

    public function test_public_pay_page_receives_requested_payment_method_and_instructions(): void
    {
        $acting = $this->actingAs($this->maya)->withSession(['current_org_id' => $this->acme->id]);

        $acting->post('/invoices', [
            'company_id' => $this->company->id,
            'contact_id' => $this->contact->id,
            'status' => 'sent',
            'title' => 'Cloud Migration Milestone 2',
            'po_number' => 'PO-CLOUD-22',
            'reference' => 'MIG-02',
            'preferred_payment_method' => 'stripe',
            'requested_payment_methods' => ['stripe', 'bank_transfer'],
            'payment_gateway_id' => $this->gateway->id,
            'payment_instructions' => 'Pay online with card or reference PO-CLOUD-22 on wire.',
            'terms_conditions' => 'Net 15.',
            'line_items' => [
                ['description' => 'Migration Phase 2', 'quantity' => 1, 'unit_price' => 1200],
            ],
        ])->assertRedirect();

        $invoice = Invoice::withoutGlobalScopes()->where('org_id', $this->acme->id)->latest('id')->firstOrFail();
        $token = $invoice->ensurePaymentToken();

        $this->get("/pay/invoice/{$token}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Invoices/PublicPay')
                ->where('invoice.title', 'Cloud Migration Milestone 2')
                ->where('invoice.po_number', 'PO-CLOUD-22')
                ->where('invoice.reference', 'MIG-02')
                ->where('invoice.preferred_payment_method', 'stripe')
                ->where('invoice.requested_payment_methods', ['stripe', 'bank_transfer'])
                ->where('invoice.payment_gateway_id', $this->gateway->id)
                ->where('invoice.payment_instructions', 'Pay online with card or reference PO-CLOUD-22 on wire.')
                ->where('invoice.terms_conditions', 'Net 15.')
            );
    }
}

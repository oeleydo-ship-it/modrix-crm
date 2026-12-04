<?php

namespace Tests\Feature;

use App\Mail\ContactTemplateMail;
use App\Models\AuditLog;
use App\Models\ClientPortal;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Invoice;
use App\Models\Organization;
use App\Models\Payment;
use App\Models\User;
use App\Models\Webhook;
use App\Models\WorkspacePaymentGateway;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class WorkspacePaymentGatewayTest extends TestCase
{
    use RefreshDatabase;

    private Organization $acme;

    private Organization $starter;

    private User $alex;

    private User $maya;

    private User $liam;

    private User $noah;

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
    }

    protected function tearDown(): void
    {
        TenantContext::clear();
        parent::tearDown();
    }

    public function test_admin_can_connect_multiple_gateways_with_masked_secrets_and_rbac_isolation(): void
    {
        // Member & viewer cannot manage workspace payment gateways
        $this->actingAs($this->liam)
            ->withSession(['current_org_id' => $this->acme->id])
            ->post('/settings/payment-gateways', [
                'provider' => 'stripe',
                'display_name' => 'Unauthorized Stripe',
            ])
            ->assertForbidden();

        $this->actingAs($this->noah)
            ->withSession(['current_org_id' => $this->acme->id])
            ->post('/settings/payment-gateways', [
                'provider' => 'paypal',
                'display_name' => 'Unauthorized PayPal',
            ])
            ->assertForbidden();

        // Admin connects Stripe + PayPal + Manual Bank Transfer
        $admin = $this->actingAs($this->maya)->withSession(['current_org_id' => $this->acme->id]);

        $admin->post('/settings/payment-gateways', [
            'provider' => 'stripe',
            'display_name' => 'Stripe US Primary',
            'mode' => 'sandbox',
            'is_enabled' => true,
            'is_default' => true,
            'supported_currencies' => 'USD, EUR',
            'credentials' => [
                'publishable_key' => 'pk_test_123456',
                'secret_key' => 'sk_test_supersecret_9876',
                'webhook_secret' => 'whsec_test_5555',
            ],
        ])->assertRedirect();

        $admin->post('/settings/payment-gateways', [
            'provider' => 'paypal',
            'display_name' => 'PayPal Business',
            'mode' => 'sandbox',
            'is_enabled' => true,
            'is_default' => false,
            'credentials' => [
                'client_id' => 'client_id_abc',
                'client_secret' => 'client_secret_xyz',
            ],
        ])->assertRedirect();

        $admin->post('/settings/payment-gateways', [
            'provider' => 'manual',
            'display_name' => 'Mercury Wire Transfer',
            'mode' => 'sandbox',
            'is_enabled' => true,
            'credentials' => [
                'account_label' => 'Mercury Checking',
                'instructions' => 'Wire to Routing 121000358, Acct 999888777',
            ],
        ])->assertRedirect();

        $stripe = WorkspacePaymentGateway::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('provider', 'stripe')
            ->firstOrFail();

        $paypal = WorkspacePaymentGateway::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('provider', 'paypal')
            ->firstOrFail();

        $this->assertTrue($stripe->is_default);
        $this->assertFalse($paypal->is_default);
        $this->assertSame(['USD', 'EUR'], $stripe->supported_currencies);

        // Settings Inertia response exposes masked secrets only, never raw secret keys
        $admin->get('/settings')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Settings/Index')
                ->has('paymentGateways', 3)
                ->has('paymentProviderCatalog', 6)
                ->where('paymentGateways.0.display_name', 'Stripe US Primary')
                ->where('paymentGateways.0.has_secret', true)
                ->where('paymentGateways.0.public_fields.publishable_key', 'pk_test_123456')
                ->whereNot('paymentGateways.0.secret_preview', 'sk_test_supersecret_9876')
            );

        // Blank secret on update preserves existing encrypted secret
        $admin->patch("/settings/payment-gateways/{$stripe->id}", [
            'display_name' => 'Stripe US Updated',
            'mode' => 'sandbox',
            'credentials' => [
                'publishable_key' => 'pk_test_123456',
                'secret_key' => '',
                'webhook_secret' => '••••••••',
            ],
        ])->assertRedirect();

        $stripe->refresh();
        $this->assertSame('Stripe US Updated', $stripe->display_name);
        $this->assertSame('sk_test_supersecret_9876', $stripe->credentials['secret_key']);
        $this->assertSame('whsec_test_5555', $stripe->credentials['webhook_secret']);

        // Sandbox test connection succeeds
        $admin->post("/settings/payment-gateways/{$stripe->id}/test")
            ->assertRedirect()
            ->assertSessionHas('success');

        $stripe->refresh();
        $this->assertSame('connected', $stripe->last_test_status);

        // Set PayPal as default clears default on Stripe
        $admin->post("/settings/payment-gateways/{$paypal->id}/default")->assertRedirect();
        $this->assertFalse($stripe->fresh()->is_default);
        $this->assertTrue($paypal->fresh()->is_default);

        // Tenant isolation: Starter Labs owner cannot touch Acme gateways
        $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->starter->id])
            ->patch("/settings/payment-gateways/{$stripe->id}", [
                'display_name' => 'Hacked',
            ])
            ->assertNotFound();

        $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->starter->id])
            ->delete("/settings/payment-gateways/{$stripe->id}")
            ->assertNotFound();
    }

    public function test_live_gateway_connection_test_uses_provider_api(): void
    {
        Http::fake([
            'https://api.stripe.com/v1/account' => Http::response(['id' => 'acct_123'], 200),
            'https://api.razorpay.com/v1/payments*' => Http::response(['error' => ['description' => 'Invalid key']], 401),
        ]);

        $admin = $this->actingAs($this->maya)->withSession(['current_org_id' => $this->acme->id]);

        $admin->post('/settings/payment-gateways', [
            'provider' => 'stripe',
            'display_name' => 'Stripe Live',
            'mode' => 'live',
            'credentials' => ['secret_key' => 'sk_live_abc'],
        ])->assertRedirect();

        $admin->post('/settings/payment-gateways', [
            'provider' => 'razorpay',
            'display_name' => 'Razorpay Live',
            'mode' => 'live',
            'credentials' => ['key_id' => 'rzp_live_1', 'key_secret' => 'bad_secret'],
        ])->assertRedirect();

        $stripe = WorkspacePaymentGateway::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('provider', 'stripe')
            ->firstOrFail();

        $razorpay = WorkspacePaymentGateway::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('provider', 'razorpay')
            ->firstOrFail();

        $admin->post("/settings/payment-gateways/{$stripe->id}/test")
            ->assertRedirect()
            ->assertSessionHas('success');
        $this->assertSame('connected', $stripe->fresh()->last_test_status);

        $admin->post("/settings/payment-gateways/{$razorpay->id}/test")
            ->assertRedirect()
            ->assertSessionHas('error');
        $this->assertSame('failed', $razorpay->fresh()->last_test_status);
    }

    public function test_collect_payment_on_invoice_and_public_multi_gateway_sandbox_checkout(): void
    {
        $company = Company::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $invoice = Invoice::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('status', '!=', 'paid')
            ->first();

        if (! $invoice) {
            TenantContext::set($this->acme, 'owner');
            $invoice = Invoice::create([
                'org_id' => $this->acme->id,
                'company_id' => $company->id,
                'status' => 'sent',
                'currency' => 'USD',
            ]);
            $invoice->syncLineItems([
                ['description' => 'Retainer', 'quantity' => 1, 'unit_price' => 1000],
            ]);
            TenantContext::clear();
        }

        // Normalize invoice total to 1000 with 0 paid for deterministic balance checks
        $invoice->payments()->delete();
        $invoice->forceFill([
            'status' => 'sent',
            'tax_rate' => 0,
            'discount' => 0,
            'amount_paid' => 0,
            'paid_at' => null,
        ])->save();
        $invoice->syncLineItems([
            ['description' => 'CRM Implementation', 'quantity' => 1, 'unit_price' => 1000],
        ]);
        $invoice->refresh();
        $token = $invoice->ensurePaymentToken();

        $stripe = WorkspacePaymentGateway::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'provider' => 'stripe',
            'display_name' => 'Stripe Sandbox',
            'mode' => 'sandbox',
            'is_enabled' => true,
            'is_default' => true,
            'credentials' => ['secret_key' => 'sk_test_1'],
        ]);

        $paypal = WorkspacePaymentGateway::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'provider' => 'paypal',
            'display_name' => 'PayPal Sandbox',
            'mode' => 'sandbox',
            'is_enabled' => true,
            'is_default' => false,
            'credentials' => ['client_id' => 'cid', 'client_secret' => 'csec'],
        ]);

        Webhook::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'url' => 'https://example.test/webhook',
            'events' => ['invoice.paid'],
            'active' => true,
            'secret_prefix' => 'whsec_test',
        ]);
        Http::fake(['https://example.test/webhook' => Http::response(['ok' => true], 200)]);

        // Invoice show page renders connected gateways & payment link
        $this->actingAs($this->maya)
            ->withSession(['current_org_id' => $this->acme->id])
            ->get("/invoices/{$invoice->id}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Invoices/Show')
                ->has('workspaceGateways', 2)
                ->where('paymentUrl', url("/pay/invoice/{$token}"))
            );

        // Staff collects partial $400 inside CRM using Stripe sandbox instant capture
        $this->actingAs($this->maya)
            ->withSession(['current_org_id' => $this->acme->id])
            ->post("/invoices/{$invoice->id}/collect-payment", [
                'gateway_id' => $stripe->id,
                'amount' => 400,
                'instant_sandbox' => true,
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $invoice->refresh();
        $this->assertEquals(400.00, (float) $invoice->amount_paid);
        $this->assertSame('sent', $invoice->status);

        // Customer visits public invoice payment page (unauthenticated)
        $this->get("/pay/invoice/{$token}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Invoices/PublicPay')
                ->where('invoice.number', $invoice->number)
                ->where('invoice.remaining_balance', 600)
                ->has('gateways', 2)
            );

        // Customer pays remaining $600 using PayPal sandbox checkout
        $checkoutRes = $this->post("/pay/invoice/{$token}/checkout", [
            'gateway_id' => $paypal->id,
            'amount' => 600,
        ]);
        $checkoutRes->assertRedirect();
        $redirectTarget = $checkoutRes->headers->get('Location');
        $this->assertNotNull($redirectTarget);
        $this->assertStringContainsString("/pay/invoice/{$token}/sandbox-checkout/", $redirectTarget);

        // Extract session reference and authorize sandbox payment
        $sessionRef = basename(parse_url($redirectTarget, PHP_URL_PATH));
        $this->get("/pay/invoice/{$token}/sandbox-checkout/{$sessionRef}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->component('Invoices/SandboxCheckout'));

        $this->post("/pay/invoice/{$token}/sandbox-checkout/{$sessionRef}", [
            'action' => 'approve',
        ])->assertRedirect("/pay/invoice/{$token}");

        $invoice->refresh();
        $this->assertEquals(1000.00, (float) $invoice->amount_paid);
        $this->assertSame('paid', $invoice->status);
        $this->assertNotNull($invoice->paid_at);

        $this->assertDatabaseHas('payments', [
            'invoice_id' => $invoice->id,
            'workspace_payment_gateway_id' => $stripe->id,
            'provider' => 'stripe',
            'amount' => 400.00,
        ]);
        $this->assertDatabaseHas('payments', [
            'invoice_id' => $invoice->id,
            'workspace_payment_gateway_id' => $paypal->id,
            'provider' => 'paypal',
            'amount' => 600.00,
        ]);
        $this->assertTrue(
            AuditLog::withoutGlobalScopes()
                ->where('org_id', $this->acme->id)
                ->where('action', 'invoice.gateway_payment_collected')
                ->exists()
        );
    }

    public function test_live_stripe_checkout_callback_and_webhook_settlement(): void
    {
        TenantContext::set($this->acme, 'owner');
        $company = Company::query()->firstOrFail();
        $invoice = Invoice::create([
            'org_id' => $this->acme->id,
            'company_id' => $company->id,
            'status' => 'sent',
            'currency' => 'USD',
        ]);
        $invoice->syncLineItems([
            ['description' => 'Annual License', 'quantity' => 1, 'unit_price' => 500],
        ]);
        TenantContext::clear();

        $token = $invoice->ensurePaymentToken();

        $stripe = WorkspacePaymentGateway::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'provider' => 'stripe',
            'display_name' => 'Stripe Production',
            'mode' => 'live',
            'is_enabled' => true,
            'is_default' => true,
            'credentials' => [
                'publishable_key' => 'pk_live_123',
                'secret_key' => 'sk_live_123',
                'webhook_secret' => 'whsec_live_123',
            ],
        ]);

        Http::fake([
            'https://api.stripe.com/v1/checkout/sessions' => Http::response([
                'id' => 'cs_live_999',
                'url' => 'https://checkout.stripe.com/c/pay/cs_live_999',
            ], 200),
            'https://api.stripe.com/v1/checkout/sessions/cs_live_999' => Http::response([
                'id' => 'cs_live_999',
                'payment_status' => 'paid',
                'payment_intent' => 'pi_live_888',
            ], 200),
        ]);

        $res = $this->post("/pay/invoice/{$token}/checkout", [
            'gateway_id' => $stripe->id,
            'amount' => 500,
        ]);
        $res->assertRedirect('https://checkout.stripe.com/c/pay/cs_live_999');

        $session = $invoice->paymentSessions()->firstOrFail();
        $this->assertSame('cs_live_999', $session->external_id);

        // Return callback verifies with Stripe and settles payment
        $this->get("/pay/invoice/{$token}/callback?session={$session->session_reference}&external_id=cs_live_999")
            ->assertRedirect("/pay/invoice/{$token}")
            ->assertSessionHas('success');

        $invoice->refresh();
        $this->assertSame('paid', $invoice->status);
        $this->assertEquals(500.00, (float) $invoice->amount_paid);

        // Duplicate webhook delivery is idempotent (still only 1 payment row)
        $webhookPayload = [
            'type' => 'checkout.session.completed',
            'data' => [
                'object' => [
                    'id' => 'cs_live_999',
                    'payment_status' => 'paid',
                    'payment_intent' => 'pi_live_888',
                    'client_reference_id' => $session->session_reference,
                ],
            ],
        ];
        $rawBody = json_encode($webhookPayload, JSON_THROW_ON_ERROR);
        $timestamp = (string) time();
        $sig = hash_hmac('sha256', "{$timestamp}.{$rawBody}", 'whsec_live_123');

        $this->postJson("/webhooks/workspace-payments/{$stripe->id}", $webhookPayload, [
            'Stripe-Signature' => "t={$timestamp},v1={$sig}",
        ])->assertOk();

        $this->assertSame(1, Payment::withoutGlobalScopes()->where('invoice_id', $invoice->id)->count());
    }

    public function test_client_portal_exposes_invoice_payment_links_when_gateway_enabled(): void
    {
        $company = Company::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        TenantContext::set($this->acme, 'owner');
        $invoice = Invoice::create([
            'org_id' => $this->acme->id,
            'company_id' => $company->id,
            'status' => 'sent',
            'currency' => 'USD',
        ]);
        $invoice->syncLineItems([['description' => 'Portal Item', 'quantity' => 1, 'unit_price' => 250]]);
        $portal = ClientPortal::create([
            'org_id' => $this->acme->id,
            'company_id' => $company->id,
            'name' => 'Vanguard Portal',
            'token' => ClientPortal::generateUniqueToken(),
            'active' => true,
        ]);
        TenantContext::clear();

        WorkspacePaymentGateway::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'provider' => 'stripe',
            'display_name' => 'Portal Stripe',
            'mode' => 'sandbox',
            'is_enabled' => true,
            'is_default' => true,
            'credentials' => ['secret_key' => 'sk_test_portal'],
        ]);

        $this->acme->update(['logo_path' => 'branding/org_logo_test.png']);

        $this->get("/portal/login?portal={$portal->token}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Portals/Login')
                ->where('targetPortal.orgName', $this->acme->name)
                ->where('targetPortal.orgLogoUrl', '/branding/org_logo_test.png')
                ->where('organization.name', $this->acme->name)
                ->where('organization.logo_url', '/branding/org_logo_test.png')
            );

        $this->get("/portal/{$portal->token}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Portals/PublicPortal')
                ->where('orgName', $this->acme->name)
                ->where('orgLogoUrl', '/branding/org_logo_test.png')
                ->where('hasPaymentGateways', true)
                ->has('paymentGateways', 1)
                ->where('invoices.0.payment_token', $invoice->payment_token)
            );
    }

    public function test_client_portal_online_invoice_payment_when_requested_by_workspace(): void
    {
        $companies = Company::withoutGlobalScopes()->where('org_id', $this->acme->id)->orderBy('id')->get();
        $companyA = $companies->get(0);
        $companyB = $companies->get(1);

        $stripeGateway = WorkspacePaymentGateway::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'provider' => 'stripe',
            'display_name' => 'Acme Stripe Checkout',
            'mode' => 'sandbox',
            'is_enabled' => true,
            'is_default' => true,
            'credentials' => ['secret_key' => 'sk_test_portal_pay'],
        ]);

        TenantContext::set($this->acme, 'owner');
        $sentInvoice = Invoice::create([
            'org_id' => $this->acme->id,
            'company_id' => $companyA->id,
            'status' => 'sent',
            'currency' => 'USD',
            'preferred_payment_method' => 'card_stripe',
            'requested_payment_methods' => ['card_stripe', 'paypal'],
            'payment_gateway_id' => $stripeGateway->id,
            'payment_instructions' => 'Pay online via Stripe card checkout.',
        ]);
        $sentInvoice->syncLineItems([['description' => 'Cloud Retainer', 'quantity' => 1, 'unit_price' => 400]]);

        $draftInvoice = Invoice::create([
            'org_id' => $this->acme->id,
            'company_id' => $companyA->id,
            'status' => 'draft',
            'currency' => 'USD',
        ]);
        $draftInvoice->syncLineItems([['description' => 'Draft Work', 'quantity' => 1, 'unit_price' => 150]]);

        $otherCompanyInvoice = Invoice::create([
            'org_id' => $this->acme->id,
            'company_id' => $companyB->id,
            'status' => 'sent',
            'currency' => 'USD',
        ]);
        $otherCompanyInvoice->syncLineItems([['description' => 'Other Co', 'quantity' => 1, 'unit_price' => 999]]);

        $portal = ClientPortal::create([
            'org_id' => $this->acme->id,
            'company_id' => $companyA->id,
            'name' => 'Billing Pay Portal',
            'token' => ClientPortal::generateUniqueToken(),
            'active' => true,
        ]);
        TenantContext::clear();

        // Draft invoice cannot be paid online
        $this->post("/portal/{$portal->token}/invoices/{$draftInvoice->id}/pay", [
            'gateway_id' => $stripeGateway->id,
        ])->assertRedirect()->assertSessionHas('error');

        // Cross-company invoice rejected with 404
        $this->post("/portal/{$portal->token}/invoices/{$otherCompanyInvoice->id}/pay", [
            'gateway_id' => $stripeGateway->id,
        ])->assertNotFound();

        // Sent/requested invoice initiates online checkout directly from Client Portal
        $payResponse = $this->post("/portal/{$portal->token}/invoices/{$sentInvoice->id}/pay", [
            'gateway_id' => $stripeGateway->id,
            'amount' => 400,
            'customer_note' => 'Paid from portal',
        ])->assertRedirect();

        $checkoutUrl = (string) $payResponse->headers->get('Location');
        $this->assertStringContainsString("/pay/invoice/{$sentInvoice->payment_token}/sandbox-checkout/", $checkoutUrl);

        $sessionRef = basename((string) parse_url($checkoutUrl, PHP_URL_PATH));
        $this->post("/pay/invoice/{$sentInvoice->payment_token}/sandbox-checkout/{$sessionRef}", [
            'action' => 'approve',
        ])->assertRedirect("/pay/invoice/{$sentInvoice->payment_token}");

        $sentInvoice->refresh();
        $this->assertSame('paid', $sentInvoice->status);
        $this->assertEquals(400.0, (float) $sentInvoice->amount_paid);
        $this->assertNull(TenantContext::id());
    }

    public function test_payment_receipt_issued_emailed_viewed_and_downloaded_after_invoice_paid(): void
    {
        Mail::fake();

        $company = Company::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $contact = Contact::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('company_id', $company->id)
            ->whereNotNull('email')
            ->firstOrFail();

        $gateway = WorkspacePaymentGateway::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'provider' => 'stripe',
            'display_name' => 'Receipt Test Stripe',
            'mode' => 'sandbox',
            'is_enabled' => true,
            'is_default' => true,
            'credentials' => ['secret_key' => 'sk_test_receipt'],
        ]);

        TenantContext::set($this->acme, 'owner');
        $invoice = Invoice::create([
            'org_id' => $this->acme->id,
            'company_id' => $company->id,
            'contact_id' => $contact->id,
            'status' => 'sent',
            'currency' => 'USD',
        ]);
        $invoice->syncLineItems([['description' => 'Annual Subscription', 'quantity' => 1, 'unit_price' => 600]]);

        $unpaidInvoice = Invoice::create([
            'org_id' => $this->acme->id,
            'company_id' => $company->id,
            'contact_id' => $contact->id,
            'status' => 'sent',
            'currency' => 'USD',
        ]);
        $unpaidInvoice->syncLineItems([['description' => 'Pending Work', 'quantity' => 1, 'unit_price' => 200]]);

        $portal = ClientPortal::create([
            'org_id' => $this->acme->id,
            'company_id' => $company->id,
            'contact_id' => $contact->id,
            'name' => 'Receipt Portal',
            'token' => ClientPortal::generateUniqueToken(),
            'active' => true,
        ]);
        TenantContext::clear();

        // 1. Pay online via Client Portal sandbox checkout
        $payRes = $this->post("/portal/{$portal->token}/invoices/{$invoice->id}/pay", [
            'gateway_id' => $gateway->id,
            'amount' => 600,
        ])->assertRedirect();

        $sessionRef = basename((string) parse_url((string) $payRes->headers->get('Location'), PHP_URL_PATH));
        $this->post("/pay/invoice/{$invoice->payment_token}/sandbox-checkout/{$sessionRef}", [
            'action' => 'approve',
        ])->assertRedirect("/pay/invoice/{$invoice->payment_token}");

        $invoice->refresh();
        $this->assertSame('paid', $invoice->status);

        $payment = Payment::withoutGlobalScopes()->where('invoice_id', $invoice->id)->firstOrFail();
        $this->assertNotEmpty($payment->receipt_number);
        $this->assertStringStartsWith('RCT-', (string) $payment->receipt_number);
        $this->assertNotNull($payment->receipt_sent_at);

        Mail::assertSent(ContactTemplateMail::class, function (ContactTemplateMail $mail) use ($contact, $payment): bool {
            return $mail->hasTo($contact->email)
                && str_contains($mail->emailSubject, (string) $payment->receipt_number);
        });

        $this->assertTrue(
            AuditLog::withoutGlobalScopes()
                ->where('org_id', $this->acme->id)
                ->where('action', 'invoice.receipt_issued')
                ->where('resource_id', $invoice->id)
                ->exists()
        );

        // 2. Public Receipt Page & PDF Download
        $this->get("/pay/invoice/{$invoice->payment_token}/receipt")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Invoices/PublicReceipt')
                ->where('payment.receipt_number', $payment->receipt_number)
                ->where('invoice.number', $invoice->number)
                ->where('invoice.remaining_balance', 0)
            );

        $publicPdf = $this->get("/pay/invoice/{$invoice->payment_token}/receipt/pdf")->assertOk();
        $this->assertSame('application/pdf', (string) $publicPdf->headers->get('content-type'));
        $this->assertStringStartsWith('%PDF-1.4', (string) $publicPdf->getContent());

        // 3. Client Portal Receipt PDF Download + 404 for unpaid invoice
        $portalPdf = $this->get("/portal/{$portal->token}/invoices/{$invoice->id}/receipt/download")->assertOk();
        $this->assertSame('application/pdf', (string) $portalPdf->headers->get('content-type'));
        $this->assertStringStartsWith('%PDF-1.4', (string) $portalPdf->getContent());

        $this->get("/portal/{$portal->token}/invoices/{$unpaidInvoice->id}/receipt/download")->assertNotFound();
        $this->assertNull(TenantContext::id());

        // 4. Workspace CRM Receipt PDF & Manual Record Payment / Resend Receipt
        $acting = $this->actingAs($this->alex)->withSession(['current_org_id' => $this->acme->id]);
        $crmPdf = $acting->get("/invoices/{$invoice->id}/receipt/pdf")->assertOk();
        $this->assertStringStartsWith('%PDF-1.4', (string) $crmPdf->getContent());

        $acting->post("/invoices/{$invoice->id}/payments/{$payment->id}/send-receipt")
            ->assertRedirect()
            ->assertSessionHas('success');

        $acting->post("/invoices/{$unpaidInvoice->id}/payments", [
            'amount' => 200,
            'method' => 'bank_transfer',
            'reference' => 'WIRE-9988',
        ])->assertRedirect();

        $manualPayment = Payment::withoutGlobalScopes()->where('invoice_id', $unpaidInvoice->id)->firstOrFail();
        $this->assertSame('paid', $unpaidInvoice->fresh()->status);
        $this->assertStringStartsWith('RCT-', (string) $manualPayment->receipt_number);
        $this->assertNotNull($manualPayment->receipt_sent_at);
    }
}

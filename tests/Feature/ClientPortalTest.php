<?php

namespace Tests\Feature;

use App\Models\AppNotification;
use App\Models\ClientPortal;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Contract;
use App\Models\Invoice;
use App\Models\Organization;
use App\Models\PortalComment;
use App\Models\Quote;
use App\Models\Ticket;
use App\Models\User;
use App\Models\Webhook;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class ClientPortalTest extends TestCase
{
    use RefreshDatabase;

    private Organization $acme;

    private Organization $starter;

    private User $alex;

    private User $maya;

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
        $this->maya = User::where('email', 'maya@modrixcrm.io')->firstOrFail();
        $this->liam = User::where('email', 'liam@modrixcrm.io')->firstOrFail();
        $this->viewer = User::where('email', 'noah@modrixcrm.io')->firstOrFail();
    }

    protected function tearDown(): void
    {
        TenantContext::clear();
        parent::tearDown();
    }

    public function test_authenticated_portal_crud_toggle_and_regenerate_token(): void
    {
        $company = Company::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $contact = Contact::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('company_id', $company->id)
            ->firstOrFail();

        $acting = $this->actingAs($this->liam)->withSession(['current_org_id' => $this->acme->id]);

        $acting->get('/client-portals')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->component('Portals/Index'));

        $acting->post('/client-portals', [
            'name' => 'Vanguard Self-Service Hub',
            'company_id' => $company->id,
            'contact_id' => $contact->id,
            'welcome_message' => 'Welcome Vanguard team!',
            'allow_ticket_creation' => true,
            'allow_quote_acceptance' => true,
            'active' => true,
        ])->assertRedirect();

        $portal = ClientPortal::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->latest('id')
            ->firstOrFail();

        $this->assertSame('Vanguard Self-Service Hub', $portal->name);
        $this->assertSame($company->id, $portal->company_id);
        $this->assertSame($contact->id, $portal->contact_id);
        $this->assertNotEmpty($portal->token);
        $this->assertTrue($portal->active);

        $this->assertDatabaseHas('audit_logs', [
            'org_id' => $this->acme->id,
            'action' => 'client_portal.created',
            'resource_type' => 'client_portal',
            'resource_id' => $portal->id,
        ]);

        // Update
        $acting->put("/client-portals/{$portal->id}", [
            'name' => 'Vanguard Executive Hub v2',
            'company_id' => $company->id,
            'contact_id' => null,
            'welcome_message' => 'Updated welcome note.',
            'allow_ticket_creation' => false,
            'allow_quote_acceptance' => true,
            'active' => true,
        ])->assertRedirect();

        $portal->refresh();
        $this->assertSame('Vanguard Executive Hub v2', $portal->name);
        $this->assertNull($portal->contact_id);
        $this->assertFalse($portal->allow_ticket_creation);

        // Toggle active -> false -> true
        $acting->patch("/client-portals/{$portal->id}/toggle")->assertRedirect();
        $this->assertFalse($portal->fresh()->active);

        $acting->patch("/client-portals/{$portal->id}/toggle")->assertRedirect();
        $this->assertTrue($portal->fresh()->active);

        // Regenerate token
        $oldToken = $portal->token;
        $acting->post("/client-portals/{$portal->id}/regenerate-token")->assertRedirect();
        $portal->refresh();
        $this->assertNotSame($oldToken, $portal->token);

        // Delete
        $acting->delete("/client-portals/{$portal->id}")->assertRedirect();
        $this->assertDatabaseMissing('client_portals', ['id' => $portal->id]);
    }

    public function test_cross_org_company_and_contact_rejected_on_create_and_update(): void
    {
        $acmeCompany = Company::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $starterCompany = Company::withoutGlobalScopes()->where('org_id', $this->starter->id)->firstOrFail();
        $starterContact = Contact::withoutGlobalScopes()->where('org_id', $this->starter->id)->firstOrFail();

        $acting = $this->actingAs($this->liam)->withSession(['current_org_id' => $this->acme->id]);

        $acting->post('/client-portals', [
            'name' => 'Cross-Org Company Attempt',
            'company_id' => $starterCompany->id,
        ])->assertSessionHasErrors('company_id');

        $acting->post('/client-portals', [
            'name' => 'Cross-Org Contact Attempt',
            'company_id' => $acmeCompany->id,
            'contact_id' => $starterContact->id,
        ])->assertSessionHasErrors('contact_id');

        $portal = ClientPortal::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $acmeCompany->id,
            'name' => 'Valid Acme Portal',
        ]);

        $acting->put("/client-portals/{$portal->id}", [
            'company_id' => $starterCompany->id,
        ])->assertSessionHasErrors('company_id');

        $acting->put("/client-portals/{$portal->id}", [
            'contact_id' => $starterContact->id,
        ])->assertSessionHasErrors('contact_id');
    }

    public function test_public_portal_renders_company_scoped_data_increments_views_and_clears_tenant_context(): void
    {
        $vanguard = Company::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('name', 'Vanguard Cloud Systems')
            ->firstOrFail();
        $contact = Contact::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('company_id', $vanguard->id)
            ->firstOrFail();

        // Create a draft contract (must NOT appear) and a sent contract (must appear)
        Contract::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $vanguard->id,
            'contact_id' => $contact->id,
            'title' => 'Hidden Draft Contract',
            'status' => 'draft',
            'value' => 10000,
            'terms' => 'Draft only.',
            'sign_token' => 'draft_should_not_show',
        ]);

        $portal = ClientPortal::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $vanguard->id,
            'contact_id' => $contact->id,
            'name' => 'Vanguard Live Hub',
            'token' => 'test_vanguard_live_hub',
            'welcome_message' => 'Hello Vanguard!',
            'views_count' => 3,
        ]);

        $this->assertNull(TenantContext::id());

        $this->get("/portal/{$portal->token}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Portals/PublicPortal')
                ->where('orgName', 'Acme Corp')
                ->where('company.id', $vanguard->id)
                ->where('portal.views_count', 4)
                ->has('projects')
                ->has('quotes')
                ->has('invoices')
                ->has('tickets')
                ->where('contracts', function ($contracts) {
                    foreach ($contracts as $c) {
                        if (! in_array($c['status'], ['sent', 'signed'], true) || empty($c['sign_token'])) {
                            return false;
                        }
                    }

                    return true;
                })
            );

        $this->assertNull(TenantContext::id());

        $portal->refresh();
        $this->assertSame(4, $portal->views_count);
        $this->assertNotNull($portal->last_accessed_at);
    }

    public function test_inactive_portal_returns_404_for_all_public_routes(): void
    {
        $company = Company::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $quote = Quote::withoutGlobalScopes()->where('org_id', $this->acme->id)->where('company_id', $company->id)->first();

        if (! $quote) {
            $quote = Quote::withoutGlobalScopes()->create([
                'org_id' => $this->acme->id,
                'company_id' => $company->id,
                'status' => 'sent',
            ]);
        }

        $portal = ClientPortal::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $company->id,
            'name' => 'Disabled Portal',
            'token' => 'inactive_portal_token',
            'active' => false,
        ]);

        $this->get("/portal/{$portal->token}")->assertNotFound();
        $this->post("/portal/{$portal->token}/quotes/{$quote->id}/respond", ['action' => 'accept'])->assertNotFound();
        $this->post("/portal/{$portal->token}/tickets", ['subject' => 'Should 404'])->assertNotFound();
        $this->get('/portal/non_existent_token_xyz')->assertNotFound();
        $this->assertNull(TenantContext::id());
    }

    public function test_public_quote_accept_and_decline_notify_admins_and_reject_cross_company_tamper(): void
    {
        $companies = Company::withoutGlobalScopes()->where('org_id', $this->acme->id)->orderBy('id')->get();
        $companyA = $companies->get(0);
        $companyB = $companies->get(1);

        $portal = ClientPortal::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $companyA->id,
            'name' => 'Company A Hub',
            'token' => 'company_a_portal_token',
            'allow_quote_acceptance' => true,
            'active' => true,
        ]);

        $quoteA1 = Quote::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $companyA->id,
            'status' => 'sent',
            'total' => 15000,
        ]);

        $quoteA2 = Quote::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $companyA->id,
            'status' => 'sent',
            'total' => 9500,
        ]);

        $quoteB = Quote::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $companyB->id,
            'status' => 'sent',
            'total' => 30000,
        ]);

        // Cross-company tamper within same org -> 404
        $this->post("/portal/{$portal->token}/quotes/{$quoteB->id}/respond", [
            'action' => 'accept',
        ])->assertNotFound();
        $this->assertSame('sent', $quoteB->fresh()->status);
        $this->assertNull(TenantContext::id());

        // Accept quote A1
        $this->post("/portal/{$portal->token}/quotes/{$quoteA1->id}/respond", [
            'action' => 'accept',
        ])->assertRedirect();

        $this->assertSame('accepted', $quoteA1->fresh()->status);
        $this->assertNull(TenantContext::id());

        // Decline quote A2
        $this->post("/portal/{$portal->token}/quotes/{$quoteA2->id}/respond", [
            'action' => 'decline',
        ])->assertRedirect();

        $this->assertSame('declined', $quoteA2->fresh()->status);

        // Owner & Admin notified, member/viewer not notified
        $this->assertTrue(
            AppNotification::withoutGlobalScopes()
                ->where('org_id', $this->acme->id)
                ->where('user_id', $this->alex->id)
                ->where('type', 'quote.responded')
                ->exists()
        );
        $this->assertTrue(
            AppNotification::withoutGlobalScopes()
                ->where('org_id', $this->acme->id)
                ->where('user_id', $this->maya->id)
                ->where('type', 'quote.responded')
                ->exists()
        );

        $this->assertDatabaseHas('audit_logs', [
            'org_id' => $this->acme->id,
            'action' => 'quote.accepted',
            'resource_type' => 'quote',
            'resource_id' => $quoteA1->id,
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'org_id' => $this->acme->id,
            'action' => 'quote.declined',
            'resource_type' => 'quote',
            'resource_id' => $quoteA2->id,
        ]);
    }

    public function test_public_ticket_creation_generates_tkt_number_dispatches_webhook_and_notifies_admins(): void
    {
        Http::fake(['*' => Http::response(['ok' => true], 200)]);

        Webhook::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'url' => 'https://hooks.example.test/portal-tickets',
            'events' => ['ticket.created'],
            'active' => true,
            'secret_prefix' => 'whsec_portal_tkt',
        ]);

        $company = Company::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $contact = Contact::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('company_id', $company->id)
            ->firstOrFail();

        $portal = ClientPortal::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $company->id,
            'contact_id' => $contact->id,
            'name' => 'Portal Ticket Test',
            'token' => 'portal_ticket_test_token',
            'allow_ticket_creation' => true,
            'active' => true,
        ]);

        $existingCount = Ticket::withoutGlobalScopes()->where('org_id', $this->acme->id)->count();

        $this->post("/portal/{$portal->token}/tickets", [
            'subject' => 'Need extra API rate limit quota',
            'description' => 'We are onboarding 3 new regions next Monday.',
            'priority' => 'high',
            'category' => 'support',
        ])->assertRedirect();

        $this->assertNull(TenantContext::id());

        $ticket = Ticket::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->latest('id')
            ->firstOrFail();

        $this->assertSame(sprintf('TKT-%04d', $existingCount + 1), $ticket->number);
        $this->assertSame($company->id, $ticket->company_id);
        $this->assertSame($contact->id, $ticket->contact_id);
        $this->assertSame('open', $ticket->status);
        $this->assertSame('high', $ticket->priority);

        Http::assertSent(function ($request) {
            return $request->url() === 'https://hooks.example.test/portal-tickets'
                && ($request->header('X-Modrix-Event')[0] ?? '') === 'ticket.created';
        });

        $this->assertTrue(
            AppNotification::withoutGlobalScopes()
                ->where('org_id', $this->acme->id)
                ->where('user_id', $this->alex->id)
                ->where('type', 'ticket.created')
                ->exists()
        );
        $this->assertTrue(
            AppNotification::withoutGlobalScopes()
                ->where('org_id', $this->acme->id)
                ->where('user_id', $this->maya->id)
                ->where('type', 'ticket.created')
                ->exists()
        );

        $this->assertDatabaseHas('audit_logs', [
            'org_id' => $this->acme->id,
            'action' => 'ticket.created',
            'resource_type' => 'ticket',
            'resource_id' => $ticket->id,
        ]);
    }

    public function test_viewer_gets_403_on_portal_admin_mutations(): void
    {
        $company = Company::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();

        $portal = ClientPortal::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $company->id,
            'name' => 'Viewer RBAC Portal',
        ]);

        $acting = $this->actingAs($this->viewer)->withSession(['current_org_id' => $this->acme->id]);

        $acting->get('/client-portals')->assertOk();

        $acting->post('/client-portals', [
            'name' => 'Blocked Create',
            'company_id' => $company->id,
        ])->assertForbidden();

        $acting->put("/client-portals/{$portal->id}", [
            'name' => 'Blocked Update',
        ])->assertForbidden();

        $acting->patch("/client-portals/{$portal->id}/toggle")->assertForbidden();
        $acting->post("/client-portals/{$portal->id}/regenerate-token")->assertForbidden();
        $acting->delete("/client-portals/{$portal->id}")->assertForbidden();
    }

    public function test_contact_portal_password_setup_and_client_portal_login_logout_flow(): void
    {
        $company = Company::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('name', 'Vanguard Cloud Systems')
            ->firstOrFail();

        $contact = Contact::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('company_id', $company->id)
            ->firstOrFail();

        $acting = $this->actingAs($this->liam)->withSession(['current_org_id' => $this->acme->id]);

        // Set up Client Portal password from Contacts and require password on the portal
        $acting->post("/contacts/{$contact->id}/portal-access", [
            'email' => $contact->email,
            'portal_enabled' => true,
            'portal_password' => 'ClientSecret123!',
            'require_password' => true,
        ])->assertRedirect();

        $contact->refresh();
        $this->assertTrue($contact->portal_enabled);
        $this->assertTrue($contact->has_portal_password);

        $portal = ClientPortal::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('company_id', $company->id)
            ->firstOrFail();
        $this->assertTrue($portal->require_password);

        // Log out of staff session to simulate customer browser
        auth()->logout();
        TenantContext::clear();
        session()->flush();

        // Visiting password-protected portal redirects to /portal/login?portal={token}
        $this->get("/portal/{$portal->token}")
            ->assertRedirect("/portal/login?portal={$portal->token}");

        // Render Client Portal Login page
        $this->get("/portal/login?portal={$portal->token}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Portals/Login')
                ->where('targetPortal.token', $portal->token)
            );

        // Wrong password fails
        $this->post('/portal/login', [
            'email' => $contact->email,
            'password' => 'WrongPassword!',
            'portal_token' => $portal->token,
        ])->assertSessionHasErrors('email');

        // Valid contact email + password signs into the Client Portal
        $this->post('/portal/login', [
            'email' => $contact->email,
            'password' => 'ClientSecret123!',
            'portal_token' => $portal->token,
        ])->assertRedirect("/portal/{$portal->token}");

        $contact->refresh();
        $this->assertNotNull($contact->portal_last_login_at);

        // Now visiting the password-protected portal succeeds and includes authenticatedContact
        $this->get("/portal/{$portal->token}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Portals/PublicPortal')
                ->where('authenticatedContact.id', $contact->id)
            );

        // Client Portal Logout clears session and redirects back to login
        $this->post('/portal/logout', ['portal_token' => $portal->token])
            ->assertRedirect("/portal/login?portal={$portal->token}");

        $this->get("/portal/{$portal->token}")
            ->assertRedirect("/portal/login?portal={$portal->token}");
    }

    public function test_client_portal_full_view_pdf_downloads_comments_and_quote_invoice_approvals(): void
    {
        $companies = Company::withoutGlobalScopes()->where('org_id', $this->acme->id)->orderBy('id')->get();
        $companyA = $companies->get(0);
        $companyB = $companies->get(1);

        $contactA = Contact::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('company_id', $companyA->id)
            ->firstOrFail();

        $portal = ClientPortal::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $companyA->id,
            'contact_id' => $contactA->id,
            'name' => 'Full Docs Portal',
            'token' => 'full_docs_portal_token',
            'allow_quote_acceptance' => true,
            'active' => true,
        ]);

        // 1. Quote submitted by workspace -> download PDF, comment, approve with note
        $quote = Quote::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $companyA->id,
            'contact_id' => $contactA->id,
            'status' => 'sent',
            'subtotal' => 4500,
            'total' => 4500,
            'notes' => 'Includes deployment.',
        ]);
        $quote->syncLineItems([
            ['description' => 'Platform Setup', 'quantity' => 1, 'unit_price' => 4500, 'position' => 1],
        ]);

        $quotePdf = $this->get("/portal/{$portal->token}/quotes/{$quote->id}/download")->assertOk();
        $this->assertSame('application/pdf', (string) $quotePdf->headers->get('content-type'));
        $this->assertStringStartsWith('%PDF-1.4', (string) $quotePdf->getContent());

        $this->post("/portal/{$portal->token}/quotes/{$quote->id}/comments", [
            'body' => 'Can you confirm onboarding SLA?',
        ])->assertRedirect();

        $this->assertDatabaseHas('portal_comments', [
            'org_id' => $this->acme->id,
            'commentable_type' => 'quote',
            'commentable_id' => $quote->id,
            'author_type' => 'client',
            'body' => 'Can you confirm onboarding SLA?',
        ]);

        $this->post("/portal/{$portal->token}/quotes/{$quote->id}/respond", [
            'action' => 'approve',
            'comment' => 'Approved for Q4.',
        ])->assertRedirect();

        $this->assertSame('accepted', $quote->fresh()->status);
        $this->assertDatabaseHas('portal_comments', [
            'commentable_type' => 'quote',
            'commentable_id' => $quote->id,
            'body' => 'Approved for Q4.',
        ]);

        // 2. Submitted Invoice -> download PDF, comment, approve & reject; draft invoice blocked
        $sentInvoice = Invoice::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $companyA->id,
            'contact_id' => $contactA->id,
            'status' => 'sent',
            'subtotal' => 2500,
            'total' => 2500,
            'amount_paid' => 0,
        ]);
        $sentInvoice->syncLineItems([
            ['description' => 'Monthly Retainer', 'quantity' => 1, 'unit_price' => 2500, 'position' => 1],
        ]);

        $rejectInvoice = Invoice::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $companyA->id,
            'status' => 'sent',
            'total' => 1200,
        ]);

        $draftInvoice = Invoice::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $companyA->id,
            'status' => 'draft',
            'total' => 500,
        ]);

        $otherCompanyInvoice = Invoice::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $companyB->id,
            'status' => 'sent',
            'total' => 999,
        ]);

        $invPdf = $this->get("/portal/{$portal->token}/invoices/{$sentInvoice->id}/download")->assertOk();
        $this->assertSame('application/pdf', (string) $invPdf->headers->get('content-type'));
        $this->assertStringStartsWith('%PDF-1.4', (string) $invPdf->getContent());

        // Cross-company download and review blocked with 404
        $this->get("/portal/{$portal->token}/invoices/{$otherCompanyInvoice->id}/download")->assertNotFound();
        $this->post("/portal/{$portal->token}/invoices/{$otherCompanyInvoice->id}/respond", ['action' => 'approve'])->assertNotFound();

        // Draft invoice cannot be approved/rejected
        $this->post("/portal/{$portal->token}/invoices/{$draftInvoice->id}/respond", ['action' => 'approve'])
            ->assertRedirect()
            ->assertSessionHas('error');
        $this->assertNotSame('approved', $draftInvoice->fresh()->client_status);

        // Submitted invoice approved with comment
        $this->post("/portal/{$portal->token}/invoices/{$sentInvoice->id}/respond", [
            'action' => 'approve',
            'comment' => 'Scheduled in AP Friday batch.',
        ])->assertRedirect()->assertSessionHas('success');

        $sentInvoice->refresh();
        $this->assertSame('approved', $sentInvoice->client_status);
        $this->assertNotNull($sentInvoice->client_responded_at);
        $this->assertSame($contactA->name, $sentInvoice->client_responded_by);

        // Second submitted invoice rejected with comment
        $this->post("/portal/{$portal->token}/invoices/{$rejectInvoice->id}/respond", [
            'action' => 'reject',
            'comment' => 'PO number mismatch.',
        ])->assertRedirect()->assertSessionHas('success');
        $this->assertSame('rejected', $rejectInvoice->fresh()->client_status);

        // 3. Sent Contract -> download PDF + comment; Draft contract -> 404
        $sentContract = Contract::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $companyA->id,
            'contact_id' => $contactA->id,
            'title' => 'Master Services Agreement',
            'status' => 'sent',
            'value' => 12000,
            'terms' => '<p>Standard SaaS terms apply.</p>',
            'sign_token' => 'sign_tok_full_view_test',
        ]);
        $draftContract = Contract::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $companyA->id,
            'title' => 'Unpublished Draft',
            'status' => 'draft',
            'value' => 500,
            'terms' => 'Draft',
            'sign_token' => 'draft_tok_blocked',
        ]);

        $contractPdf = $this->get("/portal/{$portal->token}/contracts/{$sentContract->id}/download")->assertOk();
        $this->assertSame('application/pdf', (string) $contractPdf->headers->get('content-type'));
        $this->assertStringStartsWith('%PDF-1.4', (string) $contractPdf->getContent());
        $this->get("/portal/{$portal->token}/contracts/{$draftContract->id}/download")->assertNotFound();

        $this->post("/portal/{$portal->token}/contracts/{$sentContract->id}/comments", [
            'body' => 'Legal approved section 4.',
        ])->assertRedirect();

        // 4. Portal publicShow passes line_items and portal_comments to Inertia
        $this->get("/portal/{$portal->token}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Portals/PublicPortal')
                ->where('quotes.0.portal_comments.0.body', 'Can you confirm onboarding SLA?')
                ->where('invoices', function ($invs) use ($sentInvoice, $rejectInvoice) {
                    $sentRow = collect($invs)->firstWhere('id', $sentInvoice->id);
                    $rejectRow = collect($invs)->firstWhere('id', $rejectInvoice->id);

                    return ($sentRow['client_status'] ?? null) === 'approved'
                        && ($rejectRow['client_status'] ?? null) === 'rejected'
                        && count($sentRow['line_items'] ?? []) === 1;
                })
                ->where('contracts.0.portal_comments.0.body', 'Legal approved section 4.')
            );

        $this->assertNull(TenantContext::id());

        // 5. Workspace team can download Quote/Invoice PDFs & post team replies
        $acting = $this->actingAs($this->alex)->withSession(['current_org_id' => $this->acme->id]);
        $this->assertStringStartsWith('%PDF-1.4', (string) $acting->get("/quotes/{$quote->id}/pdf")->assertOk()->getContent());
        $this->assertStringStartsWith('%PDF-1.4', (string) $acting->get("/invoices/{$sentInvoice->id}/pdf")->assertOk()->getContent());

        $acting->post("/quotes/{$quote->id}/comments", ['body' => '24h onboarding SLA confirmed!'])->assertRedirect();
        $acting->post("/invoices/{$sentInvoice->id}/comments", ['body' => 'Thanks, invoice noted as approved.'])->assertRedirect();

        $this->assertSame(2, PortalComment::withoutGlobalScopes()->where('commentable_type', 'invoice')->where('commentable_id', $sentInvoice->id)->count());
    }
}

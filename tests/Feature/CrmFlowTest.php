<?php

namespace Tests\Feature;

use App\Models\Activity;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Deal;
use App\Models\Organization;
use App\Models\Project;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class CrmFlowTest extends TestCase
{
    use RefreshDatabase;

    private Organization $acme;

    private User $alex;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed();
        TenantContext::clear();

        $this->acme = Organization::where('slug', 'acme-corp')->firstOrFail();
        $this->alex = User::where('email', 'alex@modrixcrm.io')->firstOrFail();
    }

    protected function tearDown(): void
    {
        TenantContext::clear();
        parent::tearDown();
    }

    public function test_auth_login_register_demo_login_and_logout(): void
    {
        // Invalid login fails
        $this->post('/login', [
            'email' => 'alex@modrixcrm.io',
            'password' => 'wrong-password',
        ])->assertSessionHasErrors('email');
        $this->assertGuest();

        // Valid login succeeds
        $this->post('/login', [
            'email' => 'alex@modrixcrm.io',
            'password' => 'password',
        ])->assertRedirect('/');
        $this->assertAuthenticatedAs($this->alex);

        // Logout
        $this->post('/logout')->assertRedirect('/login');
        $this->assertGuest();

        // Demo login sets Acme Corp context
        $this->post('/login/demo')->assertRedirect('/');
        $this->assertAuthenticatedAs($this->alex);
        $this->assertSame($this->acme->id, session('current_org_id'));

        $this->post('/logout')->assertRedirect('/login');
        $this->assertGuest();

        // Registration creates user + owner org, then asks to verify the email
        $this->post('/register', [
            'name' => 'Jordan Founder',
            'email' => 'jordan.founder@example.com',
            'password' => 'SecretPass123!',
            'password_confirmation' => 'SecretPass123!',
            'organization_name' => 'Orbit Dynamics',
        ])->assertRedirect('/verify-email');

        $newUser = User::where('email', 'jordan.founder@example.com')->firstOrFail();
        $newOrg = Organization::where('name', 'Orbit Dynamics')->firstOrFail();

        $this->assertAuthenticatedAs($newUser);
        $this->assertSame($newOrg->id, session('current_org_id'));
        $this->assertSame('owner', $newOrg->users()->where('users.id', $newUser->id)->firstOrFail()->pivot->role);
    }

    public function test_company_and_contact_crud_lifecycle(): void
    {
        $acting = $this->actingAs($this->alex)->withSession(['current_org_id' => $this->acme->id]);

        // Create Company
        $acting->post('/companies', [
            'name' => 'Quantum Edge Corp',
            'domain' => 'quantumedge.io',
            'website' => 'https://quantumedge.io',
            'phone' => '+1 (206) 555-0140',
            'email' => 'billing@quantumedge.io',
            'industry' => 'AI Infrastructure',
            'size' => '200-500',
            'arr' => 150000,
            'location' => 'Seattle, WA',
            'address' => '1201 Third Avenue, Suite 3400',
            'city' => 'Seattle',
            'state' => 'WA',
            'postal_code' => '98101',
            'country' => 'United States',
            'tax_id' => 'US-91-4820193',
            'linkedin_url' => 'https://linkedin.com/company/quantumedge',
            'founded_year' => 2021,
            'description' => 'Distributed GPU inference clusters.',
        ])->assertRedirect();

        $company = Company::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('name', 'Quantum Edge Corp')
            ->firstOrFail();

        $this->assertSame('https://quantumedge.io', $company->website);
        $this->assertSame('1201 Third Avenue, Suite 3400', $company->address);
        $this->assertSame('US-91-4820193', $company->tax_id);

        $acting->get("/companies/{$company->id}")->assertOk();

        // Update Company
        $acting->put("/companies/{$company->id}", [
            'name' => 'Quantum Edge Systems',
            'domain' => 'quantumedge.io',
            'website' => 'https://www.quantumedge.io',
            'phone' => '+1 (415) 555-0188',
            'email' => 'ap@quantumedge.io',
            'industry' => 'Cloud AI',
            'size' => '500-1000',
            'arr' => 225000,
            'location' => 'San Francisco, CA',
            'address' => '500 Howard Street, Floor 18',
            'city' => 'San Francisco',
            'state' => 'CA',
            'postal_code' => '94105',
            'country' => 'United States',
            'tax_id' => 'US-94-8820199',
            'linkedin_url' => 'https://linkedin.com/company/quantumedge-systems',
            'founded_year' => 2020,
            'description' => 'Enterprise AI cloud platform.',
        ])->assertRedirect();

        $this->assertDatabaseHas('companies', [
            'id' => $company->id,
            'name' => 'Quantum Edge Systems',
            'arr' => 225000,
            'website' => 'https://www.quantumedge.io',
            'address' => '500 Howard Street, Floor 18',
            'city' => 'San Francisco',
            'tax_id' => 'US-94-8820199',
        ]);

        // Create Contact under Company
        $acting->post('/contacts', [
            'name' => 'Nadia Vance',
            'email' => 'nadia@quantumedge.io',
            'phone' => '+1-206-555-0199',
            'role_title' => 'CTO',
            'company_id' => $company->id,
            'lead_score' => 88,
            'lead_status' => 'qualified',
            'tags' => ['executive', 'ai'],
            'notes' => 'Met at SaaStr.',
        ])->assertRedirect();

        $contact = Contact::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('email', 'nadia@quantumedge.io')
            ->firstOrFail();

        $acting->get("/contacts/{$contact->id}")->assertOk();

        // Update Contact
        $acting->put("/contacts/{$contact->id}", [
            'name' => 'Nadia Vance-Chen',
            'email' => 'nadia@quantumedge.io',
            'company_id' => $company->id,
            'lead_score' => 95,
            'lead_status' => 'customer',
        ])->assertRedirect();

        $this->assertDatabaseHas('contacts', [
            'id' => $contact->id,
            'name' => 'Nadia Vance-Chen',
            'lead_score' => 95,
            'lead_status' => 'customer',
        ]);

        // Delete Contact & Company
        $acting->delete("/contacts/{$contact->id}")->assertRedirect('/contacts');
        $this->assertDatabaseMissing('contacts', ['id' => $contact->id]);

        $acting->delete("/companies/{$company->id}")->assertRedirect('/companies');
        $this->assertDatabaseMissing('companies', ['id' => $company->id]);
    }

    public function test_deal_crud_stage_update_and_convert_to_project(): void
    {
        $company = Company::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $contact = Contact::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();

        $acting = $this->actingAs($this->alex)->withSession(['current_org_id' => $this->acme->id]);

        // Create Deal
        $acting->post('/deals', [
            'title' => 'Enterprise AI Expansion',
            'company_id' => $company->id,
            'contact_id' => $contact->id,
            'value' => 92000,
            'stage' => 'proposal',
            'expected_close_date' => now()->addDays(21)->toDateString(),
        ])->assertRedirect();

        $deal = Deal::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('title', 'Enterprise AI Expansion')
            ->firstOrFail();
        $this->assertSame(60, $deal->probability);

        // Update Deal
        $acting->put("/deals/{$deal->id}", [
            'title' => 'Enterprise AI Expansion v2',
            'company_id' => $company->id,
            'contact_id' => $contact->id,
            'value' => 110000,
        ])->assertRedirect();

        $deal->refresh();
        $this->assertSame('Enterprise AI Expansion v2', $deal->title);
        $this->assertEquals(110000.0, (float) $deal->value);

        // Update Stage -> negotiation (80%) then won (100%)
        $acting->patch("/deals/{$deal->id}/stage", ['stage' => 'negotiation', 'reason' => 'Moving stage in test', 'activity_type' => 'note', 'activity_subject' => 'Stage move note'])->assertRedirect();
        $deal->refresh();
        $this->assertSame('negotiation', $deal->stage);
        $this->assertSame(80, $deal->probability);

        $acting->patch("/deals/{$deal->id}/stage", ['stage' => 'won', 'reason' => 'Moving stage in test', 'activity_type' => 'note', 'activity_subject' => 'Stage move note'])->assertRedirect();
        $deal->refresh();
        $this->assertSame('won', $deal->stage);
        $this->assertSame(100, $deal->probability);

        // Convert Deal to Project (default name when omitted)
        $response = $acting->post("/deals/{$deal->id}/convert-project");
        $project = Project::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('deal_id', $deal->id)
            ->firstOrFail();

        $response->assertRedirect("/projects/{$project->id}");
        $this->assertSame("{$deal->title} Delivery", $project->name);
        $this->assertSame($company->id, $project->company_id);
        $this->assertEquals(110000.0, (float) $project->budget);
        $this->assertSame(2, $project->milestones()->withoutGlobalScopes()->count());
        $this->assertSame(3, $project->tasks()->withoutGlobalScopes()->count());

        // Delete Deal
        $acting->delete("/deals/{$deal->id}")->assertRedirect();
        $this->assertDatabaseMissing('deals', ['id' => $deal->id]);
    }

    public function test_logging_call_with_followup_creates_task_without_project(): void
    {
        $contact = Contact::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();

        $this->actingAs($this->alex)->withSession(['current_org_id' => $this->acme->id])
            ->post('/activities', [
                'type' => 'call',
                'subject' => 'Call (Connected — Interested)',
                'body' => 'Call outcome: Connected — Interested.',
                'contact_id' => $contact->id,
                'deal_id' => null,
                'followup_in_days' => 1,
                'followup_title' => 'Follow up with '.$contact->name,
            ])->assertRedirect();

        $this->assertDatabaseHas('tasks', [
            'org_id' => $this->acme->id,
            'contact_id' => $contact->id,
            'project_id' => null,
            'title' => 'Follow up with '.$contact->name,
        ]);
    }

    public function test_logging_activity_updates_contact_last_contacted_at(): void
    {
        $contact = Contact::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $oldTimestamp = now()->subDays(15);
        $contact->forceFill(['last_contacted_at' => $oldTimestamp])->saveQuietly();

        $deal = Deal::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();

        $acting = $this->actingAs($this->alex)->withSession(['current_org_id' => $this->acme->id]);

        Carbon::setTestNow($now = now()->startOfSecond());

        try {
            $acting->post('/activities', [
                'type' => 'call',
                'subject' => 'Quarterly Alignment Call',
                'body' => 'Reviewed security checklist and renewal timeline.',
                'contact_id' => $contact->id,
                'deal_id' => $deal->id,
            ])->assertRedirect();

            $contact->refresh();
            $this->assertNotNull($contact->last_contacted_at);
            $this->assertTrue($contact->last_contacted_at->equalTo($now));

            $activity = Activity::withoutGlobalScopes()
                ->where('org_id', $this->acme->id)
                ->where('subject', 'Quarterly Alignment Call')
                ->firstOrFail();

            $acting->delete("/activities/{$activity->id}")->assertRedirect();
            $this->assertDatabaseMissing('activities', ['id' => $activity->id]);
        } finally {
            Carbon::setTestNow();
        }
    }

    public function test_leads_pipeline_and_convert_lead_to_customer_contact_with_company_and_deal_wired(): void
    {
        $acting = $this->actingAs($this->alex)->withSession(['current_org_id' => $this->acme->id]);

        $acting->get('/leads')->assertOk();

        // 1. Create an unconfirmed Lead with prospect company_name
        $acting->post('/leads', [
            'name' => 'Marcus Sterling',
            'email' => 'marcus@orbitquantum.io',
            'phone' => '+1-415-555-0133',
            'role_title' => 'VP of Cloud Operations',
            'company_name' => 'Orbit Quantum Labs',
            'lead_status' => 'qualified',
            'lead_score' => 78,
            'source' => 'outbound',
            'estimated_value' => 65000,
        ])->assertRedirect();

        $lead = Contact::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('email', 'marcus@orbitquantum.io')
            ->firstOrFail();

        $this->assertTrue($lead->is_lead);
        $this->assertNull($lead->company_id);
        $this->assertSame('Orbit Quantum Labs', $lead->company_name);
        $this->assertSame('qualified', $lead->lead_status);
        $this->assertNull($lead->converted_at);

        // Standalone lead appears in /leads and does NOT appear in /contacts
        $acting->get('/leads')->assertSee('marcus@orbitquantum.io');
        $acting->get('/contacts')->assertDontSee('marcus@orbitquantum.io');

        // 2. Convert Lead -> Customer Contact + Create Company + Open Deal + Enable Portal
        $acting->post("/leads/{$lead->id}/convert", [
            'company_mode' => 'create',
            'company_name' => 'Orbit Quantum Labs',
            'company_domain' => 'orbitquantum.io',
            'company_industry' => 'Quantum Computing',
            'company_city' => 'San Francisco',
            'company_country' => 'United States',
            'create_deal' => true,
            'deal_title' => 'Orbit Quantum Labs — Enterprise Rollout',
            'deal_value' => 65000,
            'deal_stage' => 'proposal',
            'enable_portal' => true,
            'portal_password' => 'OrbitPortal123!',
        ])->assertRedirect();

        $lead->refresh();
        $this->assertFalse($lead->is_lead);
        $this->assertSame('customer', $lead->lead_status);
        $this->assertNotNull($lead->converted_at);
        $this->assertNotNull($lead->company_id);
        $this->assertTrue($lead->portal_enabled);
        $this->assertTrue($lead->has_portal_password);

        // Converted lead now appears in /contacts and no longer in /leads
        $acting->get('/contacts')->assertSee('marcus@orbitquantum.io');
        $acting->get('/leads')->assertDontSee('marcus@orbitquantum.io');

        $company = Company::withoutGlobalScopes()->findOrFail($lead->company_id);
        $this->assertSame('Orbit Quantum Labs', $company->name);
        $this->assertSame('orbitquantum.io', $company->domain);

        $deal = Deal::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('contact_id', $lead->id)
            ->where('company_id', $company->id)
            ->firstOrFail();
        $this->assertSame('Orbit Quantum Labs — Enterprise Rollout', $deal->title);
        $this->assertEquals(65000.0, (float) $deal->value);
    }
}

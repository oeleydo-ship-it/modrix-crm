<?php

namespace Tests\Feature;

use App\Models\Contact;
use App\Models\CustomFieldDefinition;
use App\Models\CustomFieldValue;
use App\Models\Deal;
use App\Models\LeadForm;
use App\Models\Organization;
use App\Models\User;
use App\Models\Webhook;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class LeadFormCustomFieldTest extends TestCase
{
    use RefreshDatabase;

    private Organization $acme;

    private Organization $starter;

    private User $alex;

    private User $maya;

    private User $liam;

    private User $noah;

    private User $starterUser;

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
        $this->starterUser = User::factory()->create(['email' => 'starter-forms@modrixcrm.io']);
        $this->starter->users()->attach($this->starterUser->id, ['role' => 'admin']);
    }

    protected function tearDown(): void
    {
        TenantContext::clear();
        parent::tearDown();
    }

    public function test_public_lead_form_submission_creates_contact_deal_custom_fields_and_increments_count(): void
    {
        Http::fake([
            'https://hooks.example.test/*' => Http::response(['ok' => true], 200),
        ]);

        Webhook::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'url' => 'https://hooks.example.test/leads',
            'events' => ['contact.created'],
            'active' => true,
            'secret_prefix' => 'sec_test_1234',
        ]);

        $customDef = CustomFieldDefinition::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'entity_type' => 'contact',
            'name' => 'Preferred Region',
            'key' => 'preferred_region',
            'field_type' => 'select',
            'options' => ['NAMER', 'EMEA', 'APAC'],
            'required' => false,
            'position' => 10,
        ]);

        $form = LeadForm::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'name' => 'Inbound Demo Form',
            'slug' => 'inbound-demo-test',
            'headline' => 'Request a Demo',
            'description' => 'Fast onboarding for teams',
            'fields' => [
                ['key' => 'name', 'label' => 'Full Name', 'type' => 'text', 'required' => true],
                ['key' => 'email', 'label' => 'Email', 'type' => 'email', 'required' => true],
                ['key' => 'phone', 'label' => 'Phone', 'type' => 'phone', 'required' => false],
                ['key' => 'preferred_region', 'label' => 'Preferred Region', 'type' => 'select', 'required' => false, 'options' => ['NAMER', 'EMEA', 'APAC']],
                ['key' => 'budget', 'label' => 'Budget', 'type' => 'number', 'required' => false],
            ],
            'default_lead_status' => 'qualified',
            'create_deal' => true,
            'default_deal_stage' => 'qualified',
            'assign_to_id' => $this->liam->id,
            'active' => true,
            'submissions_count' => 0,
        ]);

        // Unauthenticated GET works without auth/org middleware
        $this->get('/f/inbound-demo-test')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Forms/PublicSubmit')
                ->where('orgName', $this->acme->name)
                ->where('form.slug', 'inbound-demo-test')
            );

        $this->assertNull(TenantContext::id());

        // Validation failure for missing required field
        $this->post('/f/inbound-demo-test', [
            'email' => 'invalid-email',
        ])->assertSessionHasErrors(['name', 'email']);

        // Valid submission creates Contact, Deal, CustomFieldValue, Notification, AuditLog, Webhook
        $this->post('/f/inbound-demo-test', [
            'name' => 'Clara Vance',
            'email' => 'clara@northstar.io',
            'phone' => '+1-555-0144',
            'preferred_region' => 'EMEA',
            'budget' => 45000,
        ])->assertRedirect()->assertSessionHas('success');

        $this->assertNull(TenantContext::id());

        $contact = Contact::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('email', 'clara@northstar.io')
            ->firstOrFail();

        $this->assertSame('Clara Vance', $contact->name);
        $this->assertSame('qualified', $contact->lead_status);
        $this->assertSame($this->liam->id, $contact->owner_id);

        $deal = Deal::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('contact_id', $contact->id)
            ->firstOrFail();

        $this->assertSame('qualified', $deal->stage);
        $this->assertSame(45000.0, (float) $deal->value);

        $this->assertDatabaseHas('custom_field_values', [
            'org_id' => $this->acme->id,
            'definition_id' => $customDef->id,
            'entity_type' => 'contact',
            'entity_id' => $contact->id,
            'value' => 'EMEA',
        ]);

        $this->assertSame(1, $form->fresh()->submissions_count);

        $this->assertDatabaseHas('app_notifications', [
            'org_id' => $this->acme->id,
            'user_id' => $this->liam->id,
            'type' => 'lead_form.submitted',
        ]);

        $this->assertDatabaseHas('audit_logs', [
            'org_id' => $this->acme->id,
            'action' => 'lead_form.submitted',
            'resource_type' => 'lead_form',
            'resource_id' => $form->id,
        ]);

        Http::assertSent(fn ($request) => $request->url() === 'https://hooks.example.test/leads'
            && $request->header('X-Modrix-Event')[0] === 'contact.created'
        );

        // Second submission with same email updates existing contact instead of duplicating
        $this->post('/f/inbound-demo-test', [
            'name' => 'Clara Vance-Updated',
            'email' => 'clara@northstar.io',
            'preferred_region' => 'APAC',
        ])->assertRedirect();

        $this->assertSame(
            1,
            Contact::withoutGlobalScopes()
                ->where('org_id', $this->acme->id)
                ->where('email', 'clara@northstar.io')
                ->count()
        );
        $this->assertSame('Clara Vance-Updated', $contact->fresh()->name);
        $this->assertSame(2, $form->fresh()->submissions_count);
    }

    public function test_lead_form_pages_count_submissions_from_the_audit_log(): void
    {
        $form = LeadForm::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'name' => 'Audit Count Form',
            'slug' => 'audit-count-form',
            'headline' => 'Talk to us',
            'fields' => [['key' => 'email', 'label' => 'Email', 'type' => 'email', 'required' => true]],
            'default_lead_status' => 'new',
            'create_deal' => false,
            'active' => true,
            'submissions_count' => 0,
        ]);

        \App\Models\AuditLog::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'action' => 'lead_form.submitted',
            'resource_type' => 'lead_form',
            'resource_id' => $form->id,
            'metadata' => [],
        ]);

        $member = $this->actingAs($this->liam)->withSession(['current_org_id' => $this->acme->id]);

        $member->get('/lead-forms')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('LeadForms/Index')
                ->where('forms', fn ($forms) => collect($forms)
                    ->firstWhere('id', $form->id)['analytics']['submissions_30d'] === 1)
            );

        $member->get("/lead-forms/{$form->id}")->assertOk();
    }

    public function test_inactive_lead_form_returns_404(): void
    {
        LeadForm::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'name' => 'Paused Campaign',
            'slug' => 'paused-campaign',
            'headline' => 'Paused',
            'fields' => [
                ['key' => 'name', 'label' => 'Name', 'type' => 'text', 'required' => true],
                ['key' => 'email', 'label' => 'Email', 'type' => 'email', 'required' => true],
            ],
            'active' => false,
        ]);

        $this->get('/f/paused-campaign')->assertNotFound();
        $this->post('/f/paused-campaign', [
            'name' => 'Test User',
            'email' => 'test@example.com',
        ])->assertNotFound();
    }

    public function test_lead_forms_crud_and_viewer_rbac(): void
    {
        $member = $this->actingAs($this->liam)->withSession(['current_org_id' => $this->acme->id]);

        $member->get('/lead-forms')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->component('LeadForms/Index'));

        $member->post('/lead-forms', [
            'name' => 'Partner Intake',
            'slug' => 'partner-intake',
            'headline' => 'Become a Partner',
            'fields' => [
                ['key' => 'name', 'label' => 'Name', 'type' => 'text', 'required' => true],
                ['key' => 'email', 'label' => 'Email', 'type' => 'email', 'required' => true],
            ],
            'default_lead_status' => 'new',
            'create_deal' => false,
            'default_deal_stage' => 'lead',
            'assign_to_id' => $this->maya->id,
            'active' => true,
        ])->assertRedirect();

        $form = LeadForm::withoutGlobalScopes()->where('slug', 'partner-intake')->firstOrFail();
        $this->assertSame($this->acme->id, $form->org_id);

        $member->patch("/lead-forms/{$form->id}/toggle")->assertRedirect();
        $this->assertFalse($form->fresh()->active);

        // Viewer can view index, forbidden on all mutations
        $viewer = $this->actingAs($this->noah)->withSession(['current_org_id' => $this->acme->id]);
        $viewer->get('/lead-forms')->assertOk();
        $viewer->post('/lead-forms', ['name' => 'Blocked'])->assertForbidden();
        $viewer->put("/lead-forms/{$form->id}", ['name' => 'Blocked'])->assertForbidden();
        $viewer->patch("/lead-forms/{$form->id}/toggle")->assertForbidden();
        $viewer->delete("/lead-forms/{$form->id}")->assertForbidden();

        // Cross-org isolation
        $otherOrg = $this->actingAs($this->starterUser)->withSession(['current_org_id' => $this->starter->id]);
        $otherOrg->put("/lead-forms/{$form->id}", [
            'name' => 'Hijack',
            'headline' => 'Hijack',
            'fields' => [['key' => 'name', 'label' => 'Name', 'type' => 'text', 'required' => true]],
        ])->assertNotFound();
        $otherOrg->delete("/lead-forms/{$form->id}")->assertNotFound();
    }

    public function test_custom_field_definitions_are_admin_only_and_tenant_isolated(): void
    {
        // Member (Liam) can view index, forbidden on store/update/delete
        $member = $this->actingAs($this->liam)->withSession(['current_org_id' => $this->acme->id]);
        $member->get('/custom-fields')->assertOk();
        $member->post('/custom-fields', [
            'entity_type' => 'contact',
            'name' => 'Territory',
            'field_type' => 'text',
        ])->assertForbidden();

        // Viewer (Noah) forbidden on store/update/delete
        $viewer = $this->actingAs($this->noah)->withSession(['current_org_id' => $this->acme->id]);
        $viewer->post('/custom-fields', [
            'entity_type' => 'contact',
            'name' => 'Territory',
            'field_type' => 'text',
        ])->assertForbidden();

        // Admin (Maya) can create, update, delete
        $admin = $this->actingAs($this->maya)->withSession(['current_org_id' => $this->acme->id]);
        $admin->post('/custom-fields', [
            'entity_type' => 'contact',
            'name' => 'Sales Territory',
            'key' => 'sales_territory',
            'field_type' => 'select',
            'options' => ['NAMER', 'EMEA', 'APAC'],
            'required' => false,
            'position' => 3,
        ])->assertRedirect();

        $def = CustomFieldDefinition::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('key', 'sales_territory')
            ->firstOrFail();

        $this->actingAs($this->liam)
            ->withSession(['current_org_id' => $this->acme->id])
            ->put("/custom-fields/{$def->id}", [
                'name' => 'Blocked',
                'field_type' => 'text',
            ])
            ->assertForbidden();
        $this->actingAs($this->liam)
            ->withSession(['current_org_id' => $this->acme->id])
            ->delete("/custom-fields/{$def->id}")
            ->assertForbidden();

        $this->actingAs($this->maya)
            ->withSession(['current_org_id' => $this->acme->id])
            ->put("/custom-fields/{$def->id}", [
                'name' => 'Region',
                'field_type' => 'select',
                'options' => ['North America', 'Europe'],
                'required' => true,
                'position' => 4,
            ])
            ->assertRedirect();

        $this->assertDatabaseHas('custom_field_definitions', [
            'id' => $def->id,
            'name' => 'Region',
            'required' => 1,
        ]);

        // Cross-org admin cannot mutate Acme's custom field
        $otherAdmin = $this->actingAs($this->starterUser)->withSession(['current_org_id' => $this->starter->id]);
        $otherAdmin->put("/custom-fields/{$def->id}", [
            'name' => 'Cross Org',
            'field_type' => 'text',
        ])->assertNotFound();
        $otherAdmin->delete("/custom-fields/{$def->id}")->assertNotFound();

        $this->actingAs($this->maya)
            ->withSession(['current_org_id' => $this->acme->id])
            ->delete("/custom-fields/{$def->id}")
            ->assertRedirect();
        $this->assertDatabaseMissing('custom_field_definitions', ['id' => $def->id]);
    }

    public function test_custom_field_values_upsert_viewer_403_and_cross_org_isolation(): void
    {
        $contact = Contact::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();

        $acmeDef = CustomFieldDefinition::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'entity_type' => 'contact',
            'name' => 'NPS Score',
            'key' => 'nps_score',
            'field_type' => 'number',
            'required' => false,
            'position' => 1,
        ]);

        $starterDef = CustomFieldDefinition::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'entity_type' => 'contact',
            'name' => 'Starter Only Field',
            'key' => 'starter_only',
            'field_type' => 'text',
            'required' => false,
            'position' => 1,
        ]);

        $starterContact = Contact::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'name' => 'Starter Contact',
            'email' => 'contact@starter.io',
        ]);

        // Viewer can read values, forbidden on saving values
        $viewer = $this->actingAs($this->noah)->withSession(['current_org_id' => $this->acme->id]);
        $viewer->getJson("/custom-fields/values?entity_type=contact&entity_id={$contact->id}")
            ->assertOk();

        $viewer->postJson('/custom-fields/values', [
            'entity_type' => 'contact',
            'entity_id' => $contact->id,
            'values' => [(string) $acmeDef->id => '9'],
        ])->assertForbidden();

        // Member can upsert values
        $member = $this->actingAs($this->liam)->withSession(['current_org_id' => $this->acme->id]);
        $member->postJson('/custom-fields/values', [
            'entity_type' => 'contact',
            'entity_id' => $contact->id,
            'values' => [(string) $acmeDef->id => '9'],
        ])->assertOk()
            ->assertJsonPath("values.{$acmeDef->id}", '9');

        // Upsert updates existing row without duplicating
        $member->postJson('/custom-fields/values', [
            'entity_type' => 'contact',
            'entity_id' => $contact->id,
            'values' => [(string) $acmeDef->id => '10'],
        ])->assertOk();

        $this->assertSame(
            1,
            CustomFieldValue::withoutGlobalScopes()
                ->where('definition_id', $acmeDef->id)
                ->where('entity_type', 'contact')
                ->where('entity_id', $contact->id)
                ->count()
        );
        $this->assertDatabaseHas('custom_field_values', [
            'definition_id' => $acmeDef->id,
            'entity_id' => $contact->id,
            'value' => '10',
        ]);

        // Cross-org entity rejected with 404
        $member->getJson("/custom-fields/values?entity_type=contact&entity_id={$starterContact->id}")
            ->assertNotFound();

        $member->postJson('/custom-fields/values', [
            'entity_type' => 'contact',
            'entity_id' => $starterContact->id,
            'values' => [(string) $acmeDef->id => '10'],
        ])->assertNotFound();

        // Cross-org definition rejected with 422
        $member->postJson('/custom-fields/values', [
            'entity_type' => 'contact',
            'entity_id' => $contact->id,
            'values' => [(string) $starterDef->id => 'injected'],
        ])->assertUnprocessable();
    }

    public function test_custom_field_crud_supports_live_json_responses_without_reload(): void
    {
        $admin = $this->actingAs($this->maya)->withSession(['current_org_id' => $this->acme->id]);

        $createRes = $admin->postJson('/custom-fields', [
            'entity_type' => 'contact',
            'name' => 'Account Tier',
            'field_type' => 'select',
            'options' => ['Gold', 'Silver'],
            'required' => true,
            'position' => 1,
        ])->assertCreated()
            ->assertJsonPath('definition.name', 'Account Tier')
            ->assertJsonPath('definition.key', 'account_tier');

        $defId = $createRes->json('definition.id');

        $admin->putJson("/custom-fields/{$defId}", [
            'name' => 'Account Tier Updated',
            'field_type' => 'text',
            'required' => false,
            'position' => 2,
        ])->assertOk()
            ->assertJsonPath('definition.name', 'Account Tier Updated')
            ->assertJsonPath('definition.field_type', 'text');

        $admin->deleteJson("/custom-fields/{$defId}")
            ->assertOk()
            ->assertJsonPath('deleted_id', $defId);

        $this->assertDatabaseMissing('custom_field_definitions', ['id' => $defId]);
    }
}

<?php

namespace Tests\Feature;

use App\Models\ApiKey;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Deal;
use App\Models\Organization;
use App\Models\Project;
use App\Models\Task;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TenantIsolationTest extends TestCase
{
    use RefreshDatabase;

    private Organization $acme;

    private Organization $starter;

    private User $alex;

    private User $maya;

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
    }

    protected function tearDown(): void
    {
        TenantContext::clear();
        parent::tearDown();
    }

    public function test_acme_user_cannot_access_or_mutate_starter_labs_resources(): void
    {
        $starterCompany = Company::withoutGlobalScopes()->where('org_id', $this->starter->id)->firstOrFail();
        $starterContact = Contact::withoutGlobalScopes()->where('org_id', $this->starter->id)->firstOrFail();
        $starterDeal = Deal::withoutGlobalScopes()->where('org_id', $this->starter->id)->firstOrFail();
        $starterProject = Project::withoutGlobalScopes()->where('org_id', $this->starter->id)->firstOrFail();
        $starterTask = Task::withoutGlobalScopes()->where('org_id', $this->starter->id)->firstOrFail();
        $starterApiKey = ApiKey::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'name' => 'Starter Isolated Key',
            'key_prefix' => 'mdx_live_star',
            'key_hash' => hash('sha256', 'mdx_live_starter_secret_token'),
            'scopes' => ['contacts:read'],
        ]);

        // Maya is admin in Acme Corp and has no membership in Starter Labs.
        $acting = $this->actingAs($this->maya)->withSession(['current_org_id' => $this->acme->id]);

        // Companies
        $acting->get("/companies/{$starterCompany->id}")->assertNotFound();
        $acting->put("/companies/{$starterCompany->id}", ['name' => 'Hijacked'])->assertNotFound();
        $acting->delete("/companies/{$starterCompany->id}")->assertNotFound();

        // Contacts
        $acting->get("/contacts/{$starterContact->id}")->assertNotFound();
        $acting->put("/contacts/{$starterContact->id}", ['name' => 'Hijacked'])->assertNotFound();
        $acting->delete("/contacts/{$starterContact->id}")->assertNotFound();

        // Deals
        $acting->put("/deals/{$starterDeal->id}", ['title' => 'Hijacked'])->assertNotFound();
        $acting->patch("/deals/{$starterDeal->id}/stage", ['stage' => 'won'])->assertNotFound();
        $acting->post("/deals/{$starterDeal->id}/convert-project", ['name' => 'Hijacked'])->assertNotFound();
        $acting->delete("/deals/{$starterDeal->id}")->assertNotFound();

        // Projects
        $acting->get("/projects/{$starterProject->id}")->assertNotFound();
        $acting->put("/projects/{$starterProject->id}", ['name' => 'Hijacked'])->assertNotFound();
        $acting->delete("/projects/{$starterProject->id}")->assertNotFound();

        // Tasks
        $acting->put("/tasks/{$starterTask->id}", ['title' => 'Hijacked'])->assertNotFound();
        $acting->patch("/tasks/{$starterTask->id}/status", ['status' => 'done'])->assertNotFound();
        $acting->post("/tasks/{$starterTask->id}/comments", ['body' => 'Cross-tenant'])->assertNotFound();
        $acting->delete("/tasks/{$starterTask->id}")->assertNotFound();

        // API Keys
        $acting->delete("/settings/api-keys/{$starterApiKey->id}")->assertNotFound();

        // Cross-tenant foreign keys in creation payloads are rejected via org-scoped Rule::exists
        $acting->post('/contacts', [
            'name' => 'Invalid Link Contact',
            'company_id' => $starterCompany->id,
        ])->assertSessionHasErrors('company_id');

        $acting->post('/deals', [
            'title' => 'Invalid Link Deal',
            'company_id' => $starterCompany->id,
            'contact_id' => $starterContact->id,
        ])->assertSessionHasErrors(['company_id', 'contact_id']);

        $acting->post('/projects', [
            'name' => 'Invalid Link Project',
            'company_id' => $starterCompany->id,
            'deal_id' => $starterDeal->id,
        ])->assertSessionHasErrors(['company_id', 'deal_id']);

        // Confirm Starter Labs records remain intact
        $this->assertDatabaseHas('companies', ['id' => $starterCompany->id, 'name' => $starterCompany->name]);
        $this->assertDatabaseHas('contacts', ['id' => $starterContact->id, 'name' => $starterContact->name]);
        $this->assertDatabaseHas('deals', ['id' => $starterDeal->id, 'title' => $starterDeal->title]);
        $this->assertDatabaseHas('projects', ['id' => $starterProject->id, 'name' => $starterProject->name]);
        $this->assertDatabaseHas('tasks', ['id' => $starterTask->id, 'title' => $starterTask->title]);
        $this->assertDatabaseHas('api_keys', ['id' => $starterApiKey->id]);
    }

    public function test_user_cannot_switch_to_organization_they_do_not_belong_to(): void
    {
        $this->actingAs($this->maya)
            ->withSession(['current_org_id' => $this->acme->id])
            ->post('/organizations/switch', ['org_id' => $this->starter->id])
            ->assertForbidden();
    }

    public function test_switching_organizations_changes_scoped_data(): void
    {
        $acmeProject = Project::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $starterProject = Project::withoutGlobalScopes()->where('org_id', $this->starter->id)->firstOrFail();

        // Alex starts in Acme Corp
        $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id]);

        $this->get('/search?q=Vanguard')
            ->assertOk()
            ->assertJsonCount(1, 'companies');

        $this->get('/search?q=Apex')
            ->assertOk()
            ->assertJsonCount(0, 'companies')
            ->assertJsonCount(0, 'deals');

        $this->get("/projects/{$acmeProject->id}")->assertOk();
        $this->get("/projects/{$starterProject->id}")->assertNotFound();

        // Switch Alex to Starter Labs
        $this->post('/organizations/switch', ['org_id' => $this->starter->id])
            ->assertRedirect('/');

        $this->get('/search?q=Apex')
            ->assertOk()
            ->assertJsonCount(1, 'companies')
            ->assertJsonCount(1, 'deals');

        $this->get('/search?q=Vanguard')
            ->assertOk()
            ->assertJsonCount(0, 'companies');

        $this->get("/projects/{$starterProject->id}")->assertOk();
        $this->get("/projects/{$acmeProject->id}")->assertNotFound();
    }
}

<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Deal;
use App\Models\Organization;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CompanyListTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private Organization $org;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->user = User::factory()->create();
        $this->org = Organization::create(['name' => 'Acme', 'slug' => 'acme', 'plan' => 'pro']);
        $this->user->organizations()->attach($this->org->id, ['role' => 'owner']);
        TenantContext::clear();
        $this->actingAs($this->user)->withSession(['current_org_id' => $this->org->id]);
    }

    /** @param class-string $model */
    private function make(string $model, array $values, ?Organization $org = null)
    {
        return $model::withoutGlobalScopes()->forceCreate(['org_id' => ($org ?? $this->org)->id] + $values);
    }

    /** @return list<string> */
    private function names(string $query = ''): array
    {
        return array_column($this->get('/companies'.$query)->assertOk()->inertiaProps('companies.data'), 'name');
    }

    public function test_existing_contacts_and_leads_can_be_added_to_a_company(): void
    {
        $company = $this->make(Company::class, ['name' => 'Orbit']);
        $rival = $this->make(Company::class, ['name' => 'Rival']);
        $linked = $this->make(Contact::class, ['name' => 'Already Here', 'company_id' => $company->id]);
        $moving = $this->make(Contact::class, ['name' => 'Amy Mover', 'company_id' => $rival->id]);
        $lead = $this->make(Contact::class, ['name' => 'Zoe Lead', 'is_lead' => true, 'email' => 'zoe@example.test']);
        $other = Organization::create(['name' => 'Other', 'slug' => 'other', 'plan' => 'pro']);
        $foreign = $this->make(Contact::class, ['name' => 'Foreign'], $other);
        $foreignCompany = $this->make(Company::class, ['name' => 'Foreign Co'], $other);

        $list = fn (string $query = '') => array_column(
            $this->getJson("/companies/{$company->id}/available-contacts{$query}")->assertOk()->json('people'),
            'name'
        );
        $this->assertSame(['Zoe Lead', 'Amy Mover'], $list());
        $this->assertSame(['Zoe Lead'], $list('?kind=leads'));
        $this->assertSame(['Amy Mover'], $list('?kind=contacts'));
        $this->assertSame(['Amy Mover'], $list('?search=rival'));
        $this->assertSame(['Zoe Lead'], $list('?search=ZOE@'));

        $this->post("/companies/{$company->id}/contacts", ['ids' => [$lead->id, $moving->id, $foreign->id]])
            ->assertSessionHas('success', '2 people added to Orbit.');
        $this->assertSame([$company->id, $company->id], [$lead->refresh()->company_id, $moving->refresh()->company_id]);
        $this->assertTrue($lead->is_lead);
        $this->assertNull(Contact::withoutGlobalScopes()->find($foreign->id)->company_id);

        $this->post("/companies/{$company->id}/contacts", ['ids' => [$foreign->id]])->assertSessionHas('error');
        $this->post("/companies/{$company->id}/contacts", ['ids' => []])->assertSessionHasErrors('ids');
        $this->get("/companies/{$foreignCompany->id}/available-contacts")->assertNotFound();
        $this->post("/companies/{$foreignCompany->id}/contacts", ['ids' => [$linked->id]])->assertNotFound();

        $this->user->organizations()->updateExistingPivot($this->org->id, ['role' => 'viewer']);
        $this->post("/companies/{$company->id}/contacts", ['ids' => [$linked->id]])->assertForbidden();
    }

    public function test_a_company_added_from_a_lead_form_can_be_chosen_there(): void
    {
        $page = $this->from('/leads')->followingRedirects()->post('/companies', ['name' => 'Fresh Co'])->assertOk();
        $id = Company::where('name', 'Fresh Co')->value('id');

        $page->assertInertia(fn ($inertia) => $inertia->component('Leads/Index')
            ->where('flash.createdCompanyId', $id)
            ->where('companies.0.id', $id));

        $this->post('/leads', ['name' => 'Ann Lee', 'company_id' => $id])->assertSessionHasNoErrors();
        $this->assertSame($id, Contact::where('name', 'Ann Lee')->value('company_id'));
    }

    public function test_list_sorts_by_known_columns_only(): void
    {
        $this->make(Company::class, ['name' => 'beta', 'city' => 'Austin']);
        $this->make(Company::class, ['name' => 'Alpha', 'city' => 'Zurich']);

        $this->assertSame(['Alpha', 'beta'], $this->names());
        $this->assertSame(['beta', 'Alpha'], $this->names('?sort=name&dir=desc'));
        $this->assertSame(['beta', 'Alpha'], $this->names('?sort=city'));
        $this->assertSame(['Alpha', 'beta'], $this->names('?sort='.urlencode('id; drop table companies').'&dir=x'));
    }

    public function test_list_views(): void
    {
        $viaContact = $this->make(Company::class, ['name' => 'Via contact']);
        $viaDeal = $this->make(Company::class, ['name' => 'Via deal']);
        $this->make(Company::class, ['name' => 'Old', 'created_at' => now()->subMonths(2)]);
        $contact = $this->make(Contact::class, ['name' => 'Ann', 'company_id' => $viaContact->id, 'owner_id' => $this->user->id]);
        $this->make(Deal::class, ['title' => 'D', 'value' => 1, 'stage' => 'lead', 'company_id' => $viaDeal->id, 'owner_id' => $this->user->id]);

        $this->assertSame(['Via contact', 'Via deal'], $this->names('?view=mine'));
        $this->assertSame(['Via contact', 'Via deal'], $this->names('?view=new_this_month'));
        $this->assertSame([], $this->names('?view=recent'));

        $this->get('/companies/'.$viaDeal->id)->assertOk();
        $this->travel(1)->minutes();
        $this->get('/companies/'.$viaContact->id)->assertOk();

        $this->assertSame(['Via contact', 'Via deal'], $this->names('?view=recent'));
        $this->assertSame(['Via deal', 'Via contact'], $this->names('?view=recent&sort=name&dir=desc'));
        $this->assertSame([$contact->id], $this->get('/companies?view=mine')->inertiaProps('companies.data.0.contact_ids'));
    }

    public function test_labels_are_assigned_filtered_and_removed_inside_the_workspace(): void
    {
        $mine = $this->make(Company::class, ['name' => 'Mine']);
        $this->make(Company::class, ['name' => 'Plain']);
        $other = Organization::create(['name' => 'Other', 'slug' => 'other', 'plan' => 'pro']);
        $foreign = $this->make(Company::class, ['name' => 'Foreign'], $other);
        $data = ['ids' => [$mine->id, $foreign->id], 'label' => 'Key account'];

        $this->post('/companies/labels', $data)->assertSessionHas('success', 'Labelled 1 company "Key account".');
        $this->post('/companies/labels', $data)->assertSessionHasNoErrors();

        $this->assertSame(['Key account'], $mine->fresh()->labels);
        $this->assertNull(Company::withoutGlobalScopes()->find($foreign->id)->labels);
        $this->assertSame(['Mine'], $this->names('?label=Key+account'));
        $this->assertContains('Key account', $this->get('/companies')->inertiaProps('labelOptions'));

        $this->post('/companies/labels', $data + ['remove' => true])->assertSessionHasNoErrors();
        $this->assertSame([], $mine->fresh()->labels);
        $this->post('/companies/labels', ['ids' => [], 'label' => ''])->assertSessionHasErrors(['ids', 'label']);
    }

    public function test_viewers_cannot_assign_labels(): void
    {
        $company = $this->make(Company::class, ['name' => 'Mine']);
        $this->user->organizations()->updateExistingPivot($this->org->id, ['role' => 'viewer']);

        $this->post('/companies/labels', ['ids' => [$company->id], 'label' => 'VIP'])->assertForbidden();
        $this->assertNull($company->fresh()->labels);
    }
}

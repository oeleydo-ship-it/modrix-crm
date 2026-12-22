<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Deal;
use App\Models\Organization;
use App\Models\Ticket;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class HomeAndContactListTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private Organization $org;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->user = User::factory()->create(['name' => 'Olive']);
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
    private function contactNames(string $query = ''): array
    {
        return array_column($this->get('/contacts'.$query)->assertOk()->inertiaProps('contacts.data'), 'name');
    }

    public function test_home_cards_are_empty_in_a_new_workspace(): void
    {
        $home = $this->get('/')->assertOk()->inertiaProps('home');

        $this->assertFalse($home['leads']['any']);
        $this->assertFalse($home['deals']['any']);
        $this->assertSame([], $home['contacts']['mine']);
        $this->assertSame([], $home['tickets']['new']);
        $this->assertSame([], $home['recent']);
    }

    public function test_home_cards_show_own_and_all_records(): void
    {
        $this->make(Contact::class, ['name' => 'Mine', 'is_lead' => true, 'lead_status' => 'new', 'owner_id' => $this->user->id, 'lead_score' => 90]);
        $this->make(Contact::class, ['name' => 'Other', 'is_lead' => true, 'lead_status' => 'new', 'lead_score' => 10]);
        $this->make(Contact::class, ['name' => 'Lost', 'is_lead' => true, 'lead_status' => 'churned', 'owner_id' => $this->user->id]);
        $this->make(Deal::class, ['title' => 'Open deal', 'value' => 10, 'stage' => 'lead', 'owner_id' => $this->user->id]);
        $this->make(Deal::class, ['title' => 'Won deal', 'value' => 10, 'stage' => 'won', 'owner_id' => $this->user->id]);
        $this->make(Ticket::class, ['number' => 'T-1', 'subject' => 'A', 'status' => 'open', 'priority' => 'high', 'assignee_id' => $this->user->id]);
        $this->make(Ticket::class, ['number' => 'T-2', 'subject' => 'B', 'status' => 'in_progress', 'priority' => 'high']);
        $this->make(Ticket::class, ['number' => 'T-3', 'subject' => 'C', 'status' => 'closed', 'priority' => 'low']);

        $home = $this->get('/')->assertOk()->inertiaProps('home');

        $this->assertSame(['Mine'], array_column($home['leads']['mine'], 'name'));
        $this->assertSame(['Other', 'Mine'], array_column($home['leads']['open'], 'name'));
        $this->assertSame(['Mine'], array_column($home['leads']['hot'], 'name'));
        $this->assertSame(['Open deal'], array_column($home['deals']['mine'], 'title'));
        $this->assertCount(2, $home['deals']['updated']);
        $this->assertSame(['high' => 1], $home['tickets']['new']);
        $this->assertSame(['high' => 2], $home['tickets']['open']);
        $this->assertSame(['high' => 1], $home['tickets']['mine']);
    }

    public function test_cards_of_a_disabled_module_are_left_out(): void
    {
        $company = $this->make(Company::class, ['name' => 'Globex']);
        $this->get("/companies/{$company->id}")->assertOk();
        $this->org->update(['module_setup' => ['modules' => ['tickets' => false, 'companies' => false]]]);

        $home = $this->get('/')->assertOk()->inertiaProps('home');

        $this->assertNull($home['tickets']);
        $this->assertNotNull($home['leads']);
        $this->assertSame([], $home['recent']);
    }

    public function test_opened_records_become_recent_records_newest_first(): void
    {
        $company = $this->make(Company::class, ['name' => 'Globex']);
        $lead = $this->make(Contact::class, ['name' => 'Lea', 'is_lead' => true, 'lead_status' => 'new']);
        $ticket = $this->make(Ticket::class, ['number' => 'T-9', 'subject' => 'Help', 'status' => 'open', 'priority' => 'low']);

        foreach (["/companies/{$company->id}", "/leads/{$lead->id}", "/tickets/{$ticket->id}", "/companies/{$company->id}"] as $url) {
            $this->travel(1)->minutes();
            $this->get($url)->assertOk();
        }

        $recent = $this->get('/')->inertiaProps('home.recent');
        $this->assertSame(['Globex', 'T-9', 'Lea'], array_column($recent, 'label'));
        $this->assertSame("/leads/{$lead->id}", $recent[2]['url']);

        Company::withoutGlobalScopes()->whereKey($company->id)->delete();
        $this->assertSame(['T-9', 'Lea'], array_column($this->get('/')->inertiaProps('home.recent'), 'label'));
    }

    public function test_recent_records_are_private_to_the_person_and_workspace(): void
    {
        $contact = $this->make(Contact::class, ['name' => 'Cara', 'is_lead' => false]);
        $this->get("/contacts/{$contact->id}")->assertOk();

        $colleague = User::factory()->create();
        $colleague->organizations()->attach($this->org->id, ['role' => 'member']);
        $this->actingAs($colleague);
        $this->assertSame([], $this->get('/')->inertiaProps('home.recent'));
        $this->assertSame([], $this->contactNames('?view=recent'));

        $second = Organization::create(['name' => 'Second', 'slug' => 'second', 'plan' => 'pro']);
        $this->user->organizations()->attach($second->id, ['role' => 'owner']);
        $this->actingAs($this->user)->withSession(['current_org_id' => $second->id]);
        $home = $this->get('/')->inertiaProps('home');
        $this->assertSame([], $home['recent']);
        $this->assertSame([], $home['contacts']['all']);
        $this->assertSame([], $this->contactNames('?view=recent'));
    }

    public function test_contact_views_filters_and_sorting(): void
    {
        $company = $this->make(Company::class, ['name' => 'Zeta']);
        $ann = $this->make(Contact::class, ['name' => 'ann', 'is_lead' => false, 'lead_status' => 'customer', 'company_id' => $company->id, 'created_at' => now()->subMonths(2)]);
        $ben = $this->make(Contact::class, ['name' => 'Ben', 'is_lead' => false, 'lead_status' => 'new', 'owner_id' => $this->user->id, 'portal_enabled' => true, 'portal_password' => 'x']);
        $this->make(Contact::class, ['name' => 'Lead', 'is_lead' => true, 'lead_status' => 'new']);

        $this->assertSame(['Ben', 'ann'], $this->contactNames());
        $this->assertSame(['ann', 'Ben'], $this->contactNames('?sort=name'));
        $this->assertSame(['ann', 'Ben'], $this->contactNames('?sort=company&dir=desc'));
        foreach (['phone', 'email', 'owner'] as $column) {
            $this->assertCount(2, $this->contactNames("?sort={$column}&dir=desc"));
        }
        $this->assertSame(['Ben', 'ann'], $this->contactNames('?sort=id;drop&view=nope'));
        $this->assertSame(['Ben'], $this->contactNames('?view=mine'));
        $this->assertSame(['ann'], $this->contactNames('?view=customers'));
        $this->assertSame(['Ben'], $this->contactNames('?view=new_this_month'));
        $this->assertSame(['Ben'], $this->contactNames('?portal=active'));
        $this->assertSame(['ann'], $this->contactNames('?portal=inactive'));
        $this->assertSame(['ann'], $this->contactNames('?search=zeta'));

        $this->get("/contacts/{$ben->id}");
        $this->travel(1)->minutes();
        $this->get("/contacts/{$ann->id}");
        $this->assertSame(['ann', 'Ben'], $this->contactNames('?view=recent'));
        $this->assertSame(['Ben'], $this->contactNames('?view=recent&search=ben'));
    }

    public function test_editing_a_lead_saves_company_source_and_value(): void
    {
        $lead = $this->make(Contact::class, ['name' => 'Tom Short', 'is_lead' => true, 'lead_status' => 'new', 'source' => 'manual']);

        $this->put('/contacts/'.$lead->id, [
            'name' => 'Tom Short',
            'company_name' => 'Acme Inc.',
            'source' => 'referral',
            'estimated_value' => 1200.5,
        ])->assertSessionHasNoErrors();

        $lead->refresh();
        $this->assertSame('Acme Inc.', $lead->company_name);
        $this->assertSame('referral', $lead->source);
        $this->assertSame('1200.50', $lead->estimated_value);
        $this->assertTrue($lead->is_lead);

        // A form without these fields leaves them alone.
        $this->put('/contacts/'.$lead->id, ['name' => 'Tom Long'])->assertSessionHasNoErrors();
        $this->assertSame('Acme Inc.', $lead->fresh()->company_name);
    }

    public function test_salutation_and_website_are_saved_checked_and_exported(): void
    {
        foreach (['/leads', '/contacts'] as $url) {
            $data = ['name' => 'Tom '.$url, 'salutation' => 'Dr.', 'website' => 'acme.example'];
            $this->post($url, $data)->assertSessionHasNoErrors();
            $person = Contact::withoutGlobalScopes()->where('name', 'Tom '.$url)->sole();
            $this->assertSame(['Dr.', 'acme.example'], [$person->salutation, $person->website]);

            foreach (['javascript:alert(1.2)', 'nodots', 'two words.example'] as $bad) {
                $this->post($url, ['website' => $bad] + $data)->assertSessionHasErrors('website');
            }

            $this->put('/contacts/'.$person->id, ['name' => $person->name, 'website' => 'https://acme.example/a?b=1'])->assertSessionHasNoErrors();
            $this->assertSame(['Dr.', 'https://acme.example/a?b=1'], [$person->fresh()->salutation, $person->fresh()->website]);
            $this->assertStringContainsString('Dr.,https://acme.example/a?b=1', $this->get($url.'/export.csv')->assertOk()->streamedContent());
        }
    }

    public function test_csv_import_keeps_salutation_and_website_and_refuses_unsafe_links(): void
    {
        $csv = "name,email,salutation,website\nAnn Lee,ann@acme.example,Dr.,acme.example\nBad Link,bad@acme.example,,javascript:alert(1.2)\n";

        foreach (['leads', 'contacts'] as $type) {
            $file = \Illuminate\Http\UploadedFile::fake()->createWithContent($type.'.csv', str_replace('acme.example,', $type.'.example,', $csv));
            $this->postJson('/import/'.$type, ['file' => $file, 'duplicate_mode' => 'skip'])
                ->assertOk()->assertJsonPath('imported', 1)->assertJsonCount(1, 'errors');
            $ann = Contact::withoutGlobalScopes()->where('email', 'ann@'.$type.'.example')->sole();
            $this->assertSame(['Dr.', 'acme.example'], [$ann->salutation, $ann->website]);
        }
    }
}

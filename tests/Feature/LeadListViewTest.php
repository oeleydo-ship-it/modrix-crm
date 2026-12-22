<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Organization;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class LeadListViewTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $user = User::factory()->create();
        $org = Organization::create(['name' => 'Acme', 'slug' => 'acme', 'plan' => 'pro']);
        $user->organizations()->attach($org->id, ['role' => 'owner']);
        $company = Company::withoutGlobalScopes()->create(['org_id' => $org->id, 'name' => 'Zed Inc', 'state' => 'Texas']);

        foreach ([
            ['bella', 'new', null, 'Acorn', '2026-01-01'],
            ['Adam', 'contacted', $company->id, null, '2026-01-03'],
            ['Carl', 'churned', null, 'Birch', '2026-01-02'],
        ] as [$name, $status, $companyId, $companyName, $created]) {
            Contact::withoutGlobalScopes()->forceCreate([
                'org_id' => $org->id, 'name' => $name, 'lead_status' => $status, 'is_lead' => true,
                'company_id' => $companyId, 'company_name' => $companyName, 'created_at' => $created,
            ]);
        }
        TenantContext::clear();
        $this->actingAs($user)->withSession(['current_org_id' => $org->id]);
    }

    /** @return list<string> */
    private function names(string $query = ''): array
    {
        return array_column($this->get('/leads'.$query)->assertOk()->inertiaProps('leads.data'), 'name');
    }

    public function test_list_opens_on_open_leads_sorted_by_name(): void
    {
        $this->assertSame(['Adam', 'bella'], $this->names());
        $this->assertSame(['Adam', 'bella', 'Carl'], $this->names('?view=all'));
    }

    public function test_asking_for_disqualified_leads_shows_them(): void
    {
        $this->assertSame(['Carl'], $this->names('?lead_status=churned'));
    }

    public function test_columns_sort_both_ways_and_unknown_values_are_ignored(): void
    {
        $this->assertSame(['bella', 'Carl', 'Adam'], $this->names('?view=all&sort=company'));
        $this->assertSame(['Adam', 'Carl', 'bella'], $this->names('?view=all&sort=created_at&dir=desc'));
        foreach (['state', 'phone', 'email', 'lead_status', 'owner'] as $column) {
            $this->assertCount(3, $this->names("?view=all&sort={$column}&dir=desc"));
        }
        $this->assertSame(['Adam', 'bella'], $this->names('?sort=id;drop&dir=sideways'));
    }
}

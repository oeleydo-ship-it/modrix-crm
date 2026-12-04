<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class LeadAndContactFeaturesTest extends TestCase
{
    use RefreshDatabase;

    private function createOrgMember(): array
    {
        $user = User::factory()->create();
        $org = Organization::create([
            'name' => 'CRM Test Org',
            'slug' => 'crm-test-org',
            'owner_id' => $user->id,
        ]);
        $org->users()->attach($user->id, ['role' => 'owner']);
        $user->update(['current_org_id' => $org->id]);

        return [$user, $org];
    }

    public function test_lead_stage_update_quick_activity_bulk_actions_and_csv_export(): void
    {
        [$user, $org] = $this->createOrgMember();

        $lead1 = Contact::create([
            'org_id' => $org->id,
            'name' => 'Lead One',
            'email' => 'lead1@example.com',
            'is_lead' => true,
            'lead_status' => 'new',
            'estimated_value' => 15000,
        ]);

        $lead2 = Contact::create([
            'org_id' => $org->id,
            'name' => 'Lead Two',
            'email' => 'lead2@example.com',
            'is_lead' => true,
            'lead_status' => 'new',
            'estimated_value' => 22000,
        ]);

        // Quick activity logs activity & advances new -> contacted
        $this->actingAs($user)
            ->post("/leads/{$lead1->id}/quick-activity", [
                'type' => 'call',
                'subject' => 'Discovery call',
                'body' => 'Interested in enterprise plan',
                'advance_to_contacted' => true,
            ])
            ->assertRedirect();

        $this->assertEquals('contacted', $lead1->fresh()->lead_status);
        $this->assertNotNull($lead1->fresh()->last_contacted_at);
        $this->assertDatabaseHas('activities', [
            'org_id' => $org->id,
            'contact_id' => $lead1->id,
            'type' => 'call',
            'subject' => 'Discovery call',
        ]);

        // Quick stage update
        $this->actingAs($user)
            ->patch("/leads/{$lead1->id}/stage", ['lead_status' => 'qualified'])
            ->assertRedirect();
        $this->assertEquals('qualified', $lead1->fresh()->lead_status);

        // Bulk stage & assign owner
        $this->actingAs($user)
            ->post('/leads/bulk-action', [
                'ids' => [$lead1->id, $lead2->id],
                'action' => 'assign_owner',
                'owner_id' => $user->id,
            ])
            ->assertRedirect();

        $this->assertEquals($user->id, $lead1->fresh()->owner_id);
        $this->assertEquals($user->id, $lead2->fresh()->owner_id);

        // CSV Export
        $this->actingAs($user)
            ->get('/leads/export.csv')
            ->assertOk()
            ->assertHeader('content-type', 'text/csv; charset=UTF-8');
    }

    public function test_contact_bulk_actions_and_portal_access_restricted_to_customers(): void
    {
        [$user, $org] = $this->createOrgMember();

        $company = Company::create([
            'org_id' => $org->id,
            'name' => 'Northstar Corp',
        ]);

        $lead = Contact::create([
            'org_id' => $org->id,
            'name' => 'Still A Lead',
            'email' => 'still.lead@example.com',
            'is_lead' => true,
            'lead_status' => 'contacted',
        ]);

        $customer = Contact::create([
            'org_id' => $org->id,
            'name' => 'Confirmed Customer',
            'email' => 'customer@example.com',
            'is_lead' => false,
            'lead_status' => 'customer',
        ]);

        // Lead cannot be granted portal access
        $this->actingAs($user)
            ->post("/contacts/{$lead->id}/portal-access", [
                'portal_enabled' => true,
                'portal_password' => 'secret123',
            ])
            ->assertSessionHasErrors('portal_enabled');

        // Customer CAN be granted portal access
        $this->actingAs($user)
            ->post("/contacts/{$customer->id}/portal-access", [
                'portal_enabled' => true,
                'portal_password' => 'secret123',
            ])
            ->assertRedirect()
            ->assertSessionHasNoErrors();

        $this->assertTrue((bool) $customer->fresh()->portal_enabled);

        // Bulk link company
        $this->actingAs($user)
            ->post('/contacts/bulk-action', [
                'ids' => [$customer->id],
                'action' => 'assign_company',
                'company_id' => $company->id,
            ])
            ->assertRedirect();

        $this->assertEquals($company->id, $customer->fresh()->company_id);
    }
}

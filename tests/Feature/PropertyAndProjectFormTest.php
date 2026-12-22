<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\Organization;
use App\Models\Project;
use App\Models\Property;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PropertyAndProjectFormTest extends TestCase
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

    public function test_property_is_created_with_photo_and_edited_without_losing_other_terms(): void
    {
        Storage::fake('public');
        $base = ['name' => 'Marina 1402', 'property_type' => 'residential', 'status' => 'available'];

        $this->post('/properties', $base + [
            'listing_type' => 'both', 'is_for_sale' => true, 'is_for_rent' => true, 'is_for_lease' => false,
            'asking_price' => '500000', 'monthly_rent' => '2500', 'amenities' => ['Gym'],
            'photo' => UploadedFile::fake()->image('a.png'),
        ])->assertSessionHasNoErrors()->assertSessionMissing('error');

        $property = Property::withoutGlobalScopes()->sole();
        $this->assertNotEmpty($property->code);
        $this->assertSame(['Gym'], $property->amenities);
        Storage::disk('public')->assertExists($property->photo_path);

        // The form leaves out terms that are not on show, and sends empty ones for a listing that was switched off.
        $this->put('/properties/'.$property->id, $base + [
            'listing_type' => 'lease', 'is_for_sale' => false, 'is_for_rent' => true, 'is_for_lease' => false,
            'asking_price' => null, 'sale_status' => 'not_listed', 'amenities' => [],
        ])->assertSessionHasNoErrors();

        $property->refresh();
        $this->assertNull($property->asking_price);
        $this->assertEquals(2500, $property->monthly_rent);
        $this->assertFalse((bool) $property->is_for_sale);
        $this->assertSame([], $property->amenities);
        $this->assertNotEmpty($property->photo_path);
    }

    public function test_property_reports_the_field_that_was_refused(): void
    {
        $this->post('/properties', [
            'name' => 'A', 'property_type' => 'residential', 'status' => 'available', 'listing_type' => 'sale',
            'permit_number' => str_repeat('x', 101),
        ])->assertSessionHasErrors('permit_number');
        $this->assertSame(0, Property::withoutGlobalScopes()->count());
    }

    public function test_project_is_created_and_edited_with_empty_links(): void
    {
        $company = Company::withoutGlobalScopes()->forceCreate(['org_id' => $this->org->id, 'name' => 'Zed Co']);
        $form = [
            'name' => 'Rollout', 'description' => '', 'status' => 'planning', 'priority' => 'high',
            'company_id' => (string) $company->id, 'deal_id' => '', 'owner_id' => (string) $this->user->id,
            'budget' => 1200.5, 'start_date' => '2026-12-22', 'due_date' => '',
        ];
        $this->post('/projects', $form)->assertSessionHasNoErrors()->assertSessionMissing('error');

        $project = Project::withoutGlobalScopes()->sole();
        $this->assertSame([$company->id, null, 'high'], [$project->company_id, $project->deal_id, $project->priority]);
        $this->assertEquals(1200.5, $project->budget);

        $this->put('/projects/'.$project->id, ['company_id' => '', 'name' => 'Rollout 2'] + $form)->assertSessionHasNoErrors();
        $project->refresh();
        $this->assertSame(['Rollout 2', null, null], [$project->name, $project->company_id, $project->due_date]);
    }
}

<?php

namespace Tests\Feature;

use App\Models\Organization;
use App\Models\Project;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ProjectNumberTest extends TestCase
{
    use RefreshDatabase;

    public function test_projects_receive_sequential_per_organization_numbers(): void
    {
        $orgA = Organization::create([
            'name' => 'Alpha Org',
            'slug' => 'alpha-org',
            'plan' => 'growth',
            'seats_limit' => 10,
            'ai_credits_used' => 0,
            'ai_credits_limit' => 1000,
        ]);

        $orgB = Organization::create([
            'name' => 'Beta Org',
            'slug' => 'beta-org',
            'plan' => 'growth',
            'seats_limit' => 10,
            'ai_credits_used' => 0,
            'ai_credits_limit' => 1000,
        ]);

        $p1 = Project::create(['org_id' => $orgA->id, 'name' => 'Website Redesign']);
        $p2 = Project::create(['org_id' => $orgA->id, 'name' => 'CRM Rollout']);
        $p3 = Project::create(['org_id' => $orgB->id, 'name' => 'Beta Launch']);

        $this->assertSame('PRJ-0001', $p1->number);
        $this->assertSame('PRJ-0002', $p2->number);
        $this->assertSame('PRJ-0001', $p3->number);
    }

    public function test_authenticated_user_can_create_and_search_project_by_number(): void
    {
        $user = User::factory()->create();
        $org = Organization::create([
            'name' => 'Delivery Org',
            'slug' => 'delivery-org',
            'plan' => 'growth',
            'seats_limit' => 10,
            'ai_credits_used' => 0,
            'ai_credits_limit' => 1000,
        ]);
        $org->users()->attach($user->id, ['role' => 'owner']);

        $response = $this->actingAs($user)
            ->withSession(['current_org_id' => $org->id])
            ->post('/projects', [
                'name' => 'Enterprise Migration',
                'status' => 'active',
                'priority' => 'high',
            ]);

        $response->assertRedirect();

        $project = Project::withoutGlobalScopes()
            ->where('org_id', $org->id)
            ->where('name', 'Enterprise Migration')
            ->firstOrFail();

        $this->assertSame('PRJ-0001', $project->number);

        $indexResponse = $this->actingAs($user)
            ->withSession(['current_org_id' => $org->id])
            ->get('/projects?search=PRJ-0001');

        $indexResponse->assertOk();
        $indexResponse->assertSee('PRJ-0001');
        $indexResponse->assertSee('Enterprise Migration');
    }
}

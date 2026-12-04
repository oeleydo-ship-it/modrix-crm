<?php

namespace Tests\Feature;

use App\Models\Automation;
use App\Models\ContactList;
use App\Models\EmailCampaign;
use App\Models\EmailTemplate;
use App\Models\Organization;
use App\Models\Segment;
use App\Models\Sequence;
use App\Models\SequenceStep;
use App\Models\User;
use App\Services\WorkspaceStarterTemplateService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class WorkspaceStarterTemplatesTest extends TestCase
{
    use RefreshDatabase;

    public function test_newly_registered_workspace_user_receives_ready_made_starter_templates(): void
    {
        Notification::fake();

        $response = $this->post('/register', [
            'name' => 'Jane Founder',
            'email' => 'jane@starter-workspace.test',
            'password' => 'SecurePass123!',
            'password_confirmation' => 'SecurePass123!',
            'organization_name' => 'Starter Growth Co',
        ]);

        $response->assertRedirect();

        $user = User::where('email', 'jane@starter-workspace.test')->firstOrFail();
        $organization = Organization::where('name', 'Starter Growth Co')->firstOrFail();

        $this->assertStarterTemplatesExistForOrg($organization->id);
        $this->assertTrue(
            EmailTemplate::withoutGlobalScopes()
                ->where('org_id', $organization->id)
                ->where('created_by', $user->id)
                ->exists()
        );
    }

    public function test_creating_additional_workspace_seeds_ready_made_starter_templates(): void
    {
        $user = User::factory()->create();

        $response = $this->actingAs($user)->post('/organizations', [
            'name' => 'Second Venture Lab',
        ]);

        $response->assertRedirect();

        $organization = Organization::where('name', 'Second Venture Lab')->firstOrFail();

        $this->assertStarterTemplatesExistForOrg($organization->id);
    }

    public function test_starter_template_seeding_is_idempotent_for_an_organization(): void
    {
        $user = User::factory()->create();
        $organization = Organization::create([
            'name' => 'Idempotent Workspace',
            'slug' => 'idempotent-workspace',
            'plan' => 'starter',
            'seats_limit' => 5,
            'ai_credits_used' => 0,
            'ai_credits_limit' => 500,
        ]);

        $service = app(WorkspaceStarterTemplateService::class);
        $service->seedForOrganization($organization, $user);
        $service->seedForOrganization($organization, $user);

        $this->assertStarterTemplatesExistForOrg($organization->id);
    }

    private function assertStarterTemplatesExistForOrg(int $orgId): void
    {
        $this->assertSame(4, EmailTemplate::withoutGlobalScopes()->where('org_id', $orgId)->count());
        $this->assertSame(2, ContactList::withoutGlobalScopes()->where('org_id', $orgId)->count());
        $this->assertSame(2, EmailCampaign::withoutGlobalScopes()->where('org_id', $orgId)->count());
        $this->assertSame(3, Automation::withoutGlobalScopes()->where('org_id', $orgId)->count());
        $this->assertSame(4, Segment::withoutGlobalScopes()->where('org_id', $orgId)->count());
        $this->assertSame(2, Sequence::withoutGlobalScopes()->where('org_id', $orgId)->count());
        $this->assertSame(5, SequenceStep::withoutGlobalScopes()->where('org_id', $orgId)->count());
    }
}

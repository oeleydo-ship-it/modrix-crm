<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\Organization;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

class NoWorkspaceAccessTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        TenantContext::clear();

        $org = Organization::create(['name' => 'Other Co', 'slug' => 'other-co']);
        Company::create(['org_id' => $org->id, 'name' => 'Secret Customer']);
    }

    public function test_every_workspace_page_sends_a_user_without_a_workspace_away(): void
    {
        foreach ([true, false] as $isSuperAdmin) {
            $user = User::factory()->create(['is_superadmin' => $isSuperAdmin]);
            $checked = 0;

            foreach (Route::getRoutes() as $route) {
                if (! in_array('GET', $route->methods(), true)
                    || str_contains($route->uri(), '{')
                    || ! in_array('org', $route->gatherMiddleware(), true)) {
                    continue;
                }

                $response = $this->actingAs($user)->get('/'.ltrim($route->uri(), '/'));
                $this->assertTrue($response->isRedirect(route('workspace.none')), "/{$route->uri()} did not redirect.");
                $checked++;
            }

            $this->assertGreaterThan(50, $checked);
        }
    }

    public function test_search_and_writes_are_refused_without_a_workspace(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)->getJson('/search?q=Secret')->assertForbidden()->assertDontSee('Secret Customer');
        $this->actingAs($user)->post('/companies', ['name' => 'Orphan'])->assertForbidden();
        $this->assertDatabaseMissing('companies', ['name' => 'Orphan']);
    }

    public function test_user_can_create_a_workspace_from_the_no_workspace_page(): void
    {
        $user = User::factory()->create(['is_superadmin' => true]);

        $this->actingAs($user)->get('/no-workspace')->assertOk()
            ->assertInertia(fn ($page) => $page->component('NoWorkspace')->where('isSuperAdmin', true));
        $this->actingAs($user)->post('/organizations', ['name' => 'My Co'])->assertRedirect('/onboarding');
        $this->actingAs($user)->get('/contacts')->assertOk();
        $this->actingAs($user)->get('/no-workspace')->assertRedirect('/');
    }

    public function test_super_admin_without_a_workspace_lands_in_the_console(): void
    {
        User::factory()->create(['email' => 'root@example.com', 'is_superadmin' => true]);

        $this->post('/login', ['email' => 'root@example.com', 'password' => 'password'])->assertRedirect('/superadmin');
    }
}

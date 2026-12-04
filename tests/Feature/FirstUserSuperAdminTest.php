<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class FirstUserSuperAdminTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        config(['app.demo_mode' => false]);
    }

    private function register(string $email): void
    {
        $this->post('/register', [
            'name' => 'Owner '.$email,
            'email' => $email,
            'password' => 'secret-pass-123',
            'password_confirmation' => 'secret-pass-123',
            'organization_name' => 'Workspace '.$email,
        ])->assertRedirect();
    }

    public function test_seeder_without_demo_mode_creates_no_users(): void
    {
        $this->seed();

        $this->assertSame(0, User::count());
    }

    public function test_fresh_install_sends_login_to_register(): void
    {
        $this->get('/login')->assertRedirect('/register');

        $this->get('/register')->assertInertia(fn (Assert $page) => $page
            ->component('Auth/Register')
            ->where('isFirstUser', true));
    }

    public function test_first_registrant_becomes_superadmin_and_later_ones_do_not(): void
    {
        $this->register('first@example.com');
        $this->assertTrue((bool) User::where('email', 'first@example.com')->value('is_superadmin'));

        auth()->logout();

        $this->get('/login')->assertInertia(fn (Assert $page) => $page
            ->component('Auth/Login')
            ->where('demoLoginEnabled', false));

        $this->register('second@example.com');
        $this->assertFalse((bool) User::where('email', 'second@example.com')->value('is_superadmin'));
    }

    public function test_dashboard_loads_after_registering(): void
    {
        $this->register('first@example.com');
        $user = User::where('email', 'first@example.com')->firstOrFail();
        $user->forceFill(['email_verified_at' => now()])->save();

        $this->actingAs($user->fresh())->get('/')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('Dashboard')
            ->where('twoFactorEnabled', false));
    }

    public function test_demo_login_is_disabled_outside_demo_mode(): void
    {
        $this->post('/login/demo')->assertNotFound();
    }
}

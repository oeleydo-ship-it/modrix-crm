<?php

namespace Tests\Feature;

use App\Models\Organization;
use App\Models\PlatformSetting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

class InstallerTest extends TestCase
{
    use RefreshDatabase;

    private string $tempLockFile;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tempLockFile = storage_path('framework/testing/installed_test.lock');
        if (File::exists($this->tempLockFile)) {
            File::delete($this->tempLockFile);
        }

        config([
            'installer.enabled' => true,
            'installer.force_in_tests' => true,
            'installer.auto_migrate' => true,
            'installer.lock_file' => $this->tempLockFile,
        ]);
    }

    protected function tearDown(): void
    {
        if (File::exists($this->tempLockFile)) {
            File::delete($this->tempLockFile);
        }

        parent::tearDown();
    }

    public function test_first_visit_with_migrated_database_redirects_to_superadmin_setup(): void
    {
        // Simulates Ploi / Forge auto-deploy where DB is configured & migrated,
        // and no Super Admin exists yet.
        $response = $this->get('/');

        $response->assertRedirect(route('installer.superadmin'));

        $loginResponse = $this->get('/login');
        $loginResponse->assertRedirect(route('installer.superadmin'));
    }

    public function test_requirements_and_database_pages_render_before_install(): void
    {
        $this->get(route('installer.index', ['review' => 1]))
            ->assertOk()
            ->assertSee('Welcome to ModrixCRM Setup')
            ->assertSee('PHP Version');

        $this->get(route('installer.database'))
            ->assertOk()
            ->assertSee('Environment & Database Configuration');

        $this->get(route('installer.superadmin'))
            ->assertOk()
            ->assertSee('Create Your Super Admin Account');
    }

    public function test_database_connection_test_endpoint_validates_sqlite_and_rejects_bad_mysql(): void
    {
        $ok = $this->postJson(route('installer.test-database'), [
            'db_connection' => 'sqlite',
            'db_database' => ':memory:',
        ]);

        $ok->assertOk()->assertJson(['ok' => true]);

        $fail = $this->postJson(route('installer.test-database'), [
            'db_connection' => 'mysql',
            'db_host' => '127.0.0.1',
            'db_port' => '1',
            'db_database' => 'nonexistent_db',
            'db_username' => 'nobody',
            'db_password' => 'wrong',
        ]);

        $fail->assertStatus(422)->assertJson(['ok' => false]);
    }

    public function test_superadmin_setup_creates_account_workspace_settings_and_locks_installer(): void
    {
        $response = $this->post(route('installer.superadmin.store'), [
            'name' => 'Jane Founder',
            'email' => 'jane@example.com',
            'password' => 'SuperSecret123!',
            'password_confirmation' => 'SuperSecret123!',
            'platform_name' => 'Acme CRM Cloud',
            'base_domain' => 'acmecrm.example.com',
            'support_email' => 'support@acmecrm.example.com',
            'workspace_name' => 'Acme HQ',
        ]);

        $response->assertRedirect('/superadmin');
        $this->assertAuthenticated();

        $user = User::query()->where('email', 'jane@example.com')->first();
        $this->assertNotNull($user);
        $this->assertTrue($user->isSuperAdmin());
        $this->assertSame('active', $user->status);

        $org = Organization::query()->where('name', 'Acme HQ')->first();
        $this->assertNotNull($org);
        $this->assertTrue($user->organizations()->where('organizations.id', $org->id)->exists());

        $this->assertSame('Acme CRM Cloud', PlatformSetting::getValue('general.platform_name'));
        $this->assertSame('acmecrm.example.com', PlatformSetting::getValue('general.base_domain'));
        $this->assertTrue(File::exists($this->tempLockFile));

        // Once installed, installer routes are locked down
        $this->get(route('installer.index'))->assertRedirect('/login');
        $this->get(route('installer.superadmin'))->assertRedirect('/login');
        $this->post(route('installer.superadmin.store'), [
            'name' => 'Attacker',
            'email' => 'attacker@example.com',
            'password' => 'River-Stone-42',
            'password_confirmation' => 'River-Stone-42',
        ])->assertNotFound();
    }

    public function test_modrix_deploy_command_prepares_first_visit_superadmin_setup(): void
    {
        $this->artisan('modrix:deploy', ['--no-optimize' => true])
            ->expectsOutputToContain('First-visit Super Admin setup is ready')
            ->assertExitCode(0);

        $this->assertFalse(File::exists($this->tempLockFile));
        $this->assertFalse(User::query()->where('is_superadmin', true)->exists());
        $this->assertTrue(PlatformSetting::query()->where('key', 'general.platform_name')->exists());
    }

    public function test_modrix_deploy_command_supports_headless_superadmin_provisioning(): void
    {
        $this->artisan('modrix:deploy', [
            '--no-optimize' => true,
            '--superadmin-name' => 'CI Admin',
            '--superadmin-email' => 'ci@example.com',
            '--superadmin-password' => 'StrongPass123!',
            '--workspace-name' => 'CI Workspace',
        ])->assertExitCode(0);

        $this->assertTrue(File::exists($this->tempLockFile));
        $this->assertTrue(
            User::query()->where('email', 'ci@example.com')->where('is_superadmin', true)->exists()
        );
    }
}

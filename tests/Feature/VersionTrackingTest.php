<?php

namespace Tests\Feature;

use App\Models\AppVersion;
use App\Models\User;
use App\Services\VersionService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class VersionTrackingTest extends TestCase
{
    use RefreshDatabase;

    private User $superAdmin;

    private string $manifest;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();

        $this->superAdmin = User::factory()->create(['is_superadmin' => true]);
        $this->manifest = tempnam(sys_get_temp_dir(), 'modrix-version');
        $this->fakeRelease((string) json_decode((string) file_get_contents(base_path('version.json')), true)['version']);
    }

    protected function tearDown(): void
    {
        @unlink($this->manifest);
        parent::tearDown();
    }

    /** Pretend the files on disk are this release. */
    private function fakeRelease(string $version): void
    {
        file_put_contents($this->manifest, json_encode(['version' => $version, 'released_at' => '2027-01-15']));
        $this->app->instance(VersionService::class, (new VersionService)->useManifest($this->manifest));
    }

    public function test_migrating_a_fresh_database_records_the_installed_version(): void
    {
        $row = AppVersion::query()->sole();

        $this->assertSame(json_decode((string) file_get_contents(base_path('version.json')), true)['version'], $row->version);
        $this->assertSame(AppVersion::TYPE_INSTALL, $row->type);
        $this->assertFalse(app(VersionService::class)->isUpdatePending());
    }

    public function test_uploading_a_newer_release_marks_an_update_as_pending(): void
    {
        $installed = app(VersionService::class)->installedVersion();
        $this->fakeRelease('9.1.0');

        $versions = app(VersionService::class);
        $this->assertSame('9.1.0', $versions->codeVersion());
        $this->assertSame($installed, $versions->installedVersion());
        $this->assertTrue($versions->isUpdatePending());
    }

    public function test_super_admin_applies_the_update_and_it_is_recorded(): void
    {
        $from = app(VersionService::class)->installedVersion();
        $this->fakeRelease('9.1.0');

        $this->actingAs($this->superAdmin)
            ->post('/superadmin/system/update')
            ->assertRedirect()
            ->assertSessionHas('success');

        $latest = AppVersion::query()->latest('id')->firstOrFail();
        $this->assertSame('9.1.0', $latest->version);
        $this->assertSame($from, $latest->previous_version);
        $this->assertSame(AppVersion::TYPE_UPDATE, $latest->type);
        $this->assertSame($this->superAdmin->id, $latest->applied_by);
        $this->assertSame('web', $latest->source);
        $this->assertFalse(app(VersionService::class)->isUpdatePending());

        // Running it again changes nothing.
        $this->actingAs($this->superAdmin)->post('/superadmin/system/update')->assertRedirect();
        $this->assertSame(2, AppVersion::query()->count());
    }

    public function test_update_command_applies_a_pending_release(): void
    {
        $this->fakeRelease('9.2.0');

        $this->artisan('modrix:update')->assertSuccessful();

        $this->assertSame('9.2.0', app(VersionService::class)->installedVersion());
        $this->assertSame('cli', AppVersion::query()->latest('id')->value('source'));

        $this->artisan('modrix:update')->expectsOutputToContain('already up to date')->assertSuccessful();
    }

    public function test_system_page_shows_versions_history_and_pending_state(): void
    {
        $this->fakeRelease('9.1.0');

        $this->actingAs($this->superAdmin)
            ->get('/superadmin/system')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('SuperAdmin/System')
                ->where('version.code', '9.1.0')
                ->where('version.update_pending', true)
                ->where('updateCheck.configured', false)
                ->has('history', 1)
                ->where('appVersion.update_pending', true)
            );
    }

    public function test_non_super_admins_cannot_view_or_apply_updates(): void
    {
        $user = User::factory()->create(['is_superadmin' => false]);
        $this->fakeRelease('9.1.0');

        $this->actingAs($user)->get('/superadmin/system')->assertForbidden();
        $this->actingAs($user)->post('/superadmin/system/update')->assertForbidden();
        $this->assertSame(1, AppVersion::query()->count());
    }

    public function test_update_feed_reports_a_newer_release(): void
    {
        config(['app.update_feed_url' => 'https://updates.example.test/modrixcrm.json']);
        Http::fake(['updates.example.test/*' => Http::response([
            'version' => '9.5.0',
            'released_at' => '2027-02-01',
            'notes' => ['Faster dashboard', '', 42],
            'download_url' => 'https://example.test/download',
        ])]);

        $feed = app(VersionService::class)->checkForUpdates(true);

        $this->assertTrue($feed['ok']);
        $this->assertSame('9.5.0', $feed['latest']);
        $this->assertTrue($feed['is_newer']);
        $this->assertSame(['Faster dashboard'], $feed['notes']);
        $this->assertSame('https://example.test/download', $feed['download_url']);
    }

    public function test_update_feed_rejects_invalid_payloads_and_unsafe_links(): void
    {
        config(['app.update_feed_url' => 'https://updates.example.test/feed.json']);
        Http::fake(['updates.example.test/*' => Http::sequence()
            ->push(['version' => 'latest!'])
            ->push(['version' => '9.9.9', 'download_url' => 'javascript:alert(1)'])]);

        $feed = app(VersionService::class)->checkForUpdates(true);
        $this->assertFalse($feed['ok']);
        $this->assertFalse($feed['is_newer']);
        $this->assertNotNull($feed['error']);

        $feed = app(VersionService::class)->checkForUpdates(true);
        $this->assertTrue($feed['ok']);
        $this->assertNull($feed['download_url']);
    }

    public function test_version_command_reports_versions(): void
    {
        $this->artisan('modrix:version')
            ->expectsOutputToContain('Installed version')
            ->assertSuccessful();
    }
}

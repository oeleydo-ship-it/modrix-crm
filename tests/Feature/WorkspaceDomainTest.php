<?php

namespace Tests\Feature;

use App\Models\Organization;
use App\Models\PlatformSetting;
use App\Models\User;
use App\Models\WorkspaceDomain;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class WorkspaceDomainTest extends TestCase
{
    use RefreshDatabase;

    private Organization $acme;

    private Organization $starter;

    private User $owner;

    private User $admin;

    private User $member;

    private User $viewer;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed();
        TenantContext::clear();

        $this->acme = Organization::where('slug', 'acme-corp')->firstOrFail();
        $this->starter = Organization::where('slug', 'starter-labs')->firstOrFail();
        $this->owner = User::where('email', 'alex@modrixcrm.io')->firstOrFail();
        $this->admin = User::where('email', 'maya@modrixcrm.io')->firstOrFail();
        $this->member = User::where('email', 'liam@modrixcrm.io')->firstOrFail();
        $this->viewer = User::where('email', 'noah@modrixcrm.io')->firstOrFail();
    }

    protected function tearDown(): void
    {
        TenantContext::clear();
        parent::tearDown();
    }

    public function test_subdomain_availability_check_rejects_reserved_invalid_and_duplicates_and_accepts_valid(): void
    {
        $this->starter->update(['subdomain' => 'starter']);

        $acting = $this->actingAs($this->admin)
            ->withSession(['current_org_id' => $this->acme->id]);

        // Reserved words
        foreach (['www', 'api', 'admin', 'superadmin'] as $reserved) {
            $acting->getJson("/settings/domains/check-subdomain?subdomain={$reserved}")
                ->assertOk()
                ->assertJson([
                    'available' => false,
                    'subdomain' => $reserved,
                ]);
        }

        // Invalid format (too short / invalid chars)
        $acting->getJson('/settings/domains/check-subdomain?subdomain=ab')
            ->assertOk()
            ->assertJson(['available' => false]);

        // Duplicate claimed by another org
        $acting->getJson('/settings/domains/check-subdomain?subdomain=starter')
            ->assertOk()
            ->assertJson([
                'available' => false,
                'subdomain' => 'starter',
                'full_domain' => 'starter.modrixcrm.io',
            ]);

        // Valid available slug
        $acting->getJson('/settings/domains/check-subdomain?subdomain=acme-hq')
            ->assertOk()
            ->assertJson([
                'available' => true,
                'subdomain' => 'acme-hq',
                'full_domain' => 'acme-hq.modrixcrm.io',
            ]);
    }

    public function test_workspace_admin_can_register_update_and_release_subdomain_in_sandbox_mode(): void
    {
        $acting = $this->actingAs($this->admin)
            ->withSession(['current_org_id' => $this->acme->id]);

        // Register
        $acting->post('/settings/domains/subdomain', ['subdomain' => 'acme-hq'])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertSame('acme-hq', $this->acme->fresh()->subdomain);
        $this->assertDatabaseHas('workspace_domains', [
            'org_id' => $this->acme->id,
            'type' => WorkspaceDomain::TYPE_SUBDOMAIN,
            'subdomain_label' => 'acme-hq',
            'domain' => 'acme-hq.modrixcrm.io',
            'status' => WorkspaceDomain::STATUS_ACTIVE,
            'ssl_status' => WorkspaceDomain::SSL_ACTIVE,
        ]);

        // Update to new subdomain
        $acting->post('/settings/domains/subdomain', ['subdomain' => 'acme-team'])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertSame('acme-team', $this->acme->fresh()->subdomain);
        $this->assertDatabaseMissing('workspace_domains', ['domain' => 'acme-hq.modrixcrm.io']);
        $this->assertDatabaseHas('workspace_domains', [
            'org_id' => $this->acme->id,
            'subdomain_label' => 'acme-team',
            'domain' => 'acme-team.modrixcrm.io',
        ]);

        // Release subdomain
        $acting->delete('/settings/domains/subdomain')
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertNull($this->acme->fresh()->subdomain);
        $this->assertDatabaseMissing('workspace_domains', [
            'org_id' => $this->acme->id,
            'type' => WorkspaceDomain::TYPE_SUBDOMAIN,
        ]);
    }

    public function test_workspace_admin_can_register_update_and_release_subdomain_in_live_mode_via_cloudflare_api(): void
    {
        PlatformSetting::setGroup(PlatformSetting::GROUP_CLOUDFLARE, [
            'enabled' => true,
            'mode' => 'live',
            'api_token' => 'cf_live_token_123',
            'zone_id' => 'zone_xyz',
            'base_domain' => 'modrixcrm.io',
            'cname_target' => 'cname.modrixcrm.io',
            'subdomain_ip' => '203.0.113.10',
            'proxied' => true,
        ]);

        Http::fake([
            'https://api.cloudflare.com/client/v4/zones/zone_xyz/dns_records?name=*' => Http::response([
                'success' => true,
                'result' => [],
            ], 200),
            'https://api.cloudflare.com/client/v4/zones/zone_xyz/dns_records' => Http::sequence()
                ->push(['success' => true, 'result' => ['id' => 'cf_rec_1']], 200)
                ->push(['success' => true, 'result' => ['id' => 'cf_rec_2']], 200),
            'https://api.cloudflare.com/client/v4/zones/zone_xyz/dns_records/cf_rec_1' => Http::response([
                'success' => true,
                'result' => ['id' => 'cf_rec_1'],
            ], 200),
            'https://api.cloudflare.com/client/v4/zones/zone_xyz/dns_records/cf_rec_2' => Http::response([
                'success' => true,
                'result' => ['id' => 'cf_rec_2'],
            ], 200),
        ]);

        $acting = $this->actingAs($this->admin)
            ->withSession(['current_org_id' => $this->acme->id]);

        // Register live subdomain
        $acting->post('/settings/domains/subdomain', ['subdomain' => 'acme-live'])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertDatabaseHas('workspace_domains', [
            'org_id' => $this->acme->id,
            'domain' => 'acme-live.modrixcrm.io',
            'cloudflare_record_id' => 'cf_rec_1',
            'status' => WorkspaceDomain::STATUS_ACTIVE,
        ]);

        // Update live subdomain (deletes cf_rec_1, creates cf_rec_2)
        $acting->post('/settings/domains/subdomain', ['subdomain' => 'acme-v2'])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertDatabaseHas('workspace_domains', [
            'org_id' => $this->acme->id,
            'domain' => 'acme-v2.modrixcrm.io',
            'cloudflare_record_id' => 'cf_rec_2',
        ]);

        // Release live subdomain (deletes cf_rec_2)
        $acting->delete('/settings/domains/subdomain')
            ->assertRedirect()
            ->assertSessionHas('success');

        Http::assertSent(fn ($req) => $req->method() === 'POST'
            && str_ends_with($req->url(), '/zones/zone_xyz/dns_records')
            && $req['name'] === 'acme-live.modrixcrm.io'
            && $req['type'] === 'A'
            && $req['content'] === '203.0.113.10');

        Http::assertSent(fn ($req) => $req->method() === 'DELETE'
            && str_ends_with($req->url(), '/zones/zone_xyz/dns_records/cf_rec_1'));

        Http::assertSent(fn ($req) => $req->method() === 'DELETE'
            && str_ends_with($req->url(), '/zones/zone_xyz/dns_records/cf_rec_2'));
    }

    public function test_custom_domain_lifecycle_in_sandbox_and_live_cloudflare_mode(): void
    {
        $acting = $this->actingAs($this->admin)
            ->withSession(['current_org_id' => $this->acme->id]);

        // Sandbox mode: add custom domain -> receives TXT + CNAME instructions
        $acting->post('/settings/domains/custom', ['domain' => 'https://crm.acme-custom.test/'])
            ->assertRedirect()
            ->assertSessionHas('success');

        $sandboxDomain = WorkspaceDomain::where('domain', 'crm.acme-custom.test')->firstOrFail();
        $this->assertSame($this->acme->id, $sandboxDomain->org_id);
        $this->assertSame(WorkspaceDomain::TYPE_CUSTOM_DOMAIN, $sandboxDomain->type);
        $this->assertSame(WorkspaceDomain::STATUS_PENDING_DNS, $sandboxDomain->status);
        $this->assertSame('cname.modrixcrm.io', $sandboxDomain->cname_target);
        $this->assertSame('_modrix-verify.crm.acme-custom.test', $sandboxDomain->txt_name);
        $this->assertNotEmpty($sandboxDomain->txt_value);

        // Verify without confirm_dns -> remains pending/verifying
        $acting->post("/settings/domains/{$sandboxDomain->id}/verify")
            ->assertRedirect()
            ->assertSessionHas('error');
        $this->assertSame(WorkspaceDomain::STATUS_VERIFYING, $sandboxDomain->fresh()->status);

        // Verify with confirm_dns=true -> becomes active + SSL active
        $acting->post("/settings/domains/{$sandboxDomain->id}/verify", ['confirm_dns' => true])
            ->assertRedirect()
            ->assertSessionHas('success');

        $sandboxDomain->refresh();
        $this->assertSame(WorkspaceDomain::STATUS_ACTIVE, $sandboxDomain->status);
        $this->assertSame(WorkspaceDomain::SSL_ACTIVE, $sandboxDomain->ssl_status);
        $this->assertTrue($sandboxDomain->is_primary);
        $this->assertSame('crm.acme-custom.test', $this->acme->fresh()->custom_domain);

        // Delete sandbox custom domain
        $acting->delete("/settings/domains/{$sandboxDomain->id}")
            ->assertRedirect()
            ->assertSessionHas('success');
        $this->assertDatabaseMissing('workspace_domains', ['id' => $sandboxDomain->id]);
        $this->assertNull($this->acme->fresh()->custom_domain);

        // Live Cloudflare Custom Hostnames mode
        PlatformSetting::setGroup(PlatformSetting::GROUP_CLOUDFLARE, [
            'enabled' => true,
            'mode' => 'live',
            'api_token' => 'cf_live_token_123',
            'zone_id' => 'zone_xyz',
            'base_domain' => 'modrixcrm.io',
            'cname_target' => 'cname.modrixcrm.io',
            'fallback_origin' => 'origin.modrixcrm.io',
        ]);

        Http::fake([
            'https://api.cloudflare.com/client/v4/zones/zone_xyz/custom_hostnames' => Http::response([
                'success' => true,
                'result' => [
                    'id' => 'ch_live_999',
                    'hostname' => 'portal.acme-live.test',
                    'status' => 'pending',
                    'ssl' => ['status' => 'pending_validation'],
                    'ownership_verification' => [
                        'name' => '_cf-custom-hostname.portal.acme-live.test',
                        'value' => 'cf-verify-token-xyz',
                    ],
                ],
            ], 200),
            'https://api.cloudflare.com/client/v4/zones/zone_xyz/custom_hostnames/ch_live_999' => Http::sequence()
                ->push([
                    'success' => true,
                    'result' => [
                        'id' => 'ch_live_999',
                        'status' => 'active',
                        'ssl' => ['status' => 'active'],
                        'ownership_verification' => [
                            'name' => '_cf-custom-hostname.portal.acme-live.test',
                            'value' => 'cf-verify-token-xyz',
                        ],
                    ],
                ], 200)
                ->push(['success' => true, 'result' => ['id' => 'ch_live_999']], 200),
        ]);

        $acting->post('/settings/domains/custom', ['domain' => 'portal.acme-live.test'])
            ->assertRedirect()
            ->assertSessionHas('success');

        $liveDomain = WorkspaceDomain::where('domain', 'portal.acme-live.test')->firstOrFail();
        $this->assertSame('ch_live_999', $liveDomain->cloudflare_hostname_id);
        $this->assertSame('_cf-custom-hostname.portal.acme-live.test', $liveDomain->txt_name);
        $this->assertSame('cf-verify-token-xyz', $liveDomain->txt_value);
        $this->assertSame(WorkspaceDomain::STATUS_PENDING_DNS, $liveDomain->status);

        // Verify via Cloudflare Custom Hostnames API
        $acting->post("/settings/domains/{$liveDomain->id}/verify")
            ->assertRedirect()
            ->assertSessionHas('success');

        $liveDomain->refresh();
        $this->assertSame(WorkspaceDomain::STATUS_ACTIVE, $liveDomain->status);
        $this->assertSame(WorkspaceDomain::SSL_ACTIVE, $liveDomain->ssl_status);
        $this->assertSame('portal.acme-live.test', $this->acme->fresh()->custom_domain);

        // Delete live custom domain -> calls DELETE on Cloudflare custom_hostnames
        $acting->delete("/settings/domains/{$liveDomain->id}")
            ->assertRedirect()
            ->assertSessionHas('success');

        Http::assertSent(fn ($req) => $req->method() === 'DELETE'
            && str_ends_with($req->url(), '/zones/zone_xyz/custom_hostnames/ch_live_999'));
    }

    public function test_tenant_isolation_and_rbac_prevent_cross_org_domain_mutations_and_non_admin_access(): void
    {
        $starterDomain = WorkspaceDomain::create([
            'org_id' => $this->starter->id,
            'type' => WorkspaceDomain::TYPE_CUSTOM_DOMAIN,
            'domain' => 'crm.starter-only.test',
            'status' => WorkspaceDomain::STATUS_PENDING_DNS,
            'ssl_status' => WorkspaceDomain::SSL_PENDING,
            'cname_target' => 'cname.modrixcrm.io',
        ]);

        // Acme admin cannot verify or delete Starter Labs' domain (404)
        $acmeAdmin = $this->actingAs($this->admin)
            ->withSession(['current_org_id' => $this->acme->id]);

        $acmeAdmin->post("/settings/domains/{$starterDomain->id}/verify", ['confirm_dns' => true])
            ->assertNotFound();
        $acmeAdmin->delete("/settings/domains/{$starterDomain->id}")
            ->assertNotFound();
        $this->assertDatabaseHas('workspace_domains', ['id' => $starterDomain->id]);

        // Member & Viewer roles cannot manage domains or org logo (403)
        foreach ([$this->member, $this->viewer] as $nonAdmin) {
            $acting = $this->actingAs($nonAdmin)->withSession(['current_org_id' => $this->acme->id]);

            $acting->get('/settings/domains/check-subdomain?subdomain=test-slug')->assertForbidden();
            $acting->post('/settings/domains/subdomain', ['subdomain' => 'test-slug'])->assertForbidden();
            $acting->delete('/settings/domains/subdomain')->assertForbidden();
            $acting->post('/settings/domains/custom', ['domain' => 'crm.forbidden.test'])->assertForbidden();
            $acting->post('/settings/organization/logo')->assertForbidden();
            $acting->delete('/settings/organization/logo')->assertForbidden();
        }
    }

    public function test_workspace_admin_can_upload_serve_and_delete_organization_logo(): void
    {
        Storage::fake('public');

        $acting = $this->actingAs($this->admin)
            ->withSession(['current_org_id' => $this->acme->id]);

        $file = UploadedFile::fake()->image('acme-logo.png', 180, 60);
        $acting->post('/settings/organization/logo', ['logo' => $file])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->acme->refresh();
        $this->assertNotNull($this->acme->logo_path);
        Storage::disk('public')->assertExists($this->acme->logo_path);

        $basename = basename($this->acme->logo_path);
        $this->assertSame("/branding/{$basename}", $this->acme->logo_url);
        $this->get("/branding/{$basename}")->assertOk();

        // Settings Inertia page receives logo_url and domainConfig
        $acting->get('/settings')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Settings/Index')
                ->where('org.logo_url', "/branding/{$basename}")
                ->has('domainConfig.base_domain')
                ->has('workspaceDomains')
            );

        // Delete org logo
        $storedPath = $this->acme->logo_path;
        $acting->delete('/settings/organization/logo')
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->acme->refresh();
        $this->assertNull($this->acme->logo_path);
        $this->assertNull($this->acme->logo_url);
        Storage::disk('public')->assertMissing($storedPath);
    }

    public function test_resolve_tenant_host_middleware_resolves_subdomain_and_verified_custom_domain(): void
    {
        $this->acme->update(['subdomain' => 'acme']);
        $this->starter->update(['subdomain' => 'starter']);

        WorkspaceDomain::create([
            'org_id' => $this->starter->id,
            'type' => WorkspaceDomain::TYPE_CUSTOM_DOMAIN,
            'domain' => 'crm.starter-verified.test',
            'status' => WorkspaceDomain::STATUS_ACTIVE,
            'ssl_status' => WorkspaceDomain::SSL_ACTIVE,
            'is_primary' => true,
        ]);

        WorkspaceDomain::create([
            'org_id' => $this->acme->id,
            'type' => WorkspaceDomain::TYPE_CUSTOM_DOMAIN,
            'domain' => 'pending.acme.test',
            'status' => WorkspaceDomain::STATUS_PENDING_DNS,
            'ssl_status' => WorkspaceDomain::SSL_PENDING,
        ]);

        // Alex belongs to both Acme Corp and Starter Labs; start session in Acme
        // Request via Starter's verified custom domain switches current_org_id to Starter and sets hostWorkspace
        $this->actingAs($this->owner)
            ->withSession(['current_org_id' => $this->acme->id])
            ->get('http://crm.starter-verified.test/settings')
            ->assertOk()
            ->assertSessionHas('current_org_id', $this->starter->id)
            ->assertInertia(fn (Assert $page) => $page
                ->where('hostWorkspace.id', $this->starter->id)
                ->where('currentOrg.id', $this->starter->id)
            );

        // Request via Acme's subdomain switches Alex back to Acme
        $this->actingAs($this->owner)
            ->withSession(['current_org_id' => $this->starter->id])
            ->get('http://acme.modrixcrm.io/settings')
            ->assertOk()
            ->assertSessionHas('current_org_id', $this->acme->id)
            ->assertInertia(fn (Assert $page) => $page
                ->where('hostWorkspace.id', $this->acme->id)
                ->where('currentOrg.id', $this->acme->id)
            );

        // Unverified custom domain does NOT resolve hostWorkspace
        $this->actingAs($this->owner)
            ->withSession(['current_org_id' => $this->starter->id])
            ->get('http://pending.acme.test/settings')
            ->assertOk()
            ->assertSessionHas('current_org_id', $this->starter->id)
            ->assertInertia(fn (Assert $page) => $page
                ->where('hostWorkspace', null)
            );

        // Maya (Acme-only) hitting Starter's domain does NOT switch her current_org_id to Starter
        $this->actingAs($this->admin)
            ->withSession(['current_org_id' => $this->acme->id])
            ->get('http://starter.modrixcrm.io/settings')
            ->assertOk()
            ->assertSessionHas('current_org_id', $this->acme->id);
    }
}

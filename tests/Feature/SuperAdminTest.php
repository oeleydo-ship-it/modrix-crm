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
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class SuperAdminTest extends TestCase
{
    use RefreshDatabase;

    private User $superAdmin;

    private User $regularAdmin;

    private User $regularMember;

    private Organization $acme;

    private Organization $starter;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed();
        TenantContext::clear();

        $this->superAdmin = User::where('email', 'superadmin@modrixcrm.io')->firstOrFail();
        $this->regularAdmin = User::where('email', 'maya@modrixcrm.io')->firstOrFail();
        $this->regularMember = User::where('email', 'liam@modrixcrm.io')->firstOrFail();
        $this->acme = Organization::where('slug', 'acme-corp')->firstOrFail();
        $this->starter = Organization::where('slug', 'starter-labs')->firstOrFail();
    }

    protected function tearDown(): void
    {
        TenantContext::clear();
        parent::tearDown();
    }

    public function test_non_superadmin_gets_403_on_all_superadmin_routes(): void
    {
        $acting = $this->actingAs($this->regularAdmin)->withSession(['current_org_id' => $this->acme->id]);

        $acting->get('/superadmin')->assertForbidden();
        $acting->get('/superadmin/workspaces')->assertForbidden();
        $acting->post('/superadmin/workspaces', ['name' => 'Nope', 'plan' => 'free'])->assertForbidden();
        $acting->patch("/superadmin/workspaces/{$this->acme->id}", [
            'name' => 'Nope',
            'plan' => 'pro',
            'seats_limit' => 10,
            'ai_credits_limit' => 1000,
            'status' => 'active',
        ])->assertForbidden();
        $acting->post("/superadmin/workspaces/{$this->acme->id}/toggle-status")->assertForbidden();
        $acting->post("/superadmin/workspaces/{$this->acme->id}/reset-ai-credits")->assertForbidden();
        $acting->post("/superadmin/workspaces/{$this->acme->id}/switch")->assertForbidden();
        $acting->delete("/superadmin/workspaces/{$this->starter->id}")->assertForbidden();

        $acting->get('/superadmin/users')->assertForbidden();
        $acting->post('/superadmin/users', [
            'name' => 'Bad',
            'email' => 'bad@example.com',
            'password' => 'river-stone-42',
        ])->assertForbidden();
        $acting->patch("/superadmin/users/{$this->regularMember->id}", [
            'name' => 'Bad',
            'email' => $this->regularMember->email,
            'status' => 'active',
        ])->assertForbidden();
        $acting->post("/superadmin/users/{$this->regularMember->id}/toggle-superadmin")->assertForbidden();
        $acting->post("/superadmin/users/{$this->regularMember->id}/toggle-status")->assertForbidden();
        $acting->post("/superadmin/users/{$this->regularMember->id}/workspaces", ['workspaces' => []])->assertForbidden();
        $acting->delete("/superadmin/users/{$this->regularMember->id}")->assertForbidden();

        $acting->get('/superadmin/settings')->assertForbidden();
        $acting->patch('/superadmin/settings/general', [])->assertForbidden();
        $acting->post('/superadmin/settings/branding/logo', [])->assertForbidden();
        $acting->delete('/superadmin/settings/branding/logo', [])->assertForbidden();
        $acting->patch('/superadmin/settings/smtp', [])->assertForbidden();
        $acting->post('/superadmin/settings/smtp/test', ['to' => 'test@example.com'])->assertForbidden();
        $acting->patch('/superadmin/settings/payment', [])->assertForbidden();
        $acting->patch('/superadmin/settings/cloudflare', [])->assertForbidden();
        $acting->post('/superadmin/settings/cloudflare/test')->assertForbidden();

        // Suspended superadmin is also blocked with 403
        $suspendedSuper = User::create([
            'name' => 'Suspended SA',
            'email' => 'suspended-sa@modrixcrm.io',
            'password' => 'password',
            'is_superadmin' => true,
            'status' => 'suspended',
            'suspended_at' => now(),
        ]);

        $this->actingAs($suspendedSuper)->get('/superadmin')->assertForbidden();
    }

    public function test_superadmin_can_view_dashboard_with_kpis_and_breakdowns(): void
    {
        $this->actingAs($this->superAdmin)
            ->get('/superadmin')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('SuperAdmin/Dashboard')
                ->where('kpis.total_workspaces', Organization::count())
                ->where('kpis.total_users', User::count())
                ->where('kpis.superadmin_users', 1)
                ->has('planBreakdown', 3)
                ->has('recentWorkspaces')
                ->has('recentUsers')
            );
    }

    public function test_superadmin_can_list_create_update_suspend_activate_reset_credits_switch_and_delete_workspaces(): void
    {
        $acting = $this->actingAs($this->superAdmin);

        // List with filter
        $acting->get('/superadmin/workspaces?search=Acme')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('SuperAdmin/Workspaces')
                ->where('workspaces.data.0.slug', 'acme-corp')
                ->has('baseDomain')
            );

        // Create workspace with subdomain
        $acting->post('/superadmin/workspaces', [
            'name' => 'Delta Ventures',
            'owner_id' => $this->regularAdmin->id,
            'plan' => 'pro',
            'subdomain' => 'delta-ventures',
        ])->assertRedirect();

        $delta = Organization::where('name', 'Delta Ventures')->firstOrFail();
        $this->assertSame('pro', $delta->plan);
        $this->assertSame('delta-ventures', $delta->subdomain);
        $this->assertSame(25, $delta->seats_limit);
        $this->assertSame(5000, $delta->ai_credits_limit);
        $this->assertDatabaseHas('workspace_domains', [
            'org_id' => $delta->id,
            'type' => WorkspaceDomain::TYPE_SUBDOMAIN,
            'subdomain_label' => 'delta-ventures',
            'domain' => 'delta-ventures.modrixcrm.io',
            'status' => WorkspaceDomain::STATUS_ACTIVE,
        ]);

        // Update workspace
        $acting->patch("/superadmin/workspaces/{$delta->id}", [
            'name' => 'Delta Ventures LLC',
            'plan' => 'enterprise',
            'seats_limit' => 120,
            'ai_credits_limit' => 30000,
            'status' => 'active',
            'subdomain' => 'delta-llc',
        ])->assertRedirect();

        $delta->refresh();
        $this->assertSame('Delta Ventures LLC', $delta->name);
        $this->assertSame('enterprise', $delta->plan);
        $this->assertSame(120, $delta->seats_limit);
        $this->assertSame('delta-llc', $delta->subdomain);

        // Suspend & activate
        $acting->post("/superadmin/workspaces/{$delta->id}/toggle-status")->assertRedirect();
        $delta->refresh();
        $this->assertSame('suspended', $delta->status);
        $this->assertNotNull($delta->suspended_at);

        $acting->post("/superadmin/workspaces/{$delta->id}/toggle-status")->assertRedirect();
        $delta->refresh();
        $this->assertSame('active', $delta->status);
        $this->assertNull($delta->suspended_at);

        // Reset AI credits
        $delta->update(['ai_credits_used' => 450]);
        $acting->post("/superadmin/workspaces/{$delta->id}/reset-ai-credits")->assertRedirect();
        $this->assertSame(0, $delta->fresh()->ai_credits_used);

        // Switch into workspace (auto-attaches superadmin as owner if not yet a member)
        $acting->post("/superadmin/workspaces/{$delta->id}/switch")
            ->assertRedirect('/')
            ->assertSessionHas('current_org_id', $delta->id);
        $this->assertTrue($delta->users()->where('users.id', $this->superAdmin->id)->exists());

        // Delete workspace
        $acting->delete("/superadmin/workspaces/{$delta->id}")->assertRedirect();
        $this->assertDatabaseMissing('organizations', ['id' => $delta->id]);
        $this->assertDatabaseMissing('workspace_domains', ['org_id' => $delta->id]);
    }

    public function test_superadmin_can_manage_users_and_cannot_delete_or_demote_self(): void
    {
        $acting = $this->actingAs($this->superAdmin);

        // List users
        $acting->get('/superadmin/users?role=superadmin')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('SuperAdmin/Users')
                ->where('users.data.0.email', 'superadmin@modrixcrm.io')
            );

        // Create user
        $acting->post('/superadmin/users', [
            'name' => 'Elena Rostova',
            'email' => 'elena@modrixcrm.io',
            'password' => 'StrongPass123!',
            'title' => 'Operations Director',
            'is_superadmin' => false,
            'status' => 'active',
        ])->assertRedirect();

        $elena = User::where('email', 'elena@modrixcrm.io')->firstOrFail();
        $this->assertFalse((bool) $elena->is_superadmin);
        $this->assertSame('active', $elena->status);

        // Update user
        $acting->patch("/superadmin/users/{$elena->id}", [
            'name' => 'Elena Rostova-Vance',
            'email' => 'elena@modrixcrm.io',
            'title' => 'COO',
            'is_superadmin' => false,
            'status' => 'active',
        ])->assertRedirect();
        $this->assertSame('COO', $elena->fresh()->title);

        // Toggle superadmin on Elena
        $acting->post("/superadmin/users/{$elena->id}/toggle-superadmin")->assertRedirect();
        $this->assertTrue((bool) $elena->fresh()->is_superadmin);

        // Toggle status (suspend & reactivate)
        $acting->post("/superadmin/users/{$elena->id}/toggle-status")->assertRedirect();
        $this->assertSame('suspended', $elena->fresh()->status);

        $acting->post("/superadmin/users/{$elena->id}/toggle-status")->assertRedirect();
        $this->assertSame('active', $elena->fresh()->status);

        // Sync workspaces
        $acting->post("/superadmin/users/{$elena->id}/workspaces", [
            'workspaces' => [
                ['org_id' => $this->acme->id, 'role' => 'admin'],
                ['org_id' => $this->starter->id, 'role' => 'member'],
            ],
        ])->assertRedirect();

        $this->assertDatabaseHas('organization_user', [
            'user_id' => $elena->id,
            'org_id' => $this->acme->id,
            'role' => 'admin',
        ]);
        $this->assertDatabaseHas('organization_user', [
            'user_id' => $elena->id,
            'org_id' => $this->starter->id,
            'role' => 'member',
        ]);

        // Self-guards: cannot demote, suspend, or delete self
        $acting->post("/superadmin/users/{$this->superAdmin->id}/toggle-superadmin")
            ->assertRedirect()
            ->assertSessionHas('error');
        $this->assertTrue((bool) $this->superAdmin->fresh()->is_superadmin);

        $acting->patch("/superadmin/users/{$this->superAdmin->id}", [
            'name' => $this->superAdmin->name,
            'email' => $this->superAdmin->email,
            'is_superadmin' => false,
            'status' => 'active',
        ])->assertRedirect()->assertSessionHas('error');
        $this->assertTrue((bool) $this->superAdmin->fresh()->is_superadmin);

        $acting->post("/superadmin/users/{$this->superAdmin->id}/toggle-status")
            ->assertRedirect()
            ->assertSessionHas('error');
        $this->assertSame('active', $this->superAdmin->fresh()->status);

        $acting->delete("/superadmin/users/{$this->superAdmin->id}")
            ->assertRedirect()
            ->assertSessionHas('error');
        $this->assertDatabaseHas('users', ['id' => $this->superAdmin->id]);

        // Delete Elena
        $acting->delete("/superadmin/users/{$elena->id}")->assertRedirect();
        $this->assertDatabaseMissing('users', ['id' => $elena->id]);
    }

    public function test_superadmin_can_update_general_settings_and_manage_branding_logos(): void
    {
        Storage::fake('public');
        $acting = $this->actingAs($this->superAdmin);

        $acting->patch('/superadmin/settings/general', [
            'platform_name' => 'Modrix Cloud',
            'tagline' => 'Next-Gen Revenue Suite',
            'base_domain' => 'modrixcloud.io',
            'support_email' => 'help@modrixcloud.io',
            'default_plan' => 'pro',
            'allow_registration' => false,
            'maintenance_mode' => false,
            'maintenance_message' => 'Scheduled maintenance.',
            'default_currency' => 'eur',
            'default_timezone' => 'Europe/London',
        ])->assertRedirect()->assertSessionHas('success');

        $this->assertSame('Modrix Cloud', PlatformSetting::getValue('general.platform_name'));
        $this->assertSame('modrixcloud.io', PlatformSetting::getValue('general.base_domain'));
        $this->assertSame('EUR', PlatformSetting::getValue('general.default_currency'));
        $this->assertFalse(PlatformSetting::getBool('general.allow_registration'));

        // Upload light logo
        $file = UploadedFile::fake()->image('logo.png', 200, 60);
        $acting->post('/superadmin/settings/branding/logo', [
            'type' => 'logo_light',
            'file' => $file,
        ])->assertRedirect()->assertSessionHas('success');

        $storedPath = PlatformSetting::getValue('branding.logo_light');
        $this->assertIsString($storedPath);
        Storage::disk('public')->assertExists($storedPath);

        // Serve uploaded logo publicly via /branding/{filename}
        $basename = basename($storedPath);
        $this->get("/branding/{$basename}")->assertOk();

        // Reflected in settings Inertia props
        $acting->get('/superadmin/settings')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('SuperAdmin/Settings')
                ->where('general.platform_name', 'Modrix Cloud')
                ->where('branding.logo_light_url', "/branding/{$basename}")
            );

        // Delete logo
        $acting->delete('/superadmin/settings/branding/logo', [
            'type' => 'logo_light',
        ])->assertRedirect()->assertSessionHas('success');

        Storage::disk('public')->assertMissing($storedPath);
        $this->assertNull(PlatformSetting::getValue('branding.logo_light'));
        $this->get("/branding/{$basename}")->assertNotFound();
    }

    public function test_superadmin_smtp_settings_mask_preserve_secrets_and_send_test_email(): void
    {
        Mail::fake();
        $acting = $this->actingAs($this->superAdmin);

        // Set SMTP with secret password
        $acting->patch('/superadmin/settings/smtp', [
            'mailer' => 'smtp',
            'host' => 'smtp.mailgun.org',
            'port' => 587,
            'encryption' => 'tls',
            'username' => 'postmaster@modrixcrm.io',
            'password' => 'super-secret-smtp-pass-9876',
            'from_address' => 'no-reply@modrixcrm.io',
            'from_name' => 'Modrix Mailer',
        ])->assertRedirect()->assertSessionHas('success');

        // Read back masked
        $acting->get('/superadmin/settings')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('smtp.host', 'smtp.mailgun.org')
                ->where('smtp.has_password', true)
                ->where('smtp.password_preview', fn ($val) => is_string($val)
                    && str_starts_with($val, '••••')
                    && str_ends_with($val, '9876')
                    && ! str_contains($val, 'super-secret-smtp-pass'))
            );

        // Update without password (omitted) -> preserves existing password
        $acting->patch('/superadmin/settings/smtp', [
            'mailer' => 'smtp',
            'host' => 'smtp.postmarkapp.com',
            'port' => 2525,
            'encryption' => 'tls',
            'username' => 'postmark-user',
            'from_address' => 'no-reply@modrixcrm.io',
            'from_name' => 'Modrix Mailer',
        ])->assertRedirect()->assertSessionHas('success');

        $this->assertSame('super-secret-smtp-pass-9876', PlatformSetting::getValue('smtp.password'));

        // Update with masked password -> also preserves existing password
        $acting->patch('/superadmin/settings/smtp', [
            'mailer' => 'smtp',
            'host' => 'smtp.postmarkapp.com',
            'port' => 2525,
            'encryption' => 'tls',
            'username' => 'postmark-user',
            'password' => '••••••••9876',
            'from_address' => 'no-reply@modrixcrm.io',
            'from_name' => 'Modrix Mailer',
        ])->assertRedirect()->assertSessionHas('success');

        $this->assertSame('super-secret-smtp-pass-9876', PlatformSetting::getValue('smtp.password'));

        // Send test email (with log/array mailer via Mail::fake)
        $acting->post('/superadmin/settings/smtp/test', [
            'to' => 'recipient@example.com',
        ])->assertRedirect()->assertSessionHas('success', 'Test email sent to recipient@example.com.');
    }

    public function test_superadmin_payment_gateways_mask_and_preserve_secrets_and_update_plans(): void
    {
        $acting = $this->actingAs($this->superAdmin);

        $acting->patch('/superadmin/settings/payment', [
            'default_gateway' => 'stripe',
            'currency' => 'usd',
            'stripe' => [
                'enabled' => true,
                'mode' => 'live',
                'publishable_key' => 'pk_live_12345',
                'secret_key' => 'sk_live_verysecret_abcd',
                'webhook_secret' => 'whsec_secret_wxyz',
            ],
            'paypal' => [
                'enabled' => true,
                'mode' => 'sandbox',
                'client_id' => 'paypal-client-1',
                'client_secret' => 'paypal_secret_4321',
            ],
            'razorpay' => [
                'enabled' => true,
                'mode' => 'test',
                'key_id' => 'rzp_test_111',
                'key_secret' => 'rzp_secret_9999',
            ],
            'manual' => [
                'enabled' => true,
                'instructions' => 'Wire to IBAN XX12345.',
            ],
            'plans' => [
                'free' => ['price_monthly' => 0, 'price_yearly' => 0, 'seats_limit' => 5, 'ai_credits_limit' => 500],
                'pro' => ['price_monthly' => 59, 'price_yearly' => 590, 'seats_limit' => 30, 'ai_credits_limit' => 6000],
                'enterprise' => ['price_monthly' => 249, 'price_yearly' => 2490, 'seats_limit' => 200, 'ai_credits_limit' => 50000],
            ],
        ])->assertRedirect()->assertSessionHas('success');

        // Verify masked preview on GET /superadmin/settings
        $acting->get('/superadmin/settings')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('payment.default_gateway', 'stripe')
                ->where('payment.stripe.enabled', true)
                ->where('payment.stripe.has_secret', true)
                ->where('payment.stripe.secret_preview', fn ($v) => str_starts_with($v, '••••') && str_ends_with($v, 'abcd'))
                ->where('payment.stripe.webhook_secret_preview', fn ($v) => str_starts_with($v, '••••') && str_ends_with($v, 'wxyz'))
                ->where('payment.paypal.has_secret', true)
                ->where('payment.paypal.secret_preview', fn ($v) => str_starts_with($v, '••••') && str_ends_with($v, '4321'))
                ->where('payment.razorpay.has_secret', true)
                ->where('payment.razorpay.secret_preview', fn ($v) => str_starts_with($v, '••••') && str_ends_with($v, '9999'))
                ->where('payment.plans.pro.price_monthly', 59)
                ->where('payment.plans.pro.seats_limit', 30)
            );

        // Update again omitting/masking secrets -> existing secrets preserved
        $acting->patch('/superadmin/settings/payment', [
            'default_gateway' => 'paypal',
            'currency' => 'EUR',
            'stripe' => [
                'enabled' => true,
                'mode' => 'live',
                'publishable_key' => 'pk_live_12345',
                'secret_key' => '',
                'webhook_secret' => '••••wxyz',
            ],
            'paypal' => [
                'enabled' => true,
                'mode' => 'live',
                'client_id' => 'paypal-client-1',
            ],
            'razorpay' => [
                'enabled' => false,
                'mode' => 'test',
                'key_id' => 'rzp_test_111',
                'key_secret' => null,
            ],
            'manual' => [
                'enabled' => false,
                'instructions' => '',
            ],
        ])->assertRedirect()->assertSessionHas('success');

        $this->assertSame('sk_live_verysecret_abcd', PlatformSetting::getValue('payment.stripe_secret_key'));
        $this->assertSame('whsec_secret_wxyz', PlatformSetting::getValue('payment.stripe_webhook_secret'));
        $this->assertSame('paypal_secret_4321', PlatformSetting::getValue('payment.paypal_client_secret'));
        $this->assertSame('rzp_secret_9999', PlatformSetting::getValue('payment.razorpay_key_secret'));
    }

    public function test_superadmin_can_update_cloudflare_settings_and_test_connection(): void
    {
        $acting = $this->actingAs($this->superAdmin);

        // Sandbox test connection
        $acting->patch('/superadmin/settings/cloudflare', [
            'enabled' => true,
            'mode' => 'sandbox',
            'api_token' => 'cf_tok_secret_7788',
            'zone_id' => 'zone_123',
            'account_id' => 'acc_456',
            'base_domain' => 'modrixcrm.io',
            'cname_target' => 'cname.modrixcrm.io',
            'fallback_origin' => 'origin.modrixcrm.io',
            'subdomain_ip' => '192.0.2.10',
            'proxied' => true,
            'ssl_mode' => 'strict',
        ])->assertRedirect()->assertSessionHas('success');

        $acting->post('/superadmin/settings/cloudflare/test')
            ->assertRedirect()
            ->assertSessionHas('success');

        // Secret masked on read & preserved when blank
        $acting->get('/superadmin/settings')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('cloudflare.has_api_token', true)
                ->where('cloudflare.api_token_preview', fn ($v) => str_starts_with($v, '••••') && str_ends_with($v, '7788'))
            );

        // Switch to live mode without re-sending api_token
        $acting->patch('/superadmin/settings/cloudflare', [
            'enabled' => true,
            'mode' => 'live',
            'api_token' => '',
            'zone_id' => 'zone_live_abc',
            'account_id' => 'acc_456',
            'base_domain' => 'modrixcrm.io',
            'cname_target' => 'cname.modrixcrm.io',
            'fallback_origin' => 'origin.modrixcrm.io',
            'subdomain_ip' => '192.0.2.10',
            'proxied' => true,
            'ssl_mode' => 'strict',
        ])->assertRedirect()->assertSessionHas('success');

        $this->assertSame('cf_tok_secret_7788', PlatformSetting::getValue('cloudflare.api_token'));

        // Live mode connection test via Http::fake
        Http::fake([
            'https://api.cloudflare.com/client/v4/zones/zone_live_abc' => Http::response([
                'success' => true,
                'result' => [
                    'id' => 'zone_live_abc',
                    'name' => 'modrixcrm.io',
                    'status' => 'active',
                ],
            ], 200),
        ]);

        $acting->post('/superadmin/settings/cloudflare/test')
            ->assertRedirect()
            ->assertSessionHas('success', 'Connected to DNS zone modrixcrm.io (status: active).');

        Http::assertSent(fn ($request) => $request->url() === 'https://api.cloudflare.com/client/v4/zones/zone_live_abc'
            && $request->hasHeader('Authorization', 'Bearer cf_tok_secret_7788'));
    }

    public function test_superadmin_plans_update_and_wire_to_frontend_dashboard_and_billing(): void
    {
        $acting = $this->actingAs($this->superAdmin);

        $acting->patch('/superadmin/settings/plans', [
            'currency' => 'EUR',
            'default_plan' => 'pro',
            'plans' => [
                'free' => [
                    'name' => 'Starter',
                    'tagline' => 'Kickstart your CRM.',
                    'price_monthly' => 0,
                    'price_yearly' => 0,
                    'seats_limit' => 3,
                    'ai_credits_limit' => 250,
                    'badge' => '',
                    'highlighted' => false,
                    'is_active' => true,
                    'features' => ['Core CRM', 'Client Portal'],
                ],
                'pro' => [
                    'name' => 'Growth Pro',
                    'tagline' => 'Scale sales & AI automation.',
                    'price_monthly' => 79,
                    'price_yearly' => 790,
                    'seats_limit' => 40,
                    'ai_credits_limit' => 9000,
                    'badge' => 'Recommended',
                    'highlighted' => true,
                    'is_active' => true,
                    'features' => ['AI Deal Insights', 'Ads Attribution', 'Workflow Automations'],
                ],
                'enterprise' => [
                    'name' => 'Scale Enterprise',
                    'tagline' => 'Custom SLAs & governance.',
                    'price_monthly' => 299,
                    'price_yearly' => 2990,
                    'seats_limit' => 250,
                    'ai_credits_limit' => 60000,
                    'badge' => 'Enterprise',
                    'highlighted' => false,
                    'is_active' => true,
                    'features' => ['Custom Domains', 'Priority SLA'],
                ],
            ],
        ])->assertRedirect()->assertSessionHas('success', 'Subscription plans & pricing updated.');

        // 1. SuperAdmin settings reflects updated plans & workspace stats
        $acting->get('/superadmin/settings?tab=plans')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('plans.pro.name', 'Growth Pro')
                ->where('plans.pro.price_monthly', 79)
                ->where('plans.pro.seats_limit', 40)
                ->where('plans.pro.ai_credits_limit', 9000)
                ->where('plans.pro.badge', 'Recommended')
                ->where('payment.currency', 'EUR')
                ->where('general.default_plan', 'pro')
                ->has('planStats')
            );

        // 2. CRM Frontend Dashboard (/) receives live SuperAdmin plans, billingCurrency & planSummary
        $owner = User::where('email', 'alex@modrixcrm.io')->firstOrFail();
        $this->actingAs($owner)
            ->withSession(['current_org_id' => $this->acme->id])
            ->get('/')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard')
                ->where('billingCurrency', 'EUR')
                ->has('plans', 3)
                ->where('plans.1.name', 'Growth Pro')
                ->where('plans.1.price_monthly', 79)
                ->where('plans.1.seats_limit', 40)
                ->where('planSummary.plan', $this->acme->plan)
                ->where('planSummary.name', $this->acme->plan === 'pro' ? 'Growth Pro' : ($this->acme->plan === 'enterprise' ? 'Scale Enterprise' : 'Starter'))
            );

        // 3. Workspace Settings (/settings) receives live SuperAdmin plans and upgrades apply dynamic limits
        $this->actingAs($owner)
            ->withSession(['current_org_id' => $this->acme->id])
            ->get('/settings?tab=billing')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('billingCurrency', 'EUR')
                ->where('plans.1.name', 'Growth Pro')
                ->where('plans.1.seats_limit', 40)
                ->where('plans.1.ai_credits_limit', 9000)
            );

        // Workspace owners cannot change their own plan...
        $this->actingAs($owner)
            ->withSession(['current_org_id' => $this->acme->id])
            ->patch('/settings/organization', [
                'name' => $this->acme->name,
                'plan' => 'enterprise',
            ])
            ->assertForbidden();

        // ...a Super Admin can, and the configured plan limits are applied.
        $owner->forceFill(['is_superadmin' => true])->save();
        $this->actingAs($owner)
            ->withSession(['current_org_id' => $this->acme->id])
            ->patch('/settings/organization', [
                'name' => $this->acme->name,
                'plan' => 'enterprise',
            ])
            ->assertRedirect();
        $owner->forceFill(['is_superadmin' => false])->save();

        $this->acme->refresh();
        $this->assertSame('enterprise', $this->acme->plan);
        $this->assertSame(250, $this->acme->seats_limit);
        $this->assertSame(60000, $this->acme->ai_credits_limit);

        // 4. Newly created workspace provisions with SuperAdmin default_plan ('pro') limits
        $this->actingAs($owner)
            ->withSession(['current_org_id' => $this->acme->id])
            ->post('/organizations', ['name' => 'Provisioned Workspace'])
            ->assertRedirect('/onboarding');

        $provisioned = Organization::where('name', 'Provisioned Workspace')->firstOrFail();
        $this->assertSame('pro', $provisioned->plan);
        $this->assertSame(40, $provisioned->seats_limit);
        $this->assertSame(9000, $provisioned->ai_credits_limit);
    }
}

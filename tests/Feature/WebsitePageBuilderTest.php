<?php

namespace Tests\Feature;

use App\Models\Contact;
use App\Models\Deal;
use App\Models\Organization;
use App\Models\PlatformSetting;
use App\Models\User;
use App\Models\WebsitePage;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class WebsitePageBuilderTest extends TestCase
{
    use RefreshDatabase;

    private function createOrgOwner(): array
    {
        $user = User::factory()->create();
        $org = Organization::query()->create([
            'name' => 'Builder Labs',
            'slug' => 'builder-labs',
            'plan' => 'pro',
            'seats_limit' => 25,
            'ai_credits_used' => 0,
            'ai_credits_limit' => 5000,
        ]);
        $org->users()->attach($user->id, ['role' => 'owner']);

        return [$user, $org];
    }

    public function test_workspace_can_create_update_publish_and_render_landing_page_with_lead_capture(): void
    {
        [$user, $org] = $this->createOrgOwner();

        $acting = $this->actingAs($user)->withSession(['current_org_id' => $org->id]);

        $acting->get('/landing-pages')->assertOk();
        $acting->get('/page-builder')->assertOk();

        // Create page
        $createRes = $acting->postJson('/website-pages', [
            'title' => 'AI Revenue Launch',
            'page_type' => 'landing_page',
            'status' => 'published',
            'create_deal_on_submit' => true,
            'blocks' => WebsitePage::defaultSaaSBlocks('Builder Labs'),
        ]);

        $createRes->assertCreated();
        $pageId = (int) $createRes->json('page.id');
        $slug = (string) $createRes->json('page.slug');

        // Open Drag & Drop Builder editor
        $acting->get("/page-builder/{$pageId}")->assertOk();

        // Update blocks via Page Builder JSON save
        $acting->putJson("/website-pages/{$pageId}", [
            'title' => 'AI Revenue Launch v2',
            'slug' => $slug,
            'status' => 'published',
            'blocks' => [
                [
                    'id' => 'blk_hero_custom',
                    'type' => 'hero_centered',
                    'variant' => 'brand_gradient',
                    'visible' => true,
                    'props' => ['headline' => 'Custom Dragged Hero'],
                ],
            ],
        ])->assertOk();

        // Public visit increments views_count
        $this->get("/p/{$slug}")->assertOk();
        $this->assertSame(1, WebsitePage::find($pageId)->views_count);

        // Public lead form submission creates CRM Contact + Deal and increments conversions_count
        $this->postJson("/p/{$slug}/submit", [
            'name' => 'prospect Jane',
            'email' => 'prospect@client.io',
            'phone' => '+1-555-0100',
            'company' => 'Client Co',
            'message' => 'Interested in enterprise plan',
        ])->assertOk()->assertJson(['ok' => true]);

        $this->assertSame(1, WebsitePage::find($pageId)->conversions_count);
        $this->assertTrue(
            Contact::withoutGlobalScopes()
                ->where('org_id', $org->id)
                ->where('email', 'prospect@client.io')
                ->exists()
        );
        $this->assertTrue(
            Deal::withoutGlobalScopes()
                ->where('org_id', $org->id)
                ->exists()
        );
    }

    public function test_superadmin_can_enable_and_disable_landing_page_and_page_builder_modules(): void
    {
        [$owner, $org] = $this->createOrgOwner();
        $superAdmin = User::factory()->create(['is_superadmin' => true]);

        $page = WebsitePage::query()->create([
            'org_id' => $org->id,
            'is_platform_page' => false,
            'page_type' => 'landing_page',
            'title' => 'Promo Page',
            'slug' => 'promo-page',
            'status' => 'published',
            'blocks' => WebsitePage::defaultSaaSBlocks(),
        ]);

        // SuperAdmin visits Website & Page Builder console (provisions platform landing page)
        $this->actingAs($superAdmin)
            ->get('/superadmin/landing-page')
            ->assertOk();

        // SuperAdmin disables both workspace modules AND enables public root platform landing page
        $this->actingAs($superAdmin)
            ->putJson('/superadmin/landing-page', [
                'platform_landing_enabled' => true,
                'landing_module_enabled' => false,
                'page_builder_module_enabled' => false,
            ])
            ->assertOk();

        $this->assertContains('landing_pages', PlatformSetting::hiddenModules());
        $this->assertContains('page_builder', PlatformSetting::hiddenModules());

        // Workspace routes are now blocked with 403 and public workspace /p/{slug} returns 404
        $this->actingAs($owner)
            ->withSession(['current_org_id' => $org->id])
            ->get('/landing-pages')
            ->assertForbidden();

        $this->actingAs($owner)
            ->withSession(['current_org_id' => $org->id])
            ->get('/page-builder')
            ->assertForbidden();

        $this->get("/p/{$page->slug}")->assertNotFound();

        // Re-enable landing_pages so public platform landing page at / renders to guests
        $this->actingAs($superAdmin)
            ->putJson('/superadmin/landing-page', [
                'platform_landing_enabled' => true,
                'landing_module_enabled' => true,
                'page_builder_module_enabled' => true,
            ])
            ->assertOk();

        auth()->logout();
        $this->get('/')->assertOk();

        // Disable platform root landing page -> guest / redirects to /login again
        $this->actingAs($superAdmin)
            ->putJson('/superadmin/landing-page', [
                'platform_landing_enabled' => false,
                'landing_module_enabled' => true,
                'page_builder_module_enabled' => true,
            ])
            ->assertOk();

        auth()->logout();
        $this->get('/')->assertRedirect('/login');
    }

    public function test_workspace_page_can_connect_verify_serve_and_disconnect_custom_domain(): void
    {
        [$owner, $org] = $this->createOrgOwner();

        $page = WebsitePage::query()->create([
            'org_id' => $org->id,
            'is_platform_page' => false,
            'page_type' => 'landing_page',
            'title' => 'Brand Offer Page',
            'slug' => 'brand-offer',
            'status' => 'published',
            'blocks' => WebsitePage::defaultSaaSBlocks('Builder Labs'),
        ]);

        $acting = $this->actingAs($owner)->withSession(['current_org_id' => $org->id]);

        // 1. Connect custom domain
        $connectRes = $acting->postJson("/website-pages/{$page->id}/domain", [
            'custom_domain' => 'https://offer.clientbrand.com/',
        ]);
        $connectRes->assertOk()
            ->assertJsonPath('page.custom_domain', 'offer.clientbrand.com')
            ->assertJsonPath('page.domain_status', 'pending_dns');

        // 2. Verify custom domain
        $verifyRes = $acting->postJson("/website-pages/{$page->id}/domain/verify", [
            'confirm_dns' => true,
        ]);
        $verifyRes->assertOk()
            ->assertJsonPath('verified', true)
            ->assertJsonPath('page.domain_status', 'active');

        // 3. Visiting https://offer.clientbrand.com/ serves the landing page directly at root
        auth()->logout();
        $this->get('http://offer.clientbrand.com/')->assertOk();
        $this->assertSame(1, $page->fresh()->views_count);

        // 4. Disconnect custom domain
        $this->actingAs($owner)
            ->withSession(['current_org_id' => $org->id])
            ->deleteJson("/website-pages/{$page->id}/domain")
            ->assertOk()
            ->assertJsonPath('page.custom_domain', null);
    }

    public function test_page_builder_can_upload_background_media_and_persist_block_styles(): void
    {
        Storage::fake('public');
        [$owner, $org] = $this->createOrgOwner();

        $page = WebsitePage::query()->create([
            'org_id' => $org->id,
            'is_platform_page' => false,
            'page_type' => 'landing_page',
            'title' => 'Styled Page',
            'slug' => 'styled-page',
            'status' => 'published',
            'blocks' => WebsitePage::defaultSaaSBlocks('Builder Labs'),
        ]);

        $acting = $this->actingAs($owner)->withSession(['current_org_id' => $org->id]);

        // Upload background image
        $uploadRes = $acting->postJson('/website-pages/upload-media', [
            'file' => UploadedFile::fake()->image('hero-bg.png', 1200, 600),
        ]);
        $uploadRes->assertOk();
        $bgUrl = (string) $uploadRes->json('url');
        $this->assertStringStartsWith('/storage/page-builder/', $bgUrl);

        // Save block with rich style config (colors, image background, typography, spacing, gaps, animation)
        $acting->putJson("/website-pages/{$page->id}", [
            'title' => 'Styled Page',
            'slug' => 'styled-page',
            'status' => 'published',
            'blocks' => [
                [
                    'id' => 'blk_styled_hero',
                    'type' => 'hero_centered',
                    'variant' => 'brand_gradient',
                    'visible' => true,
                    'props' => ['headline' => 'Fully Styled Hero'],
                    'style' => [
                        'bgType' => 'image',
                        'bgImageUrl' => $bgUrl,
                        'bgOverlayColor' => '#0f172a',
                        'bgOverlayOpacity' => 60,
                        'headingColor' => '#ffffff',
                        'textColor' => '#e2e8f0',
                        'accentColor' => '#38bdf8',
                        'fontFamily' => 'poppins',
                        'headingSize' => 56,
                        'paddingTop' => 96,
                        'paddingBottom' => 96,
                        'gap' => 32,
                        'animation' => 'fade-up',
                        'animationDuration' => 700,
                    ],
                ],
            ],
        ])->assertOk();

        $savedBlocks = $page->fresh()->blocks;
        $this->assertSame('image', $savedBlocks[0]['style']['bgType']);
        $this->assertSame($bgUrl, $savedBlocks[0]['style']['bgImageUrl']);
        $this->assertSame('poppins', $savedBlocks[0]['style']['fontFamily']);
        $this->assertSame('fade-up', $savedBlocks[0]['style']['animation']);
    }

    public function test_page_cannot_link_another_workspaces_lead_form_or_assignee(): void
    {
        [$user, $org] = $this->createOrgOwner();

        $outsider = User::factory()->create();
        $otherOrg = Organization::query()->create([
            'name' => 'Other Co',
            'slug' => 'other-co',
            'plan' => 'pro',
            'seats_limit' => 5,
            'ai_credits_used' => 0,
            'ai_credits_limit' => 100,
        ]);
        $otherOrg->users()->attach($outsider->id, ['role' => 'owner']);
        $foreignFormId = \Illuminate\Support\Facades\DB::table('lead_forms')->insertGetId([
            'org_id' => $otherOrg->id,
            'name' => 'Foreign form',
            'headline' => 'Foreign form',
            'slug' => 'foreign-form',
            'fields' => json_encode([]),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $acting = $this->actingAs($user)->withSession(['current_org_id' => $org->id]);

        $acting->postJson('/website-pages', [
            'title' => 'Leaky page',
            'blocks' => [],
            'lead_form_id' => $foreignFormId,
            'assign_to_id' => $outsider->id,
        ])->assertUnprocessable()->assertJsonValidationErrors(['lead_form_id', 'assign_to_id']);

        $pageId = (int) $acting->postJson('/website-pages', [
            'title' => 'Own page',
            'blocks' => [],
        ])->assertCreated()->json('page.id');

        $acting->putJson("/website-pages/{$pageId}", [
            'title' => 'Own page',
            'blocks' => [],
            'lead_form_id' => $foreignFormId,
            'assign_to_id' => $outsider->id,
        ])->assertUnprocessable()->assertJsonValidationErrors(['lead_form_id', 'assign_to_id']);

        $acting->putJson("/website-pages/{$pageId}", [
            'title' => 'Own page',
            'blocks' => [],
            'assign_to_id' => $user->id,
        ])->assertOk();
    }

    public function test_landing_page_submission_becomes_a_lead(): void
    {
        [$user, $org] = $this->createOrgOwner();
        $acting = $this->actingAs($user)->withSession(['current_org_id' => $org->id]);

        $slug = (string) $acting->postJson('/website-pages', [
            'title' => 'Demo Request',
            'status' => 'published',
            'blocks' => WebsitePage::defaultSaaSBlocks('Builder Labs'),
        ])->assertCreated()->json('page.slug');

        $this->postJson("/p/{$slug}/submit", [
            'name' => 'Jane Doe',
            'email' => 'Jane@Company.com',
            'phone' => '+1 555 000 0000',
            'company' => 'Acme Inc.',
            'message' => 'We need a demo',
        ])->assertOk()->assertJson(['ok' => true]);

        $lead = Contact::withoutGlobalScopes()->where('org_id', $org->id)->where('email', 'jane@company.com')->firstOrFail();
        $this->assertTrue((bool) $lead->is_lead);
        $this->assertSame('web_form', $lead->source);
        $this->assertSame('Acme Inc.', $lead->company_name);
        $this->assertSame('new', $lead->lead_status);

        $acting->get('/leads')->assertOk()->assertSee('jane@company.com');
    }
}

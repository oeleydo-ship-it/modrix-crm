<?php

namespace Tests\Feature;

use App\Models\Activity;
use App\Models\AdAccount;
use App\Models\AdAudienceSync;
use App\Models\AdCampaign;
use App\Models\AdConversionEvent;
use App\Models\AdWebsite;
use App\Models\Contact;
use App\Models\ContactList;
use App\Models\Deal;
use App\Models\Organization;
use App\Models\PlatformSetting;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class AdsManagementTest extends TestCase
{
    use RefreshDatabase;

    private Organization $acme;

    private Organization $starter;

    private User $alex;

    private User $liam;

    private User $noah;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed();
        TenantContext::clear();

        $this->acme = Organization::where('slug', 'acme-corp')->firstOrFail();
        $this->starter = Organization::where('slug', 'starter-labs')->firstOrFail();
        $this->alex = User::where('email', 'alex@modrixcrm.io')->firstOrFail();
        $this->liam = User::where('email', 'liam@modrixcrm.io')->firstOrFail();
        $this->noah = User::where('email', 'noah@modrixcrm.io')->firstOrFail();
    }

    protected function tearDown(): void
    {
        TenantContext::clear();
        parent::tearDown();
    }

    public function test_superadmin_can_configure_and_test_meta_and_google_ads_apis(): void
    {
        $this->alex->update(['is_superadmin' => true]);

        // Non-superadmin is forbidden
        $this->actingAs($this->liam)
            ->patch('/superadmin/settings/ads', [])
            ->assertForbidden();

        $superAdmin = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id]);

        $superAdmin->get('/superadmin/settings?tab=ads')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('SuperAdmin/Settings')
                ->has('ads')
                ->has('adsWebhooks.meta_lead_webhook')
            );

        $superAdmin->patch('/superadmin/settings/ads', [
            'enabled' => true,
            'allow_workspace_custom_credentials' => true,
            'default_attribution_window_days' => 30,
            'meta_enabled' => true,
            'meta_app_id' => '9988776655',
            'meta_app_secret' => 'meta-super-secret-xyz',
            'meta_marketing_api_version' => 'v21.0',
            'meta_system_user_token' => 'EAAB_META_PLATFORM_TOKEN',
            'meta_webhook_verify_token' => 'verify_meta_token_123',
            'google_enabled' => true,
            'google_developer_token' => 'DEV_TOKEN_ABC',
            'google_client_id' => 'google-ads-client-id',
            'google_client_secret' => 'google-ads-client-secret',
            'google_manager_customer_id' => '111-222-3333',
            'google_refresh_token' => '1//google-mcc-refresh',
        ])->assertRedirect();

        $cfg = PlatformSetting::adsConfig(false);
        $this->assertTrue($cfg['meta_configured']);
        $this->assertTrue($cfg['google_configured']);
        $this->assertEquals('EAAB_META_PLATFORM_TOKEN', $cfg['meta_system_user_token']);
        $this->assertEquals('DEV_TOKEN_ABC', $cfg['google_developer_token']);

        // Blank submit preserves existing secrets
        $superAdmin->patch('/superadmin/settings/ads', [
            'enabled' => true,
            'allow_workspace_custom_credentials' => false,
            'default_attribution_window_days' => 14,
            'meta_enabled' => true,
            'meta_app_id' => '9988776655',
            'meta_app_secret' => '',
            'meta_marketing_api_version' => 'v21.0',
            'meta_system_user_token' => '',
            'meta_webhook_verify_token' => '',
            'google_enabled' => true,
            'google_developer_token' => '',
            'google_client_id' => 'google-ads-client-id',
            'google_client_secret' => '',
            'google_manager_customer_id' => '111-222-3333',
            'google_refresh_token' => '',
        ])->assertRedirect();

        $cfg2 = PlatformSetting::adsConfig(false);
        $this->assertEquals('EAAB_META_PLATFORM_TOKEN', $cfg2['meta_system_user_token']);
        $this->assertEquals('DEV_TOKEN_ABC', $cfg2['google_developer_token']);
        $this->assertFalse($cfg2['allow_workspace_custom_credentials']);

        // Live API test for Meta & Google using Http::fake
        Http::fake([
            'https://graph.facebook.com/*' => Http::response(['id' => '9988776655', 'name' => 'Modrix Ads App'], 200),
            'https://oauth2.googleapis.com/token' => Http::response(['access_token' => 'ya29.test_access'], 200),
            'https://googleads.googleapis.com/*' => Http::response(['resourceNames' => ['customers/1112223333']], 200),
        ]);

        $superAdmin->postJson('/superadmin/settings/ads/test', [
            'platform' => 'meta',
        ])->assertOk()->assertJsonPath('ok', true);

        $superAdmin->postJson('/superadmin/settings/ads/test', [
            'platform' => 'google',
        ])->assertOk()->assertJsonPath('ok', true);
    }

    public function test_workspace_website_verification_pixel_and_lead_attribution(): void
    {
        PlatformSetting::setGroup(PlatformSetting::GROUP_ADS, [
            'enabled' => true,
            'meta_enabled' => true,
            'meta_marketing_api_version' => 'v21.0',
            'meta_system_user_token' => 'EAAB_CAPI_SECRET',
            'meta_webhook_verify_token' => 'meta_verify_tok_99',
        ]);

        $acting = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id]);

        $list = ContactList::create([
            'org_id' => $this->acme->id,
            'name' => 'Ad Leads List',
            'audience_type' => 'leads',
            'created_by' => $this->alex->id,
        ]);

        // Connect website
        $acting->post('/ads/websites', [
            'name' => 'Acme Landing Site',
            'website_url' => 'https://acme-landing.example.com',
            'meta_pixel_id' => '555666777',
            'meta_capi_enabled' => true,
            'google_tag_id' => 'AW-123456',
            'google_conversion_label' => 'convLabel1',
            'auto_capture_leads' => true,
            'default_lead_status' => 'new',
            'default_contact_list_id' => $list->id,
        ])->assertRedirect();

        $website = AdWebsite::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('domain', 'acme-landing.example.com')
            ->firstOrFail();

        // Create campaign with matching utm_campaign
        $acting->post('/ads/campaigns', [
            'ad_website_id' => $website->id,
            'platform' => 'meta',
            'name' => 'Autumn Growth Push',
            'objective' => 'leads',
            'status' => 'active',
            'budget_type' => 'daily',
            'budget_amount' => 100,
            'utm_campaign' => 'autumn-growth-push',
            'ad_headline' => 'Scale Your Sales',
            'ad_primary_text' => 'Book a demo today.',
        ])->assertRedirect();

        $campaign = AdCampaign::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('utm_campaign', 'autumn-growth-push')
            ->firstOrFail();

        // Public pixel JS script serves dynamically
        $this->get("/ads/pixel/{$website->tracking_key}.js")
            ->assertOk()
            ->assertSee($website->tracking_key);

        // Verify website detects verification_token via Http::fake
        Http::fake([
            'https://acme-landing.example.com*' => Http::response(
                "<html><head><meta name=\"modrix-ads-verification\" content=\"{$website->verification_token}\" /></head></html>",
                200
            ),
            'https://graph.facebook.com/*' => Http::response(['events_received' => 1], 200),
        ]);

        $acting->post("/ads/websites/{$website->id}/verify")->assertRedirect();
        $this->assertTrue($website->fresh()->is_verified);

        // Public website tracking endpoint records Lead event, creates CRM Contact, attributes Campaign & forwards CAPI
        $this->postJson("/ads/track/{$website->tracking_key}", [
            'event_name' => 'Lead',
            'platform' => 'meta',
            'utm_source' => 'facebook',
            'utm_medium' => 'paid_social',
            'utm_campaign' => 'autumn-growth-push',
            'fbclid' => 'fb.1.9999',
            'conversion_value' => 250,
            'name' => 'Pixel Lead Jane',
            'email' => 'jane.pixel@example.com',
        ])->assertCreated()->assertJsonPath('campaign_id', $campaign->id);

        $lead = Contact::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('email', 'jane.pixel@example.com')
            ->firstOrFail();

        $this->assertTrue((bool) $lead->is_lead);
        $this->assertEquals('meta_ads', $lead->source);
        $this->assertTrue($lead->contactLists()->where('contact_lists.id', $list->id)->exists());
        $this->assertTrue(Activity::withoutGlobalScopes()->where('contact_id', $lead->id)->exists());

        $event = AdConversionEvent::withoutGlobalScopes()->where('contact_id', $lead->id)->firstOrFail();
        $this->assertTrue($event->capi_forwarded);

        $campaign->refresh();
        $this->assertEquals(1, $campaign->leads_count);
        $this->assertEquals(1, $campaign->conversions);
        $this->assertEquals(250.0, (float) $campaign->revenue_attributed);

        // Meta webhook verification GET challenge & Google Ads Lead Form webhook POST
        $this->get('/ads/webhooks/meta?hub_verify_token=meta_verify_tok_99&hub_challenge=CHALLENGE_OK')
            ->assertOk()
            ->assertSee('CHALLENGE_OK');

        $this->postJson("/ads/webhooks/google/{$website->tracking_key}", [
            'gclid' => 'gclid_abc_123',
            'utm_campaign' => 'autumn-growth-push',
            'user_column_data' => [
                ['column_id' => 'FULL_NAME', 'string_value' => 'Google Form Mark'],
                ['column_id' => 'EMAIL', 'string_value' => 'mark.googleads@example.com'],
            ],
        ])->assertCreated();

        $this->assertDatabaseHas('contacts', [
            'org_id' => $this->acme->id,
            'email' => 'mark.googleads@example.com',
            'source' => 'google_ads',
        ]);
    }

    public function test_workspace_ad_accounts_sync_publish_ai_copy_and_isolation(): void
    {
        PlatformSetting::setGroup(PlatformSetting::GROUP_ADS, [
            'enabled' => true,
            'allow_workspace_custom_credentials' => false,
            'meta_enabled' => true,
            'meta_marketing_api_version' => 'v21.0',
            'meta_system_user_token' => 'SUPERADMIN_META_SECRET_DO_NOT_LEAK',
            'google_enabled' => true,
            'google_developer_token' => 'SUPERADMIN_GADS_DEV_TOKEN',
            'google_client_id' => 'gads-client',
            'google_client_secret' => 'SUPERADMIN_GADS_CLIENT_SECRET',
            'google_refresh_token' => 'SUPERADMIN_GADS_REFRESH',
        ]);

        $acting = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id]);

        // Ensure /ads page never leaks SuperAdmin secrets
        $pageRes = $acting->get('/ads')->assertOk();
        $rawContent = $pageRes->getContent();
        $this->assertStringNotContainsString('SUPERADMIN_META_SECRET_DO_NOT_LEAK', $rawContent);
        $this->assertStringNotContainsString('SUPERADMIN_GADS_CLIENT_SECRET', $rawContent);

        // Custom credentials mode blocked when SuperAdmin disables allow_workspace_custom_credentials
        $acting->post('/ads/accounts', [
            'platform' => 'meta',
            'connection_mode' => 'custom',
            'name' => 'Blocked Custom Account',
            'external_account_id' => 'act_0001',
        ])->assertRedirect()->assertSessionHas('error');

        // Connecting directly without specifying connection_mode defaults to 'superadmin'
        $acting->post('/ads/accounts', [
            'platform' => 'meta',
            'name' => 'Acme Meta Primary',
            'external_account_id' => 'act_123456',
            'currency' => 'USD',
        ])->assertRedirect();

        $metaAccount = AdAccount::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('external_account_id', 'act_123456')
            ->firstOrFail();

        $this->assertEquals('superadmin', $metaAccount->connection_mode);

        $acting->post('/ads/accounts', [
            'platform' => 'google',
            'connection_mode' => 'superadmin',
            'name' => 'Acme Google Primary',
            'external_account_id' => '555-444-3333',
            'currency' => 'USD',
        ])->assertRedirect();

        $googleAccount = AdAccount::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('external_account_id', '555-444-3333')
            ->firstOrFail();

        Http::fake([
            'https://graph.facebook.com/*/act_123456/campaigns*' => Http::response([
                'data' => [[
                    'id' => 'meta_cmp_77',
                    'name' => 'Synced Meta Campaign',
                    'objective' => 'OUTCOME_LEADS',
                    'status' => 'ACTIVE',
                    'daily_budget' => '5000',
                    'insights' => ['data' => [['impressions' => '4200', 'clicks' => '180', 'spend' => '95.50']]],
                ]],
            ], 200),
            'https://oauth2.googleapis.com/token' => Http::response(['access_token' => 'ya29.synced'], 200),
            'https://googleads.googleapis.com/*' => Http::response([[
                'results' => [[
                    'campaign' => ['id' => 'g_cmp_88', 'name' => 'Synced Google Search', 'status' => 'ENABLED'],
                    'campaignBudget' => ['amountMicros' => 40_000_000],
                    'metrics' => ['impressions' => '3100', 'clicks' => '210', 'costMicros' => 62_000_000, 'conversions' => 9],
                ]],
            ]], 200),
        ]);

        $acting->post("/ads/accounts/{$metaAccount->id}/sync")->assertRedirect();
        $acting->post("/ads/accounts/{$googleAccount->id}/sync")->assertRedirect();

        $this->assertDatabaseHas('ad_campaigns', [
            'org_id' => $this->acme->id,
            'platform' => 'meta',
            'external_campaign_id' => 'meta_cmp_77',
            'impressions' => 4200,
        ]);
        $this->assertDatabaseHas('ad_campaigns', [
            'org_id' => $this->acme->id,
            'platform' => 'google',
            'external_campaign_id' => 'g_cmp_88',
            'clicks' => 210,
        ]);

        // AI Ad Copy fallback returns valid creative
        $acting->postJson('/ads/generate-copy', [
            'platform' => 'meta',
            'offer' => 'Enterprise CRM Trial',
            'objective' => 'leads',
        ])->assertOk()->assertJsonStructure(['headline', 'primary_text', 'call_to_action', 'provider']);

        // Tenant isolation: Starter Labs gets 404 on Acme AdAccount
        $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->starter->id])
            ->post("/ads/accounts/{$metaAccount->id}/sync")
            ->assertNotFound();

        // Viewer RBAC: Noah gets 403 on mutations
        $viewer = $this->actingAs($this->noah)
            ->withSession(['current_org_id' => $this->acme->id]);

        $viewer->get('/ads')->assertOk();
        $viewer->post('/ads/websites', [
            'name' => 'Blocked',
            'website_url' => 'https://blocked.test',
        ])->assertForbidden();
    }

    public function test_workspace_connects_meta_and_google_ads_via_superadmin_oauth(): void
    {
        PlatformSetting::setGroup(PlatformSetting::GROUP_ADS, [
            'enabled' => true,
            'meta_enabled' => true,
            'meta_app_id' => 'meta_oauth_app_123',
            'meta_app_secret' => 'meta_oauth_secret_xyz',
            'meta_marketing_api_version' => 'v21.0',
            'google_enabled' => true,
            'google_developer_token' => 'google_dev_tok_999',
            'google_client_id' => 'google_oauth_client_123',
            'google_client_secret' => 'google_oauth_secret_xyz',
        ]);

        $acting = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id]);

        // 1. Meta OAuth Redirect uses SuperAdmin App ID & Callback URI
        $metaRedirect = $acting->get('/ads/oauth/meta/redirect')->assertRedirect();
        $metaTarget = $metaRedirect->headers->get('Location');
        $this->assertStringContainsString('facebook.com/v21.0/dialog/oauth', $metaTarget);
        $this->assertStringContainsString('meta_oauth_app_123', $metaTarget);

        parse_str((string) parse_url($metaTarget, PHP_URL_QUERY), $metaQuery);
        $metaState = $metaQuery['state'] ?? '';
        $this->assertNotEmpty($metaState);

        Http::fake([
            'https://graph.facebook.com/v21.0/oauth/access_token*' => Http::response(['access_token' => 'EAAB_OAUTH_META_TOKEN'], 200),
            'https://graph.facebook.com/v21.0/me/adaccounts*' => Http::response([
                'data' => [[
                    'id' => 'act_77889900',
                    'account_id' => '77889900',
                    'name' => 'Acme Meta OAuth Account',
                    'currency' => 'USD',
                    'timezone_name' => 'America/New_York',
                ]],
            ], 200),
        ]);

        $acting->get("/ads/oauth/meta/callback?code=meta_auth_code_1&state={$metaState}")
            ->assertRedirect('/ads?tab=accounts')
            ->assertSessionHas('success');

        $metaOAuthAccount = AdAccount::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('platform', 'meta')
            ->where('external_account_id', 'act_77889900')
            ->firstOrFail();

        $this->assertEquals('Acme Meta OAuth Account', $metaOAuthAccount->name);
        $this->assertEquals('EAAB_OAUTH_META_TOKEN', $metaOAuthAccount->decryptedAccessToken());

        // 2. Google OAuth Redirect & Callback auto-discovers Customer IDs
        $googleRedirect = $acting->get('/ads/oauth/google/redirect')->assertRedirect();
        $googleTarget = $googleRedirect->headers->get('Location');
        $this->assertStringContainsString('accounts.google.com/o/oauth2/v2/auth', $googleTarget);
        $this->assertStringContainsString('google_oauth_client_123', $googleTarget);

        parse_str((string) parse_url($googleTarget, PHP_URL_QUERY), $googleQuery);
        $googleState = $googleQuery['state'] ?? '';
        $this->assertNotEmpty($googleState);

        Http::fake([
            'https://oauth2.googleapis.com/token' => Http::response([
                'access_token' => 'ya29.google_oauth_access',
                'refresh_token' => '1//google_oauth_refresh',
            ], 200),
            'https://www.googleapis.com/oauth2/v2/userinfo' => Http::response([
                'email' => 'ads@acmecorp.com',
            ], 200),
            'https://googleads.googleapis.com/v18/customers:listAccessibleCustomers' => Http::response([
                'resourceNames' => ['customers/4445556666'],
            ], 200),
        ]);

        $acting->get("/ads/oauth/google/callback?code=google_auth_code_1&state={$googleState}")
            ->assertRedirect('/ads?tab=accounts')
            ->assertSessionHas('success');

        $googleOAuthAccount = AdAccount::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('platform', 'google')
            ->where('external_account_id', '444-555-6666')
            ->firstOrFail();

        $this->assertEquals('ya29.google_oauth_access', $googleOAuthAccount->decryptedAccessToken());
        $this->assertEquals('1//google_oauth_refresh', $googleOAuthAccount->decryptedRefreshToken());
    }

    public function test_closed_loop_lead_owner_auto_deal_and_won_revenue_attribution_with_meta_capi(): void
    {
        PlatformSetting::setGroup(PlatformSetting::GROUP_ADS, [
            'enabled' => true,
            'meta_enabled' => true,
            'meta_app_id' => 'meta_app_999',
            'meta_app_secret' => 'meta_secret_999',
            'meta_system_user_token' => 'EAAB_CAPI_SYSTEM_TOKEN',
            'meta_marketing_api_version' => 'v21.0',
        ]);

        $acting = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id]);

        // 1. Connect website with auto_create_deal + default_owner_id + Meta CAPI enabled
        $acting->post('/ads/websites', [
            'name' => 'Closed Loop Funnel',
            'website_url' => 'https://funnel.acme.com',
            'meta_pixel_id' => '998877665544',
            'meta_capi_enabled' => true,
            'auto_capture_leads' => true,
            'default_lead_status' => 'qualified',
            'default_owner_id' => $this->liam->id,
            'auto_create_deal' => true,
            'default_deal_value' => 2500,
        ])->assertRedirect();

        $website = AdWebsite::withoutGlobalScopes()->where('org_id', $this->acme->id)->where('domain', 'funnel.acme.com')->firstOrFail();
        $this->assertEquals($this->liam->id, $website->default_owner_id);
        $this->assertTrue($website->auto_create_deal);

        $acting->post('/ads/campaigns', [
            'platform' => 'meta',
            'ad_website_id' => $website->id,
            'name' => 'Q4 Enterprise Meta Funnel',
            'objective' => 'leads',
            'status' => 'active',
            'budget_type' => 'daily',
            'budget_amount' => 100,
            'utm_campaign' => 'q4-enterprise-funnel',
        ])->assertRedirect();

        $campaign = AdCampaign::withoutGlobalScopes()->where('utm_campaign', 'q4-enterprise-funnel')->firstOrFail();

        // 2. Capture ad lead -> creates Contact assigned to Liam + auto-creates Deal linked to event
        Http::fake([
            'https://graph.facebook.com/*' => Http::response(['events_received' => 1], 200),
        ]);

        $this->postJson("/ads/track/{$website->tracking_key}", [
            'event_name' => 'Lead',
            'platform' => 'meta',
            'utm_source' => 'facebook',
            'utm_campaign' => 'q4-enterprise-funnel',
            'fbclid' => 'fb.1.99999',
            'lead_name' => 'Jordan Buyer',
            'lead_email' => 'jordan.buyer@enterprise.test',
        ])->assertCreated()->assertJsonPath('ok', true);

        $contact = Contact::withoutGlobalScopes()->where('org_id', $this->acme->id)->where('email', 'jordan.buyer@enterprise.test')->firstOrFail();
        $this->assertEquals($this->liam->id, $contact->owner_id);

        $leadEvent = AdConversionEvent::withoutGlobalScopes()->where('contact_id', $contact->id)->where('event_name', 'Lead')->firstOrFail();
        $this->assertNotNull($leadEvent->deal_id);
        $this->assertTrue($leadEvent->capi_forwarded);

        $deal = Deal::withoutGlobalScopes()->findOrFail($leadEvent->deal_id);
        $this->assertEquals(2500.0, (float) $deal->value);
        $this->assertEquals($this->liam->id, $deal->owner_id);

        // Update Deal value and close as WON -> closed-loop offline Purchase attribution to campaign
        $deal->update(['value' => 4200]);

        $acting->patchJson("/deals/{$deal->id}/stage", [
            'stage' => 'won',
            'reason' => 'Moving stage in test', 'activity_type' => 'note', 'activity_subject' => 'Stage move note',
        ])->assertOk();

        $campaign->refresh();
        $this->assertEquals(4200.0, (float) $campaign->revenue_attributed);
        $this->assertEquals(2, $campaign->conversions); // 1 Lead + 1 Won Deal Purchase

        $purchaseEvent = AdConversionEvent::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('deal_id', $deal->id)
            ->where('event_name', 'Purchase')
            ->firstOrFail();
        $this->assertEquals(4200.0, (float) $purchaseEvent->conversion_value);
        $this->assertTrue($purchaseEvent->capi_forwarded);
    }

    public function test_audience_sync_campaign_duplicate_variants_replay_capi_and_csv_export(): void
    {
        $acting = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id]);

        // 1. 3-Variant AI Ad Copy Generator
        $copyRes = $acting->postJson('/ads/generate-copy', [
            'platform' => 'meta',
            'offer' => 'Spring Revenue Acceleration Audit',
            'objective' => 'leads',
            'website_url' => 'https://acme.test',
        ])->assertOk();

        $copyRes->assertJsonCount(3, 'variants');
        $copyRes->assertJsonStructure([
            'headline',
            'primary_text',
            'call_to_action',
            'provider',
            'variants' => [
                ['angle', 'headline', 'primary_text', 'call_to_action'],
            ],
        ]);

        // 2. Duplicate Campaign
        $acting->post('/ads/campaigns', [
            'platform' => 'google',
            'name' => 'Search Brand Terms',
            'objective' => 'conversions',
            'status' => 'active',
            'budget_type' => 'daily',
            'budget_amount' => 75,
            'utm_campaign' => 'search-brand-terms',
        ])->assertRedirect();

        $original = AdCampaign::withoutGlobalScopes()->where('utm_campaign', 'search-brand-terms')->firstOrFail();
        $acting->post("/ads/campaigns/{$original->id}/duplicate")->assertRedirect();

        $duplicate = AdCampaign::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('name', 'Search Brand Terms (Variant)')
            ->firstOrFail();
        $this->assertEquals('draft', $duplicate->status);
        $this->assertEquals('search-brand-terms-v2', $duplicate->utm_campaign);

        // 3. Custom Audience Sync from ContactList -> Meta Custom Audience (SHA-256 hashed emails)
        PlatformSetting::setGroup(PlatformSetting::GROUP_ADS, [
            'enabled' => true,
            'meta_enabled' => true,
            'meta_app_id' => 'meta_app_123',
            'meta_app_secret' => 'meta_sec_123',
            'meta_marketing_api_version' => 'v21.0',
        ]);

        $account = AdAccount::create([
            'org_id' => $this->acme->id,
            'platform' => 'meta',
            'connection_mode' => 'superadmin',
            'name' => 'Acme Meta Sync Account',
            'external_account_id' => 'act_11223344',
            'currency' => 'USD',
            'status' => 'connected',
            'created_by' => $this->alex->id,
        ]);
        $account->setAccessToken('EAAB_ACCOUNT_TOKEN');
        $account->save();

        $list = ContactList::create([
            'org_id' => $this->acme->id,
            'name' => 'VIP SaaS Buyers',
            'color' => '#008060',
            'audience_type' => 'all',
            'created_by' => $this->alex->id,
        ]);
        $contact = Contact::withoutGlobalScopes()->where('org_id', $this->acme->id)->whereNotNull('email')->firstOrFail();
        $list->contacts()->attach($contact->id, ['org_id' => $this->acme->id]);

        Http::fake([
            'https://graph.facebook.com/v21.0/act_11223344/customaudiences' => Http::response(['id' => 'aud_665544'], 200),
            'https://graph.facebook.com/v21.0/aud_665544/users' => Http::response(['num_received' => 1], 200),
            'https://graph.facebook.com/*' => Http::response(['events_received' => 1], 200),
        ]);

        $acting->post('/ads/audiences/sync', [
            'contact_list_id' => $list->id,
            'ad_account_id' => $account->id,
            'audience_name' => 'VIP SaaS Retargeting',
        ])->assertRedirect()->assertSessionHas('success');

        $syncLog = AdAudienceSync::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $this->assertEquals('synced', $syncLog->status);
        $this->assertEquals('aud_665544', $syncLog->external_audience_id);
        $this->assertGreaterThanOrEqual(1, $syncLog->matched_count);

        // 4. Replay CAPI Event using Workspace Meta Account token fallback
        $website = AdWebsite::create([
            'org_id' => $this->acme->id,
            'name' => 'Replay Site',
            'website_url' => 'https://replay.acme.com',
            'domain' => 'replay.acme.com',
            'meta_pixel_id' => '5544332211',
            'meta_capi_enabled' => true,
            'status' => 'active',
        ]);
        $unforwardedEvent = AdConversionEvent::create([
            'org_id' => $this->acme->id,
            'ad_website_id' => $website->id,
            'contact_id' => $contact->id,
            'platform' => 'meta',
            'event_name' => 'Lead',
            'conversion_value' => 150,
            'currency' => 'USD',
            'capi_forwarded' => false,
            'occurred_at' => now(),
        ]);

        $acting->post("/ads/events/{$unforwardedEvent->id}/replay-capi")
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertTrue($unforwardedEvent->fresh()->capi_forwarded);

        // 5. Export ROI CSV
        $csvRes = $acting->get('/ads/export.csv')->assertOk();
        $this->assertStringContainsString('text/csv', (string) $csvRes->headers->get('content-type'));
        $this->assertStringContainsString('Search Brand Terms', $csvRes->streamedContent());
    }

    public function test_full_page_campaign_builder_create_edit_rich_settings_and_launch_now(): void
    {
        $acting = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id]);

        // 1. Full-page Create Studio renders cleanly
        $acting->get('/ads/campaigns/create?platform=google')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Ads/CampaignForm')
                ->where('campaign', null)
                ->where('defaultPlatform', 'google')
                ->has('websites')
                ->has('accounts')
                ->has('contactLists')
            );

        // 2. Submitting full-page campaign with bidding, placements & launch_now saves & activates
        $acting->post('/ads/campaigns', [
            'platform' => 'google',
            'name' => 'Full Page Enterprise Search',
            'objective' => 'conversions',
            'status' => 'draft',
            'launch_now' => true,
            'budget_type' => 'daily',
            'budget_amount' => 120,
            'currency' => 'USD',
            'ad_headline' => 'Scale Your Sales CRM',
            'ad_primary_text' => 'Automate follow-ups and close 2x more pipeline.',
            'targeting_summary' => [
                'locations' => 'United States, UK',
                'bid_strategy' => 'target_cpa',
                'bid_amount' => 45,
                'conversion_event' => 'Lead',
                'attribution_window' => '30d_click',
                'placements' => ['google_search', 'search_partners'],
                'devices' => 'desktop',
                'keywords' => 'b2b crm platform, revenue ops',
                'match_type' => 'phrase',
                'negative_keywords' => 'free, jobs',
            ],
        ])->assertRedirect('/ads');

        $campaign = AdCampaign::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('name', 'Full Page Enterprise Search')
            ->firstOrFail();

        $this->assertSame('active', $campaign->status);
        $this->assertSame('target_cpa', $campaign->targeting_summary['bid_strategy'] ?? null);
        $this->assertSame(['google_search', 'search_partners'], $campaign->targeting_summary['placements'] ?? null);
        $this->assertSame('desktop', $campaign->targeting_summary['devices'] ?? null);

        // 3. Full-page Edit Studio renders saved campaign & updates cleanly
        $acting->get("/ads/campaigns/{$campaign->id}/edit")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Ads/CampaignForm')
                ->where('campaign.id', $campaign->id)
                ->where('campaign.targeting_summary.bid_strategy', 'target_cpa')
            );

        $acting->put("/ads/campaigns/{$campaign->id}", [
            'platform' => 'google',
            'name' => 'Full Page Enterprise Search v2',
            'objective' => 'conversions',
            'status' => 'active',
            'budget_type' => 'daily',
            'budget_amount' => 150,
            'spend' => 300,
            'impressions' => 12000,
            'clicks' => 420,
        ])->assertRedirect('/ads');

        $campaign->refresh();
        $this->assertSame('Full Page Enterprise Search v2', $campaign->name);
        $this->assertEquals(300.0, (float) $campaign->spend);

        // 4. Viewer cannot open full-page create or edit routes
        $viewer = $this->actingAs($this->noah)
            ->withSession(['current_org_id' => $this->acme->id]);
        $viewer->get('/ads/campaigns/create')->assertForbidden();
        $viewer->get("/ads/campaigns/{$campaign->id}/edit")->assertForbidden();
    }

    public function test_ads_campaign_structured_geo_countries_cities_exclusions_and_audiences(): void
    {
        $acting = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id]);

        // Reject invalid country code (must be ISO 2-letter code from country selector)
        $acting->post('/ads/campaigns', [
            'platform' => 'meta',
            'name' => 'Invalid Country Campaign',
            'objective' => 'leads',
            'targeting_summary' => [
                'geo_countries' => ['United States'],
            ],
        ])->assertSessionHasErrors('targeting_summary.geo_countries.0');

        // Accept valid ISO countries, cities with radius, excluded regions & rich audience options
        $acting->post('/ads/campaigns', [
            'platform' => 'meta',
            'name' => 'UAE & US Enterprise Lead Gen',
            'objective' => 'leads',
            'status' => 'draft',
            'budget_type' => 'daily',
            'budget_amount' => 100,
            'targeting_summary' => [
                'geo_countries' => ['ae', 'us'],
                'geo_cities' => [
                    ['name' => 'Dubai', 'country_code' => 'ae', 'radius_km' => 25],
                    ['name' => 'New York', 'country_code' => 'us', 'radius_km' => 40],
                ],
                'geo_excluded_countries' => ['ca'],
                'geo_excluded_cities' => [
                    ['name' => 'Ajman', 'country_code' => 'ae', 'radius_km' => 0],
                ],
                'geo_presence_type' => 'living_in',
                'audience_funnel_stage' => 'prospecting',
                'audience_segments' => ['Decision Makers', 'Engaged Shoppers'],
                'audience_interests' => 'SaaS Founders, Revenue Operations',
                'languages' => 'English, Arabic',
            ],
        ])->assertRedirect('/ads');

        $campaign = AdCampaign::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('name', 'UAE & US Enterprise Lead Gen')
            ->firstOrFail();

        $this->assertSame(['AE', 'US'], $campaign->targeting_summary['geo_countries'] ?? null);
        $this->assertSame(['CA'], $campaign->targeting_summary['geo_excluded_countries'] ?? null);
        $this->assertSame('living_in', $campaign->targeting_summary['geo_presence_type'] ?? null);
        $this->assertSame('Dubai', $campaign->targeting_summary['geo_cities'][0]['name'] ?? null);
        $this->assertSame('AE', $campaign->targeting_summary['geo_cities'][0]['country_code'] ?? null);
        $this->assertSame(25, $campaign->targeting_summary['geo_cities'][0]['radius_km'] ?? null);
        $this->assertSame(['Decision Makers', 'Engaged Shoppers'], $campaign->targeting_summary['audience_segments'] ?? null);
        $this->assertStringContainsString('Dubai (AE, +25 km)', $campaign->targeting_summary['locations'] ?? '');
    }

    public function test_ads_creative_media_upload_serves_asset_and_enforces_rbac(): void
    {
        Storage::fake('public');

        $acting = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id]);

        $file = UploadedFile::fake()->image('hero-banner.png', 1200, 628);

        $res = $acting->post('/ads/creatives/upload', [
            'file' => $file,
        ])->assertOk()->assertJsonPath('ok', true);

        $filename = $res->json('filename');
        $this->assertNotEmpty($filename);
        Storage::disk('public')->assertExists("ads-creatives/{$filename}");

        $this->get("/ads/creatives/{$filename}")->assertOk();

        // Viewer cannot upload ad creatives
        $this->actingAs($this->noah)
            ->withSession(['current_org_id' => $this->acme->id])
            ->post('/ads/creatives/upload', [
                'file' => UploadedFile::fake()->image('blocked.png', 400, 400),
            ])
            ->assertForbidden();
    }
}

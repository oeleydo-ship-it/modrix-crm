<?php

namespace Tests\Feature;

use App\Models\ChatAgentPresence;
use App\Models\ChatChannel;
use App\Models\ChatConversation;
use App\Models\ChatConversationMessage;
use App\Models\ChatKbArticle;
use App\Models\ChatKbScan;
use App\Models\ChatOfflineMessage;
use App\Models\ChatWebsite;
use App\Models\Contact;
use App\Models\Organization;
use App\Models\User;
use App\Services\LiveChatService;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class LiveChatSystemTest extends TestCase
{
    use RefreshDatabase;

    private Organization $acme;

    private User $alex;

    private User $maya;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed();
        TenantContext::clear();

        $this->acme = Organization::where('slug', 'acme-corp')->firstOrFail();
        $this->alex = User::where('email', 'alex@modrixcrm.io')->firstOrFail();
        $this->maya = User::where('email', 'maya@modrixcrm.io')->firstOrFail();
    }

    protected function tearDown(): void
    {
        TenantContext::clear();
        parent::tearDown();
    }

    public function test_scenarios_1_to_3_widget_install_domain_security_visitor_chat_and_agent_reply(): void
    {
        // Scenario 1: Register website & verify script + unauthorized domain block
        $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id])
            ->post('/livechat/settings/websites', [
                'name' => 'Acme Main Site',
                'url' => 'https://acme.com',
                'domain' => 'acme.com',
                'primary_color' => '#008060',
            ])
            ->assertRedirect();

        $website = ChatWebsite::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $this->assertStringStartsWith('wkey_', $website->public_key);

        // Widget JS endpoint loads
        $this->get('/chat-widget.js')->assertOk();

        // Unauthorized domain is rejected with 403
        $this->postJson('/livechat/widget/init', [
            'website_key' => $website->public_key,
            'page_url' => 'https://evil-domain.org/pricing',
        ], ['Origin' => 'https://evil-domain.org'])->assertStatus(403);

        // Authorized domain initializes widget & marks installed
        $initRes = $this->postJson('/livechat/widget/init', [
            'website_key' => $website->public_key,
            'page_url' => 'https://acme.com/pricing',
            'page_title' => 'Pricing – Acme',
        ], ['Origin' => 'https://acme.com'])->assertOk()->json();

        $this->assertTrue($initRes['ok']);
        $visitorToken = $initRes['visitor_token'];
        $this->assertEquals('active', $website->fresh()->installation_status);

        // Make Alex online so auto-routing or reply works
        app(LiveChatService::class)->touchAgentHeartbeat($this->acme->id, $this->alex->id, 'online');

        // Scenario 2: Visitor identifies and sends a message
        $this->postJson('/livechat/widget/identify', [
            'website_key' => $website->public_key,
            'visitor_token' => $visitorToken,
            'name' => 'Elena Vance',
            'email' => 'elena.vance@example.com',
        ], ['Origin' => 'https://acme.com'])->assertOk();

        $msgRes = $this->postJson('/livechat/widget/messages', [
            'website_key' => $website->public_key,
            'visitor_token' => $visitorToken,
            'body' => 'Hello, I need pricing for 50 seats!',
            'client_msg_id' => 'client_123',
        ], ['Origin' => 'https://acme.com'])->assertOk()->json();

        $convId = $msgRes['conversation_id'];
        $conversation = ChatConversation::withoutGlobalScopes()->findOrFail($convId);
        $this->assertEquals('LC-0001', $conversation->conversation_number);

        // Scenario 3: Agent adds internal note (must stay private) & public reply
        $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id])
            ->postJson("/livechat/conversations/{$convId}/messages", [
                'body' => 'Private VIP note for sales team',
                'is_internal_note' => true,
            ])
            ->assertOk();

        $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id])
            ->postJson("/livechat/conversations/{$convId}/messages", [
                'body' => 'Hi {{visitor_name}}, happy to help with 50 seats!',
                'is_internal_note' => false,
            ])
            ->assertOk();

        // Poll from widget: receives interpolated public reply, NEVER internal note
        $pollRes = $this->getJson('/livechat/widget/poll?website_key='.$website->public_key.'&visitor_token='.$visitorToken, [
            'Origin' => 'https://acme.com',
        ])->assertOk()->json();

        $bodies = collect($pollRes['messages'])->pluck('body')->all();
        $this->assertContains('Hi Elena Vance, happy to help with 50 seats!', $bodies);
        $this->assertNotContains('Private VIP note for sales team', $bodies);
        $this->assertNotNull($conversation->fresh()->first_response_seconds);
    }

    public function test_scenarios_4_to_8_multi_agent_offline_crm_attachments_and_lifecycle(): void
    {
        Storage::fake('public');
        $service = app(LiveChatService::class);
        $service->ensureWorkspaceDefaults($this->acme, $this->alex);
        $website = $service->createWebsiteWithDefaults($this->acme, [
            'name' => 'Acme Support Portal',
            'url' => 'https://support.acme.com',
            'domain' => 'acme.com',
        ]);

        // Scenario 5: Offline messaging when all agents are offline
        ChatAgentPresence::withoutGlobalScopes()->where('org_id', $this->acme->id)->update(['status' => 'offline']);

        $initOffline = $this->postJson('/livechat/widget/init', [
            'website_key' => $website->public_key,
            'page_url' => 'https://support.acme.com',
        ], ['Origin' => 'https://support.acme.com'])->assertOk()->json();

        $this->assertFalse($initOffline['online']);
        $vToken = $initOffline['visitor_token'];

        $this->postJson('/livechat/widget/offline', [
            'website_key' => $website->public_key,
            'visitor_token' => $vToken,
            'name' => 'Marcus Sterling',
            'email' => 'marcus@sterling.io',
            'message' => 'Please contact me tomorrow morning.',
        ], ['Origin' => 'https://support.acme.com'])->assertOk();

        $this->assertEquals(1, ChatOfflineMessage::withoutGlobalScopes()->where('org_id', $this->acme->id)->count());

        // Scenario 4: Multiple agents online & transfer
        $service->touchAgentHeartbeat($this->acme->id, $this->alex->id, 'online');
        $service->touchAgentHeartbeat($this->acme->id, $this->maya->id, 'online');

        $conv = ChatConversation::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();

        $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id])
            ->post("/livechat/conversations/{$conv->id}/assign", [
                'action' => 'assign_agent',
                'agent_id' => $this->maya->id,
            ])
            ->assertRedirect();

        $this->assertEquals($this->maya->id, $conv->fresh()->assigned_agent_id);

        // Scenario 6: Convert visitor to CRM Lead without duplicate creation
        $this->actingAs($this->maya)
            ->withSession(['current_org_id' => $this->acme->id])
            ->post("/livechat/conversations/{$conv->id}/crm", [
                'action' => 'convert_lead',
                'name' => 'Marcus Sterling',
                'email' => 'marcus@sterling.io',
            ])
            ->assertRedirect();

        $this->actingAs($this->maya)
            ->withSession(['current_org_id' => $this->acme->id])
            ->post("/livechat/conversations/{$conv->id}/crm", [
                'action' => 'convert_contact',
                'name' => 'Marcus Sterling',
                'email' => 'marcus@sterling.io',
            ])
            ->assertRedirect();

        $this->assertEquals(
            1,
            Contact::withoutGlobalScopes()->where('org_id', $this->acme->id)->where('email', 'marcus@sterling.io')->count()
        );

        // Scenario 7: Attachments (image allowed, .php blocked, agent PDF downloadable)
        $badFile = UploadedFile::fake()->create('exploit.php', 10, 'application/x-php');
        $this->post('/livechat/widget/messages', [
            'website_key' => $website->public_key,
            'visitor_token' => $vToken,
            'attachments' => [$badFile],
        ], ['Origin' => 'https://support.acme.com', 'Accept' => 'application/json'])->assertStatus(422);

        $goodImg = UploadedFile::fake()->image('screenshot.png', 200, 200);
        $uploadRes = $this->post('/livechat/widget/messages', [
            'website_key' => $website->public_key,
            'visitor_token' => $vToken,
            'body' => 'Here is my screenshot',
            'attachments' => [$goodImg],
        ], ['Origin' => 'https://support.acme.com', 'Accept' => 'application/json'])->assertOk()->json();

        $this->assertCount(1, $uploadRes['message']['attachments']);

        $agentPdf = UploadedFile::fake()->create('quote.pdf', 120, 'application/pdf');
        $agentUpload = $this->actingAs($this->maya)
            ->withSession(['current_org_id' => $this->acme->id])
            ->post("/livechat/conversations/{$conv->id}/messages", [
                'body' => 'Attached PDF quote',
                'attachments' => [$agentPdf],
            ], ['Accept' => 'application/json'])->assertOk()->json();

        $this->assertCount(1, $agentUpload['message']['attachments']);

        // Scenario 8: Conversation lifecycle (Resolve -> CSAT -> Reopen -> History preserved)
        $this->actingAs($this->maya)
            ->withSession(['current_org_id' => $this->acme->id])
            ->post("/livechat/conversations/{$conv->id}/lifecycle", ['status' => 'resolved'])
            ->assertRedirect();

        $this->assertEquals('resolved', $conv->fresh()->status);

        $this->postJson('/livechat/widget/csat', [
            'website_key' => $website->public_key,
            'visitor_token' => $vToken,
            'conversation_id' => $conv->id,
            'rating' => 5,
            'feedback' => 'Fast and helpful!',
        ], ['Origin' => 'https://support.acme.com'])->assertOk();

        $this->actingAs($this->maya)
            ->withSession(['current_org_id' => $this->acme->id])
            ->post("/livechat/conversations/{$conv->id}/lifecycle", ['status' => 'open'])
            ->assertRedirect();

        $this->assertEquals('open', $conv->fresh()->status);
        $this->assertGreaterThanOrEqual(3, ChatConversationMessage::withoutGlobalScopes()->where('conversation_id', $conv->id)->count());
    }

    public function test_scenarios_9_and_10_multi_website_separation_and_existing_team_chat(): void
    {
        $service = app(LiveChatService::class);
        $siteA = $service->createWebsiteWithDefaults($this->acme, [
            'name' => 'Brand Alpha',
            'url' => 'https://alpha.io',
            'domain' => 'alpha.io',
            'primary_color' => '#102D84',
        ]);
        $siteB = $service->createWebsiteWithDefaults($this->acme, [
            'name' => 'Brand Beta',
            'url' => 'https://beta.io',
            'domain' => 'beta.io',
            'primary_color' => '#008060',
        ]);

        $initA = $this->postJson('/livechat/widget/init', ['website_key' => $siteA->public_key], ['Origin' => 'https://alpha.io'])->assertOk()->json();
        $initB = $this->postJson('/livechat/widget/init', ['website_key' => $siteB->public_key], ['Origin' => 'https://beta.io'])->assertOk()->json();

        $this->assertEquals('#102D84', $initA['appearance']['primary_color']);
        $this->assertEquals('#008060', $initB['appearance']['primary_color']);

        $this->postJson('/livechat/widget/messages', [
            'website_key' => $siteA->public_key,
            'visitor_token' => $initA['visitor_token'],
            'body' => 'Question on Alpha',
        ], ['Origin' => 'https://alpha.io'])->assertOk();

        $this->postJson('/livechat/widget/messages', [
            'website_key' => $siteB->public_key,
            'visitor_token' => $initB['visitor_token'],
            'body' => 'Question on Beta',
        ], ['Origin' => 'https://beta.io'])->assertOk();

        $this->assertEquals(1, ChatConversation::withoutGlobalScopes()->where('website_id', $siteA->id)->count());
        $this->assertEquals(1, ChatConversation::withoutGlobalScopes()->where('website_id', $siteB->id)->count());

        // Scenario 10: Existing Team Chat remains completely operational
        $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id])
            ->get('/chat?mode=team')
            ->assertOk();

        $channel = ChatChannel::withoutGlobalScopes()->where('org_id', $this->acme->id)->first();
        if (! $channel) {
            $this->actingAs($this->alex)
                ->withSession(['current_org_id' => $this->acme->id])
                ->post('/chat/channels', ['name' => 'general', 'type' => 'channel'])
                ->assertRedirect();
            $channel = ChatChannel::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        }

        $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id])
            ->post("/chat/channels/{$channel->id}/messages", ['body' => 'Team chat check'])
            ->assertRedirect();
    }

    public function test_website_scanning_for_knowledge_base_ssrf_resync_and_ai_retrieval(): void
    {
        $service = app(LiveChatService::class);
        $site = $service->createWebsiteWithDefaults($this->acme, [
            'name' => 'Acme Docs Site',
            'url' => 'https://acme-docs.example.com',
            'domain' => 'acme-docs.example.com',
        ]);

        $pricingVersion = 'Enterprise plan starts at $299 per month with SSO and dedicated SLA.';

        Http::fake(function ($request) use (&$pricingVersion) {
            $url = $request->url();
            if ($url === 'https://acme-docs.example.com/sitemap.xml') {
                return Http::response(
                    '<?xml version="1.0" encoding="UTF-8"?><urlset><url><loc>https://acme-docs.example.com/faq</loc></url></urlset>',
                    200,
                    ['Content-Type' => 'application/xml']
                );
            }
            if ($url === 'https://acme-docs.example.com' || $url === 'https://acme-docs.example.com/') {
                return Http::response(
                    '<html><head><title>Acme Platform Overview</title><meta name="description" content="Cloud CRM and automation suite."></head>'
                    .'<body><nav><a href="/pricing">Pricing</a><a href="https://external-site.org/promo">External</a></nav>'
                    .'<main><h1>Welcome to Acme Platform</h1><p>Modrix-powered CRM helps revenue teams close deals faster with unified live support and pipeline automation.</p></main>'
                    .'<footer>Copyright Acme</footer><script>window.secret=1;</script></body></html>',
                    200,
                    ['Content-Type' => 'text/html; charset=UTF-8']
                );
            }
            if ($url === 'https://acme-docs.example.com/pricing') {
                return Http::response(
                    "<html><head><title>Acme Pricing & Plans</title></head><body><main><h1>Pricing Plans</h1><p>{$pricingVersion}</p><p>Starter plan is $49 per month for up to 5 support agents.</p></main></body></html>",
                    200,
                    ['Content-Type' => 'text/html; charset=UTF-8']
                );
            }
            if ($url === 'https://acme-docs.example.com/faq') {
                return Http::response(
                    '<html><head><title>Frequently Asked Questions</title></head><body><main><h1>Support FAQ</h1><p>How fast is onboarding? Most workspaces go live in under 15 minutes using the embeddable JavaScript widget.</p></main></body></html>',
                    200,
                    ['Content-Type' => 'text/html; charset=UTF-8']
                );
            }

            return Http::response('Not Found', 404);
        });

        // 1. Block SSRF attempts against loopback / cloud metadata IPs
        $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id])
            ->postJson('/livechat/knowledge-base/scan', [
                'target_url' => 'http://169.254.169.254/latest/meta-data/',
                'scan_mode' => 'single_page',
            ])
            ->assertStatus(422);

        $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id])
            ->postJson('/livechat/knowledge-base/scan', [
                'target_url' => 'http://localhost:8080/internal',
                'scan_mode' => 'single_page',
            ])
            ->assertStatus(422);

        // 2. Crawl website + sitemap into Knowledge Base without duplicating or following external domains
        $scanRes = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id])
            ->postJson('/livechat/knowledge-base/scan', [
                'website_id' => $site->id,
                'target_url' => 'https://acme-docs.example.com',
                'scan_mode' => 'crawl',
                'max_pages' => 10,
                'default_category' => 'Auto',
                'auto_publish' => true,
                'is_public' => true,
            ])
            ->assertOk()
            ->json();

        $this->assertTrue($scanRes['ok']);
        $this->assertEquals(3, $scanRes['scan']['articles_created']);
        $this->assertEquals(1, ChatKbScan::withoutGlobalScopes()->where('org_id', $this->acme->id)->count());

        $pricingArticle = ChatKbArticle::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('source_url', 'https://acme-docs.example.com/pricing')
            ->firstOrFail();

        $this->assertEquals('website_scan', $pricingArticle->source_type);
        $this->assertEquals('Pricing & Plans', $pricingArticle->category);
        $this->assertStringContainsString('$299 per month', $pricingArticle->content);
        $this->assertStringNotContainsString('window.secret', $pricingArticle->content);

        // 3. Re-running scan with identical HTML marks all 3 pages unchanged (0 duplicates)
        $rescanSame = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id])
            ->postJson('/livechat/knowledge-base/scan', [
                'website_id' => $site->id,
                'target_url' => 'https://acme-docs.example.com',
                'scan_mode' => 'crawl',
                'max_pages' => 10,
            ])
            ->assertOk()
            ->json();

        $this->assertEquals(0, $rescanSame['scan']['articles_created']);
        $this->assertEquals(3, $rescanSame['scan']['articles_unchanged']);

        // 4. Single-article re-sync updates KB article when live webpage changes
        $pricingVersion = 'Enterprise plan updated to $349 per month with unlimited workspaces and 24/7 SLA.';

        $resyncRes = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id])
            ->postJson("/livechat/knowledge-base/{$pricingArticle->id}/resync")
            ->assertOk()
            ->json();

        $this->assertEquals('updated', $resyncRes['status']);
        $this->assertStringContainsString('$349 per month', $pricingArticle->fresh()->content);

        // 5. Relevance-ranked AI KB retrieval prioritizes the scanned pricing article
        $snippets = $service->retrieveRelevantKbSnippets($this->acme->id, $site->id, 'What are your pricing plans for enterprise?', 2);
        $this->assertStringContainsString('Acme Pricing & Plans', $snippets);
        $this->assertStringContainsString('$349 per month', $snippets);
    }

    public function test_cannot_send_unless_assigned_to_me_and_takeover_from_ai_and_live_agent(): void
    {
        $service = app(LiveChatService::class);
        $service->ensureWorkspaceDefaults($this->acme, $this->alex);

        $site = $service->createWebsiteWithDefaults($this->acme, [
            'name' => 'Acme AI & Routing Site',
            'url' => 'https://chat.acme.com',
            'domain' => 'acme.com',
            'routing_mode' => 'manual',
            'ai_enabled' => false,
        ]);

        $init = $this->postJson('/livechat/widget/init', [
            'website_key' => $site->public_key,
            'page_url' => 'https://chat.acme.com',
        ], ['Origin' => 'https://chat.acme.com'])->assertOk()->json();

        $msg = $this->postJson('/livechat/widget/messages', [
            'website_key' => $site->public_key,
            'visitor_token' => $init['visitor_token'],
            'body' => 'Hello, is anyone available?',
        ], ['Origin' => 'https://chat.acme.com'])->assertOk()->json();

        $convId = $msg['conversation_id'];
        $conv = ChatConversation::withoutGlobalScopes()->findOrFail($convId);
        $this->assertNull($conv->assigned_agent_id);

        // 1. Unassigned conversation: neither public reply nor internal note nor typing allowed
        $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id])
            ->postJson("/livechat/conversations/{$convId}/messages", ['body' => 'Trying to reply unassigned'])
            ->assertStatus(403)
            ->assertJsonPath('code', 'UNASSIGNED_LOCKED');

        $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id])
            ->postJson("/livechat/conversations/{$convId}/typing", ['typing' => true])
            ->assertStatus(403);

        // 2. Alex assigns conversation to himself -> Alex can send, Maya is blocked
        $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id])
            ->postJson("/livechat/conversations/{$convId}/assign", ['action' => 'assign_me'])
            ->assertOk();

        $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id])
            ->postJson("/livechat/conversations/{$convId}/messages", ['body' => 'Hi! Alex here.'])
            ->assertOk();

        $this->actingAs($this->maya)
            ->withSession(['current_org_id' => $this->acme->id])
            ->postJson("/livechat/conversations/{$convId}/messages", ['body' => 'Maya trying while assigned to Alex'])
            ->assertStatus(403)
            ->assertJsonPath('code', 'ASSIGNED_OTHER_LOCKED');

        // 3. Maya takes over from Live Agent (Alex) -> Maya becomes owner and can send, Alex is now blocked
        $takeoverAgentRes = $this->actingAs($this->maya)
            ->withSession(['current_org_id' => $this->acme->id])
            ->postJson("/livechat/conversations/{$convId}/assign", ['action' => 'take_over'])
            ->assertOk()
            ->json();

        $this->assertEquals($this->maya->id, $takeoverAgentRes['conversation']['assigned_agent_id']);

        $this->actingAs($this->maya)
            ->withSession(['current_org_id' => $this->acme->id])
            ->postJson("/livechat/conversations/{$convId}/messages", ['body' => 'Hi! Maya taking over for Alex.'])
            ->assertOk();

        $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id])
            ->postJson("/livechat/conversations/{$convId}/messages", ['body' => 'Alex blocked after takeover'])
            ->assertStatus(403);

        // 4. AI Active lock: when AI is active on conversation, even assigned agent cannot send until Take Over from AI
        $conv->update(['ai_active' => true]);

        $this->actingAs($this->maya)
            ->withSession(['current_org_id' => $this->acme->id])
            ->postJson("/livechat/conversations/{$convId}/messages", ['body' => 'Maya blocked while AI active'])
            ->assertStatus(403)
            ->assertJsonPath('code', 'AI_ACTIVE_LOCKED');

        // Alex clicks Take Over from AI -> pauses AI + assigns conversation to Alex -> Alex can send!
        $takeoverAiRes = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id])
            ->postJson("/livechat/conversations/{$convId}/assign", ['action' => 'take_over'])
            ->assertOk()
            ->json();

        $this->assertFalse($takeoverAiRes['conversation']['ai_active']);
        $this->assertEquals($this->alex->id, $takeoverAiRes['conversation']['assigned_agent_id']);

        $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id])
            ->postJson("/livechat/conversations/{$convId}/messages", ['body' => 'Alex took over from AI and replied!'])
            ->assertOk();
    }

    public function test_online_meeting_integrations_create_or_schedule_zoom_google_meet_and_teams(): void
    {
        $service = app(LiveChatService::class);
        $service->ensureWorkspaceDefaults($this->acme, $this->alex);

        $site = $service->createWebsiteWithDefaults($this->acme, [
            'name' => 'Acme Meeting Site',
            'url' => 'https://meet.acme.com',
            'domain' => 'acme.com',
        ]);

        $init = $this->postJson('/livechat/widget/init', [
            'website_key' => $site->public_key,
            'page_url' => 'https://meet.acme.com',
        ], ['Origin' => 'https://meet.acme.com'])->assertOk()->json();

        $msg = $this->postJson('/livechat/widget/messages', [
            'website_key' => $site->public_key,
            'visitor_token' => $init['visitor_token'],
            'body' => 'Can we hop on a video call?',
        ], ['Origin' => 'https://meet.acme.com'])->assertOk()->json();

        $convId = $msg['conversation_id'];

        // Provision & verify all 3 online meeting providers: Zoom, Google Meet, Microsoft Teams
        foreach ([
            'zoom' => 'zoom.us/j/',
            'google_meet' => 'meet.google.com/',
            'microsoft_teams' => 'teams.microsoft.com/l/meetup-join/',
        ] as $provider => $expectedUrlFragment) {
            $res = $this->actingAs($this->alex)
                ->withSession(['current_org_id' => $this->acme->id])
                ->postJson('/calendar/online-meetings', [
                    'provider' => $provider,
                    'title' => "Live Demo ({$provider})",
                    'instant' => true,
                    'duration_minutes' => 30,
                    'conversation_id' => $convId,
                ])
                ->assertOk()
                ->json();

            $this->assertEquals($provider, $res['meeting']['provider']);
            $this->assertStringContainsString($expectedUrlFragment, $res['meeting']['join_url']);
            $this->assertNotEmpty($res['meeting']['meeting_id']);
            $this->assertNotNull($res['event_id']);
        }

        // Verify meeting invite messages were posted into the Live Chat conversation
        $convMessages = \App\Models\ChatConversationMessage::withoutGlobalScopes()
            ->where('conversation_id', $convId)
            ->pluck('body')
            ->implode("\n");

        $this->assertStringContainsString('Zoom Meeting', $convMessages);
        $this->assertStringContainsString('Google Meet', $convMessages);
        $this->assertStringContainsString('Microsoft Teams', $convMessages);
    }
}

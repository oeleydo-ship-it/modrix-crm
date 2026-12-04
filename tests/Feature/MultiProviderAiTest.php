<?php

namespace Tests\Feature;

use App\Models\Organization;
use App\Models\PlatformSetting;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class MultiProviderAiTest extends TestCase
{
    use RefreshDatabase;

    private User $superAdmin;

    private User $admin;

    private User $member;

    private User $viewer;

    private Organization $acme;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed();
        TenantContext::clear();

        $this->superAdmin = User::where('email', 'superadmin@modrixcrm.io')->firstOrFail();
        $this->admin = User::where('email', 'maya@modrixcrm.io')->firstOrFail();
        $this->member = User::where('email', 'liam@modrixcrm.io')->firstOrFail();
        $this->viewer = User::where('email', 'noah@modrixcrm.io')->firstOrFail();
        $this->acme = Organization::where('slug', 'acme-corp')->firstOrFail();
    }

    protected function tearDown(): void
    {
        TenantContext::clear();
        parent::tearDown();
    }

    /**
     * @return array<string, array<string, mixed>>
     */
    private function allProvidersPayload(array $overrides = []): array
    {
        $base = [
            'claude' => [
                'enabled' => true,
                'api_key' => 'sk-ant-secret-claude-1234',
                'model' => 'claude-sonnet-4-20250514',
                'base_url' => 'https://api.anthropic.com/v1/messages',
            ],
            'openai' => [
                'enabled' => true,
                'api_key' => 'sk-openai-secret-5678',
                'model' => 'gpt-4o-mini',
                'base_url' => 'https://api.openai.com/v1/chat/completions',
            ],
            'deepseek' => [
                'enabled' => true,
                'api_key' => 'sk-deepseek-secret-9012',
                'model' => 'deepseek-chat',
                'base_url' => 'https://api.deepseek.com/v1/chat/completions',
            ],
            'kimi' => [
                'enabled' => true,
                'api_key' => 'sk-kimi-secret-3456',
                'model' => 'kimi-k3',
                'base_url' => 'https://api.moonshot.ai/v1/chat/completions',
            ],
            'gemini' => [
                'enabled' => true,
                'api_key' => 'AIzaGeminiSecretKey7890',
                'model' => 'gemini-2.0-flash',
                'base_url' => 'https://generativelanguage.googleapis.com/v1beta',
            ],
        ];

        foreach ($overrides as $provider => $fields) {
            $base[$provider] = array_merge($base[$provider], $fields);
        }

        return $base;
    }

    public function test_superadmin_saves_all_five_providers_encrypts_masks_preserves_clears_and_blocks_non_superadmin(): void
    {
        // Non-superadmin blocked (403)
        $nonSuper = $this->actingAs($this->admin)->withSession(['current_org_id' => $this->acme->id]);
        $nonSuper->patch('/superadmin/settings/ai', [
            'enabled' => true,
            'default_provider' => 'claude',
            'allow_workspace_override' => true,
            'temperature' => 0.4,
            'max_tokens' => 1024,
            'providers' => $this->allProvidersPayload(),
        ])->assertForbidden();
        $nonSuper->postJson('/superadmin/settings/ai/test', ['provider' => 'claude'])->assertForbidden();

        // Superadmin saves all 5 providers
        $acting = $this->actingAs($this->superAdmin);
        $acting->patch('/superadmin/settings/ai', [
            'enabled' => true,
            'default_provider' => 'claude',
            'allow_workspace_override' => true,
            'temperature' => 0.3,
            'max_tokens' => 1500,
            'system_prompt_prefix' => 'Always be concise.',
            'providers' => $this->allProvidersPayload(),
        ])->assertRedirect()->assertSessionHas('success');

        // Verify keys are encrypted in platform_settings table
        $expectedKeys = [
            'ai.claude_api_key' => 'sk-ant-secret-claude-1234',
            'ai.openai_api_key' => 'sk-openai-secret-5678',
            'ai.deepseek_api_key' => 'sk-deepseek-secret-9012',
            'ai.kimi_api_key' => 'sk-kimi-secret-3456',
            'ai.gemini_api_key' => 'AIzaGeminiSecretKey7890',
        ];

        foreach ($expectedKeys as $settingKey => $plainSecret) {
            $row = PlatformSetting::where('key', $settingKey)->firstOrFail();
            $this->assertTrue($row->is_encrypted);
            $this->assertNotSame($plainSecret, $row->value);
            $this->assertSame($plainSecret, Crypt::decryptString((string) $row->value));
            $this->assertSame($plainSecret, PlatformSetting::getValue($settingKey));
        }

        // Verify masked previews on GET /superadmin/settings?tab=ai (never expose raw secret)
        $response = $acting->get('/superadmin/settings?tab=ai')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('SuperAdmin/Settings')
                ->where('ai.enabled', true)
                ->where('ai.default_provider', 'claude')
                ->where('ai.allow_workspace_override', true)
                ->has('ai.providers', 5)
                ->where('ai.providers.0.id', 'claude')
                ->where('ai.providers.0.has_key', true)
                ->where('ai.providers.0.key_preview', fn ($v) => str_starts_with($v, '••••') && str_ends_with($v, '1234'))
                ->where('ai.providers.3.id', 'kimi')
                ->where('ai.providers.3.model', 'kimi-k3')
                ->where('ai.providers.3.has_key', true)
                ->where('ai.providers.3.key_preview', fn ($v) => str_starts_with($v, '••••') && str_ends_with($v, '3456'))
            );

        $body = $response->getContent();
        foreach ($expectedKeys as $plainSecret) {
            $this->assertStringNotContainsString($plainSecret, $body);
        }

        // Blank api_key preserves existing secrets; clear_api_key clears deepseek key
        $acting->patch('/superadmin/settings/ai', [
            'enabled' => true,
            'default_provider' => 'kimi',
            'allow_workspace_override' => false,
            'temperature' => 0.5,
            'max_tokens' => 2048,
            'providers' => $this->allProvidersPayload([
                'claude' => ['api_key' => ''],
                'openai' => ['api_key' => '••••5678'],
                'deepseek' => ['api_key' => '', 'clear_api_key' => true],
                'kimi' => ['api_key' => null],
                'gemini' => ['api_key' => ''],
            ]),
        ])->assertRedirect()->assertSessionHas('success');

        $this->assertSame('sk-ant-secret-claude-1234', PlatformSetting::getValue('ai.claude_api_key'));
        $this->assertSame('sk-openai-secret-5678', PlatformSetting::getValue('ai.openai_api_key'));
        $this->assertSame('', (string) PlatformSetting::getValue('ai.deepseek_api_key', ''));
        $this->assertSame('sk-kimi-secret-3456', PlatformSetting::getValue('ai.kimi_api_key'));
        $this->assertSame('AIzaGeminiSecretKey7890', PlatformSetting::getValue('ai.gemini_api_key'));
    }

    public function test_superadmin_ai_test_endpoint_formats_requests_for_all_five_providers_and_reports_errors(): void
    {
        Http::fake([
            'https://api.anthropic.com/v1/messages' => Http::response([
                'content' => [['type' => 'text', 'text' => 'OK from Claude']],
            ], 200),
            'https://api.openai.com/v1/chat/completions' => Http::response([
                'choices' => [['message' => ['content' => 'OK from OpenAI']]],
            ], 200),
            'https://api.deepseek.com/v1/chat/completions' => Http::response([
                'choices' => [['message' => ['content' => 'OK from DeepSeek']]],
            ], 200),
            'https://api.moonshot.ai/v1/chat/completions' => function (\Illuminate\Http\Client\Request $request) {
                if ($request->hasHeader('Authorization', 'Bearer bad-key')) {
                    return Http::response([
                        'error' => ['message' => 'Invalid Moonshot API key'],
                    ], 401);
                }

                return Http::response([
                    'choices' => [['message' => ['content' => 'OK from Kimi K3']]],
                ], 200);
            },
            'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent*' => Http::response([
                'candidates' => [['content' => ['parts' => [['text' => 'OK from Gemini']]]]],
            ], 200),
        ]);

        $acting = $this->actingAs($this->superAdmin);

        $acting->postJson('/superadmin/settings/ai/test', [
            'provider' => 'claude',
            'api_key' => 'sk-ant-test-key',
            'model' => 'claude-sonnet-4-20250514',
        ])->assertOk()->assertJson([
            'ok' => true,
            'provider' => 'claude',
            'model' => 'claude-sonnet-4-20250514',
            'reply' => 'OK from Claude',
        ]);

        $acting->postJson('/superadmin/settings/ai/test', [
            'provider' => 'openai',
            'api_key' => 'sk-openai-test-key',
            'model' => 'gpt-4o-mini',
        ])->assertOk()->assertJson([
            'ok' => true,
            'provider' => 'openai',
            'reply' => 'OK from OpenAI',
        ]);

        $acting->postJson('/superadmin/settings/ai/test', [
            'provider' => 'deepseek',
            'api_key' => 'sk-deepseek-test-key',
            'model' => 'deepseek-chat',
        ])->assertOk()->assertJson([
            'ok' => true,
            'provider' => 'deepseek',
            'reply' => 'OK from DeepSeek',
        ]);

        $acting->postJson('/superadmin/settings/ai/test', [
            'provider' => 'kimi',
            'api_key' => 'sk-kimi-test-key',
            'model' => 'kimi-k3',
        ])->assertOk()->assertJson([
            'ok' => true,
            'provider' => 'kimi',
            'model' => 'kimi-k3',
            'reply' => 'OK from Kimi K3',
        ]);

        $acting->postJson('/superadmin/settings/ai/test', [
            'provider' => 'gemini',
            'api_key' => 'AIzaGeminiTestKey',
            'model' => 'gemini-2.0-flash',
        ])->assertOk()->assertJson([
            'ok' => true,
            'provider' => 'gemini',
            'model' => 'gemini-2.0-flash',
            'reply' => 'OK from Gemini',
        ]);

        Http::assertSent(fn ($req) => $req->url() === 'https://api.anthropic.com/v1/messages'
            && $req->hasHeader('x-api-key', 'sk-ant-test-key')
            && $req->hasHeader('anthropic-version', '2023-06-01')
            && $req['model'] === 'claude-sonnet-4-20250514');

        Http::assertSent(fn ($req) => $req->url() === 'https://api.openai.com/v1/chat/completions'
            && $req->hasHeader('Authorization', 'Bearer sk-openai-test-key')
            && $req['model'] === 'gpt-4o-mini');

        Http::assertSent(fn ($req) => $req->url() === 'https://api.deepseek.com/v1/chat/completions'
            && $req->hasHeader('Authorization', 'Bearer sk-deepseek-test-key')
            && $req['model'] === 'deepseek-chat');

        Http::assertSent(fn ($req) => $req->url() === 'https://api.moonshot.ai/v1/chat/completions'
            && $req->hasHeader('Authorization', 'Bearer sk-kimi-test-key')
            && $req['model'] === 'kimi-k3');

        Http::assertSent(fn ($req) => str_starts_with(
            $req->url(),
            'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=AIzaGeminiTestKey'
        ));

        // Upstream error reporting
        $acting->postJson('/superadmin/settings/ai/test', [
            'provider' => 'kimi',
            'api_key' => 'bad-key',
            'model' => 'kimi-k3',
        ])->assertOk()->assertJson([
            'ok' => false,
            'provider' => 'kimi',
            'error' => 'Invalid Moonshot API key',
        ]);
    }

    public function test_workspace_admin_connects_to_superadmin_ai_without_leaking_keys_and_routes_ai_chat(): void
    {
        $this->actingAs($this->superAdmin)->patch('/superadmin/settings/ai', [
            'enabled' => true,
            'default_provider' => 'openai',
            'allow_workspace_override' => true,
            'temperature' => 0.4,
            'max_tokens' => 1024,
            'providers' => $this->allProvidersPayload(),
        ])->assertRedirect();

        $workspaceAdmin = $this->actingAs($this->admin)
            ->withSession(['current_org_id' => $this->acme->id]);

        // Connect workspace to SuperAdmin AI API selecting Kimi K3
        $workspaceAdmin->patch('/settings/ai-connection', [
            'mode' => 'superadmin',
            'provider' => 'kimi',
            'model' => 'kimi-k3',
        ])->assertRedirect()->assertSessionHas('success');

        // GET /settings shares aiConnection WITHOUT leaking any raw SuperAdmin secret
        $settingsResponse = $workspaceAdmin->get('/settings')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Settings/Index')
                ->where('aiConnection.platform_enabled', true)
                ->where('aiConnection.allow_workspace_override', true)
                ->where('aiConnection.workspace.mode', 'superadmin')
                ->where('aiConnection.workspace.connected', true)
                ->where('aiConnection.workspace.provider', 'kimi')
                ->where('aiConnection.workspace.model', 'kimi-k3')
                ->has('aiConnection.superadmin_providers', 5)
            );

        $rawHtml = $settingsResponse->getContent();
        foreach ([
            'sk-ant-secret-claude-1234',
            'sk-openai-secret-5678',
            'sk-deepseek-secret-9012',
            'sk-kimi-secret-3456',
            'AIzaGeminiSecretKey7890',
        ] as $secret) {
            $this->assertStringNotContainsString($secret, $rawHtml);
        }

        // Test workspace AI connection + AI chat via SuperAdmin Kimi K3 credentials
        Http::fake([
            'https://api.moonshot.ai/v1/chat/completions' => Http::sequence()
                ->push(['choices' => [['message' => ['content' => 'OK']]]], 200)
                ->push(['choices' => [['message' => ['content' => 'Kimi K3 CRM analysis ready.']]]], 200),
        ]);

        $workspaceAdmin->postJson('/settings/ai-connection/test', [
            'mode' => 'superadmin',
            'provider' => 'kimi',
            'model' => 'kimi-k3',
        ])->assertOk()->assertJson([
            'ok' => true,
            'source' => 'superadmin',
            'provider' => 'kimi',
            'model' => 'kimi-k3',
            'reply' => 'OK',
        ]);

        $workspaceAdmin->postJson('/ai/chat', [
            'message' => 'Summarize our open deals.',
            'context_type' => 'organization',
        ])->assertOk()
            ->assertJsonPath('assistantMessage.content', 'Kimi K3 CRM analysis ready.')
            ->assertJsonPath('assistantMessage.metadata.provider', 'kimi')
            ->assertJsonPath('assistantMessage.metadata.model', 'kimi-k3');

        Http::assertSent(fn ($req) => $req->url() === 'https://api.moonshot.ai/v1/chat/completions'
            && $req->hasHeader('Authorization', 'Bearer sk-kimi-secret-3456')
            && $req['model'] === 'kimi-k3');
    }

    public function test_workspace_custom_byok_override_enforcement_disabled_fallback_and_rbac(): void
    {
        $this->actingAs($this->superAdmin)->patch('/superadmin/settings/ai', [
            'enabled' => true,
            'default_provider' => 'openai',
            'allow_workspace_override' => true,
            'temperature' => 0.4,
            'max_tokens' => 1024,
            'providers' => $this->allProvidersPayload(),
        ])->assertRedirect();

        // Member & Viewer receive 403 on workspace ai-connection endpoints
        foreach ([$this->member, $this->viewer] as $nonAdmin) {
            $acting = $this->actingAs($nonAdmin)->withSession(['current_org_id' => $this->acme->id]);
            $acting->patch('/settings/ai-connection', [
                'mode' => 'superadmin',
                'provider' => 'openai',
            ])->assertForbidden();
            $acting->postJson('/settings/ai-connection/test', [
                'mode' => 'superadmin',
                'provider' => 'openai',
            ])->assertForbidden();
        }

        $workspaceAdmin = $this->actingAs($this->admin)
            ->withSession(['current_org_id' => $this->acme->id]);

        // Custom BYOK saves encrypted key and routes chat using workspace key
        $workspaceAdmin->patch('/settings/ai-connection', [
            'mode' => 'custom',
            'provider' => 'claude',
            'model' => 'claude-3-7-sonnet-latest',
            'custom_api_key' => 'sk-ant-workspace-byok-9999',
        ])->assertRedirect()->assertSessionHas('success');

        $storedConn = $this->acme->fresh()->settings['ai_connection'] ?? [];
        $this->assertSame('custom', $storedConn['mode']);
        $this->assertNotSame('sk-ant-workspace-byok-9999', $storedConn['custom_api_key_encrypted']);
        $this->assertSame(
            'sk-ant-workspace-byok-9999',
            Crypt::decryptString((string) $storedConn['custom_api_key_encrypted'])
        );

        Http::fake([
            'https://api.anthropic.com/v1/messages' => Http::sequence()
                ->push(['content' => [['type' => 'text', 'text' => 'BYOK OK']]], 200)
                ->push(['content' => [['type' => 'text', 'text' => 'Reply from workspace Claude BYOK']]], 200),
        ]);

        $workspaceAdmin->postJson('/settings/ai-connection/test', [
            'mode' => 'custom',
            'provider' => 'claude',
            'model' => 'claude-3-7-sonnet-latest',
        ])->assertOk()->assertJson([
            'ok' => true,
            'source' => 'custom',
            'provider' => 'claude',
            'model' => 'claude-3-7-sonnet-latest',
            'reply' => 'BYOK OK',
        ]);

        $workspaceAdmin->postJson('/ai/chat', [
            'message' => 'Draft a follow-up.',
            'context_type' => 'organization',
        ])->assertOk()
            ->assertJsonPath('assistantMessage.content', 'Reply from workspace Claude BYOK')
            ->assertJsonPath('assistantMessage.metadata.provider', 'claude');

        Http::assertSent(fn ($req) => $req->url() === 'https://api.anthropic.com/v1/messages'
            && $req->hasHeader('x-api-key', 'sk-ant-workspace-byok-9999'));

        // When SuperAdmin disables allow_workspace_override, custom mode is blocked
        $this->actingAs($this->superAdmin)->patch('/superadmin/settings/ai', [
            'enabled' => true,
            'default_provider' => 'openai',
            'allow_workspace_override' => false,
            'temperature' => 0.4,
            'max_tokens' => 1024,
            'providers' => $this->allProvidersPayload(),
        ])->assertRedirect();

        $this->actingAs($this->admin)
            ->withSession(['current_org_id' => $this->acme->id])
            ->patch('/settings/ai-connection', [
                'mode' => 'custom',
                'provider' => 'claude',
                'custom_api_key' => 'sk-ant-another-byok',
            ])->assertSessionHasErrors('mode');

        $this->actingAs($this->admin)
            ->withSession(['current_org_id' => $this->acme->id])
            ->postJson('/settings/ai-connection/test', [
                'mode' => 'custom',
                'provider' => 'claude',
                'custom_api_key' => 'sk-ant-another-byok',
            ])->assertOk()->assertJson([
                'ok' => false,
                'source' => 'custom',
            ]);

        // Disabled mode uses deterministic local fallback without additional external HTTP calls
        $this->actingAs($this->admin)
            ->withSession(['current_org_id' => $this->acme->id])
            ->patch('/settings/ai-connection', [
                'mode' => 'disabled',
            ])->assertRedirect()->assertSessionHas('success');

        $this->actingAs($this->admin)
            ->withSession(['current_org_id' => $this->acme->id])
            ->postJson('/ai/chat', [
                'message' => 'Outline next steps.',
                'context_type' => 'organization',
            ])->assertOk()
            ->assertJsonPath('assistantMessage.metadata.provider', 'disabled');

        // Only the 2 earlier BYOK requests (test + chat) were sent; disabled mode sent none.
        Http::assertSentCount(2);
    }
}

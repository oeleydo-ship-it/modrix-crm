<?php

namespace Tests\Feature;

use App\Models\AiConversation;
use App\Models\AiInsight;
use App\Models\ApiKey;
use App\Models\Contact;
use App\Models\Deal;
use App\Models\Organization;
use App\Models\Project;
use App\Models\Task;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AiAndApiTest extends TestCase
{
    use RefreshDatabase;

    private Organization $acme;

    private Organization $starter;

    private User $alex;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed();
        TenantContext::clear();

        $this->acme = Organization::where('slug', 'acme-corp')->firstOrFail();
        $this->starter = Organization::where('slug', 'starter-labs')->firstOrFail();
        $this->alex = User::where('email', 'alex@modrixcrm.io')->firstOrFail();
    }

    protected function tearDown(): void
    {
        TenantContext::clear();
        parent::tearDown();
    }

    public function test_ai_chat_consumes_credits_and_rejects_with_422_when_exhausted(): void
    {
        $initialUsed = $this->acme->ai_credits_used;
        $deal = Deal::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();

        $acting = $this->actingAs($this->alex)->withSession(['current_org_id' => $this->acme->id]);

        // First chat turn consumes 1 credit
        $response = $acting->postJson('/ai/chat', [
            'message' => 'What are the key risks on this deal?',
            'context_type' => 'deal',
            'context_id' => $deal->id,
        ]);

        $response->assertOk()
            ->assertJsonStructure([
                'conversation' => ['id', 'title', 'messages'],
                'userMessage' => ['id', 'role', 'content'],
                'assistantMessage' => ['id', 'role', 'content'],
                'aiQuota' => ['used', 'limit', 'remaining'],
            ])
            ->assertJsonPath('userMessage.role', 'user')
            ->assertJsonPath('assistantMessage.role', 'assistant')
            ->assertJsonPath('aiQuota.used', $initialUsed + 1);

        $conversationId = $response->json('conversation.id');
        $this->assertSame($initialUsed + 1, $this->acme->fresh()->ai_credits_used);

        // Follow-up in same conversation consumes 1 more credit
        $followUp = $acting->postJson('/ai/chat', [
            'message' => 'Draft a follow-up email.',
            'conversation_id' => $conversationId,
        ]);

        $followUp->assertOk()
            ->assertJsonPath('conversation.id', $conversationId)
            ->assertJsonPath('aiQuota.used', $initialUsed + 2);

        $conversation = AiConversation::withoutGlobalScopes()->findOrFail($conversationId);
        $this->assertSame(4, $conversation->messages()->withoutGlobalScopes()->count());

        // Exhaust credits and verify 422 rejection
        $this->acme->update(['ai_credits_used' => $this->acme->ai_credits_limit]);

        $acting->postJson('/ai/chat', [
            'message' => 'Should fail due to quota',
        ])->assertStatus(422)
            ->assertJsonStructure(['message', 'errors']);

        $this->assertSame($this->acme->ai_credits_limit, $this->acme->fresh()->ai_credits_used);
        $this->assertSame(4, $conversation->messages()->withoutGlobalScopes()->count());
    }

    public function test_score_deal_generate_project_plan_and_scan_dismiss_insights(): void
    {
        $deal = Deal::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('stage', 'won')
            ->firstOrFail();
        $deal->update(['ai_win_score' => null]);

        $project = Project::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();

        $acting = $this->actingAs($this->alex)->withSession(['current_org_id' => $this->acme->id]);

        // 1. scoreDeal (cost = 1)
        $usedBefore = $this->acme->ai_credits_used;
        $scoreRes = $acting->postJson("/ai/deals/{$deal->id}/score");
        $scoreRes->assertOk()
            ->assertJsonPath('score', 100)
            ->assertJsonPath('aiQuota.used', $usedBefore + 1)
            ->assertJsonStructure(['deal', 'score', 'rationale', 'factors', 'aiQuota']);

        $this->assertSame(100, $deal->fresh()->ai_win_score);
        $this->assertSame($usedBefore + 1, $this->acme->fresh()->ai_credits_used);

        // 2. generateProjectPlan (cost = 2)
        $milestonesBefore = $project->milestones()->withoutGlobalScopes()->count();
        $tasksBefore = $project->tasks()->withoutGlobalScopes()->count();

        $planRes = $acting->postJson("/ai/projects/{$project->id}/generate-tasks");
        $planRes->assertOk()
            ->assertJsonPath('aiQuota.used', $usedBefore + 3)
            ->assertJsonStructure(['project', 'milestones', 'tasks', 'aiQuota']);

        $this->assertGreaterThan($milestonesBefore, $project->milestones()->withoutGlobalScopes()->count());
        $this->assertGreaterThan($tasksBefore, $project->tasks()->withoutGlobalScopes()->count());
        $this->assertSame($usedBefore + 3, $this->acme->fresh()->ai_credits_used);

        // If only 1 credit remains, generateProjectPlan (cost 2) rejects with 422
        $this->acme->update(['ai_credits_used' => $this->acme->ai_credits_limit - 1]);
        $acting->postJson("/ai/projects/{$project->id}/generate-tasks")->assertStatus(422);

        // Restore credits for scanWorkspaceInsights
        $this->acme->update(['ai_credits_used' => $usedBefore + 3]);

        // Create an overdue task so scanWorkspaceInsights reliably generates a new insight
        $overdueTask = Task::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'project_id' => $project->id,
            'title' => 'Overdue Security Signoff',
            'status' => 'in_progress',
            'priority' => 'urgent',
            'due_date' => now()->subDays(4)->toDateString(),
            'position' => 99,
        ]);

        // 3. scanWorkspaceInsights (cost = 1) + dismissInsight
        $scanRes = $acting->postJson('/ai/insights/scan');
        $scanRes->assertOk()
            ->assertJsonPath('aiQuota.used', $usedBefore + 4)
            ->assertJsonStructure(['message', 'created', 'insights', 'aiQuota']);

        $generatedInsight = AiInsight::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('entity_type', 'task')
            ->where('entity_id', $overdueTask->id)
            ->firstOrFail();

        $this->assertFalse($generatedInsight->dismissed);

        $acting->patch("/ai/insights/{$generatedInsight->id}/dismiss")->assertRedirect();
        $this->assertTrue($generatedInsight->fresh()->dismissed);
    }

    public function test_rest_api_v1_bearer_key_authentication_scopes_and_tenant_isolation(): void
    {
        // Missing token -> 401
        $this->getJson('/api/v1/contacts')->assertStatus(401);

        // Invalid token -> 401
        $this->withHeader('Authorization', 'Bearer mdx_live_invalid_token_xyz')
            ->getJson('/api/v1/contacts')
            ->assertStatus(401);

        // Valid Acme Corp key with scopes: contacts:read, contacts:write, deals:read, projects:read
        $acmeToken = 'mdx_live_9f2a_demo_secret_key_acme';

        // Missing tasks:read scope -> 403
        $this->withHeader('Authorization', "Bearer {$acmeToken}")
            ->getJson('/api/v1/tasks')
            ->assertStatus(403);

        // Valid scoped reads -> 200 and strictly scoped to Acme Corp
        $acmeContactsCount = Contact::withoutGlobalScopes()->where('org_id', $this->acme->id)->count();

        $contactsRes = $this->withHeader('Authorization', "Bearer {$acmeToken}")
            ->getJson('/api/v1/contacts');

        $contactsRes->assertOk()
            ->assertJsonPath('total', $acmeContactsCount);

        $acmeKey = ApiKey::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $this->assertNotNull($acmeKey->last_used_at);

        // Scoped write creates contact under Acme Corp
        $this->withHeader('Authorization', "Bearer {$acmeToken}")
            ->postJson('/api/v1/contacts', [
                'name' => 'API Created Contact',
                'email' => 'api.contact@acme-client.io',
                'lead_status' => 'qualified',
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.org_id', $this->acme->id)
            ->assertJsonPath('data.name', 'API Created Contact');

        $this->withHeader('Authorization', "Bearer {$acmeToken}")
            ->getJson('/api/v1/deals')
            ->assertOk()
            ->assertJsonPath('total', Deal::withoutGlobalScopes()->where('org_id', $this->acme->id)->count());

        $this->withHeader('Authorization', "Bearer {$acmeToken}")
            ->getJson('/api/v1/projects')
            ->assertOk()
            ->assertJsonPath('total', Project::withoutGlobalScopes()->where('org_id', $this->acme->id)->count());

        // Starter Labs key with tasks:read sees only Starter Labs tasks
        $starterToken = 'mdx_live_starter_tasks_key';
        ApiKey::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'name' => 'Starter Tasks Reader',
            'key_prefix' => 'mdx_live_star',
            'key_hash' => hash('sha256', $starterToken),
            'scopes' => ['tasks:read'],
        ]);

        $starterTasksCount = Task::withoutGlobalScopes()->where('org_id', $this->starter->id)->count();

        $this->withHeader('Authorization', "Bearer {$starterToken}")
            ->getJson('/api/v1/tasks')
            ->assertOk()
            ->assertJsonPath('total', $starterTasksCount);

        // Starter key lacks contacts:read -> 403
        $this->withHeader('Authorization', "Bearer {$starterToken}")
            ->getJson('/api/v1/contacts')
            ->assertStatus(403);
    }
}

<?php

namespace Tests\Feature;

use App\Models\Deal;
use App\Models\Organization;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class DealKanbanTest extends TestCase
{
    use RefreshDatabase;

    private Organization $acme;

    private User $alex;

    private User $noah;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed();
        TenantContext::clear();

        $this->acme = Organization::where('slug', 'acme-corp')->firstOrFail();
        $this->alex = User::where('email', 'alex@modrixcrm.io')->firstOrFail();
        $this->noah = User::where('email', 'noah@modrixcrm.io')->firstOrFail();
    }

    protected function tearDown(): void
    {
        TenantContext::clear();
        parent::tearDown();
    }

    private function makeDeal(string $title, string $stage, int $probability, int $position): Deal
    {
        return Deal::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'owner_id' => $this->alex->id,
            'title' => $title,
            'value' => 10000,
            'stage' => $stage,
            'probability' => $probability,
            'position' => $position,
        ]);
    }

    public function test_reorder_moves_deals_to_new_stage_with_default_probability_and_positions(): void
    {
        $a = $this->makeDeal('Kanban A', 'lead', 20, 1);
        $b = $this->makeDeal('Kanban B', 'lead', 20, 2);

        $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id])
            ->patch('/deals/reorder', [
                'stage' => 'proposal',
                'deal_ids' => [$b->id, $a->id],
                'reason' => 'Moving stage in test', 'activity_type' => 'note', 'activity_subject' => 'Stage move note',
            ])
            ->assertRedirect();

        $a->refresh();
        $b->refresh();
        $this->assertSame('proposal', $a->stage);
        $this->assertSame('proposal', $b->stage);
        $this->assertSame(60, $a->probability);
        $this->assertSame(60, $b->probability);
        $this->assertSame(1, $b->position);
        $this->assertSame(2, $a->position);
    }

    public function test_reorder_within_same_stage_preserves_custom_probability(): void
    {
        $a = $this->makeDeal('Kanban A', 'proposal', 55, 1);
        $b = $this->makeDeal('Kanban B', 'proposal', 70, 2);

        $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id])
            ->patch('/deals/reorder', [
                'stage' => 'proposal',
                'deal_ids' => [$b->id, $a->id],
            ])
            ->assertRedirect();

        $a->refresh();
        $b->refresh();
        $this->assertSame(55, $a->probability);
        $this->assertSame(70, $b->probability);
        $this->assertSame(2, $a->position);
        $this->assertSame(1, $b->position);
    }

    public function test_reorder_rejects_deal_from_another_organization(): void
    {
        $starter = Organization::where('slug', '!=', 'acme-corp')->firstOrFail();
        $foreign = Deal::withoutGlobalScopes()->create([
            'org_id' => $starter->id,
            'owner_id' => $this->alex->id,
            'title' => 'Foreign Deal',
            'value' => 5000,
            'stage' => 'lead',
            'probability' => 20,
            'position' => 1,
        ]);
        $own = $this->makeDeal('Kanban Own', 'lead', 20, 1);

        $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id])
            ->patch('/deals/reorder', [
                'stage' => 'qualified',
                'deal_ids' => [$own->id, $foreign->id],
            ])
            ->assertStatus(422);

        $own->refresh();
        $this->assertSame('lead', $own->stage);
    }

    public function test_viewer_cannot_reorder_deals(): void
    {
        $a = $this->makeDeal('Kanban A', 'lead', 20, 1);

        $this->actingAs($this->noah)
            ->withSession(['current_org_id' => $this->acme->id])
            ->patch('/deals/reorder', [
                'stage' => 'won',
                'deal_ids' => [$a->id],
            ])
            ->assertForbidden();

        $a->refresh();
        $this->assertSame('lead', $a->stage);
    }

    public function test_new_deals_are_appended_to_end_of_stage_and_index_is_position_ordered(): void
    {
        Deal::withoutGlobalScopes()->where('org_id', $this->acme->id)->delete();
        $acting = $this->actingAs($this->alex)->withSession(['current_org_id' => $this->acme->id]);

        $acting->post('/deals', ['title' => 'First Lead', 'value' => 1000, 'stage' => 'lead'])->assertRedirect();
        $acting->post('/deals', ['title' => 'Second Lead', 'value' => 2000, 'stage' => 'lead'])->assertRedirect();

        $first = Deal::withoutGlobalScopes()->where('org_id', $this->acme->id)->where('title', 'First Lead')->firstOrFail();
        $second = Deal::withoutGlobalScopes()->where('org_id', $this->acme->id)->where('title', 'Second Lead')->firstOrFail();
        $this->assertGreaterThan($first->position, $second->position);

        // Reverse positions directly, then the board must follow position order.
        $first->forceFill(['position' => $second->position + 10])->save();
        $acting->get('/deals')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Deals/Index')
                ->where('deals.0.id', $second->id)
            );
    }

    public function test_stage_change_via_select_appends_to_end_of_target_stage(): void
    {
        $existing = $this->makeDeal('Existing Won', 'won', 100, 7);
        $moving = $this->makeDeal('Moving Lead', 'lead', 20, 1);

        $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id])
            ->patch("/deals/{$moving->id}/stage", ['stage' => 'won', 'reason' => 'Moving stage in test', 'activity_type' => 'note', 'activity_subject' => 'Stage move note'])
            ->assertRedirect();

        $moving->refresh();
        $existing->refresh(); // positions in the target stage are renumbered 1..n
        $this->assertSame('won', $moving->stage);
        $this->assertSame(100, $moving->probability);
        $this->assertGreaterThan($existing->position, $moving->position);
    }

    public function test_kanban_drag_reorder_returns_json_without_page_reload(): void
    {
        $a = $this->makeDeal('Live A', 'lead', 20, 1);
        $b = $this->makeDeal('Live B', 'lead', 20, 2);

        $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id])
            ->patchJson('/deals/reorder', [
                'stage' => 'negotiation',
                'deal_ids' => [$b->id, $a->id],
                'reason' => 'Moving stage in test', 'activity_type' => 'note', 'activity_subject' => 'Stage move note',
            ])
            ->assertOk()
            ->assertJsonPath('stage', 'negotiation')
            ->assertJsonCount(2, 'deals');

        $this->assertSame('negotiation', $a->fresh()->stage);
        $this->assertSame(2, $a->fresh()->position);
        $this->assertSame(1, $b->fresh()->position);
    }
}

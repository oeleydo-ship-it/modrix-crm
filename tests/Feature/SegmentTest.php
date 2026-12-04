<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Deal;
use App\Models\Organization;
use App\Models\Segment;
use App\Models\Sequence;
use App\Models\SequenceEnrollment;
use App\Models\SequenceStep;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class SegmentTest extends TestCase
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

    public function test_segments_crud_and_index_kpis(): void
    {
        $acting = $this->actingAs($this->liam)
            ->withSession(['current_org_id' => $this->acme->id]);

        $acting->get('/segments')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Segments/Index')
                ->has('segments')
                ->has('kpis', fn (Assert $kpis) => $kpis
                    ->hasAll(['total', 'contactSegments', 'dealSegments', 'totalMatchedRecords'])
                )
                ->has('sequences')
                ->has('members')
            );

        $acting->post('/segments', [
            'name' => 'Qualified High Scorers',
            'description' => 'Leads with score >= 80.',
            'entity_type' => 'contact',
            'match_mode' => 'all',
            'rules' => [
                ['field' => 'lead_score', 'operator' => 'gte', 'value' => '80'],
                ['field' => 'lead_status', 'operator' => 'equals', 'value' => 'qualified'],
            ],
        ])->assertRedirect();

        $segment = Segment::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('name', 'Qualified High Scorers')
            ->firstOrFail();

        $this->assertNotNull($segment->last_evaluated_at);
        $this->assertSame(3, $segment->cached_count); // Marcus (81), Sophia (91), Hannah (85)

        $this->assertDatabaseHas('audit_logs', [
            'org_id' => $this->acme->id,
            'action' => 'segment.created',
            'resource_type' => 'segment',
            'resource_id' => $segment->id,
        ]);

        $acting->get("/segments/{$segment->id}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Segments/Show')
                ->where('segment.id', $segment->id)
                ->has('records', 3)
                ->has('sequences')
            );

        $acting->put("/segments/{$segment->id}", [
            'name' => 'All High Scorers',
            'description' => 'Updated rule.',
            'entity_type' => 'contact',
            'match_mode' => 'all',
            'rules' => [
                ['field' => 'lead_score', 'operator' => 'gte', 'value' => '90'],
            ],
        ])->assertRedirect();

        $segment->refresh();
        $this->assertSame('All High Scorers', $segment->name);
        $this->assertSame(2, $segment->cached_count); // Elena (94), Sophia (91)

        $acting->delete("/segments/{$segment->id}")->assertRedirect('/segments');
        $this->assertDatabaseMissing('segments', ['id' => $segment->id]);
    }

    public function test_all_and_any_rule_evaluation_for_contact_deal_and_company(): void
    {
        // Contact: ALL with contains & lte
        $contactSegmentAll = Segment::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'created_by' => $this->alex->id,
            'name' => 'Vanguard Low/Mid Contacts',
            'entity_type' => 'contact',
            'match_mode' => 'all',
            'rules' => [
                ['field' => 'email', 'operator' => 'contains', 'value' => 'vanguardcloud.io'],
                ['field' => 'lead_score', 'operator' => 'lte', 'value' => '85'],
            ],
        ]);
        $matchedAllContacts = $contactSegmentAll->evaluateQuery()->get();
        $this->assertCount(1, $matchedAllContacts);
        $this->assertSame('Marcus Vance', $matchedAllContacts->first()->name);
        $this->assertSame(1, $contactSegmentAll->cached_count);

        // Contact: ANY with equals / not_equals
        $contactSegmentAny = Segment::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'created_by' => $this->alex->id,
            'name' => 'Churned or Named Elena',
            'entity_type' => 'contact',
            'match_mode' => 'any',
            'rules' => [
                ['field' => 'lead_status', 'operator' => 'equals', 'value' => 'churned'],
                ['field' => 'name', 'operator' => 'contains', 'value' => 'Elena'],
            ],
        ]);
        $matchedAnyContacts = $contactSegmentAny->evaluateQuery()->pluck('name')->all();
        $this->assertEqualsCanonicalizing(['Elena Rostova', 'Tariq Al-Mansoor'], $matchedAnyContacts);

        // Deal: ALL with stage not_equals lost and value >= 100000 and ai_win_score >= 80
        $dealSegment = Segment::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'created_by' => $this->alex->id,
            'name' => 'Major High-Confidence Deals',
            'entity_type' => 'deal',
            'match_mode' => 'all',
            'rules' => [
                ['field' => 'stage', 'operator' => 'not_equals', 'value' => 'lost'],
                ['field' => 'value', 'operator' => 'gte', 'value' => '100000'],
                ['field' => 'ai_win_score', 'operator' => 'gte', 'value' => '80'],
            ],
        ]);
        $matchedDeals = $dealSegment->evaluateQuery()->pluck('title')->all();
        $this->assertEqualsCanonicalizing([
            'Vanguard Enterprise Platform Rollout',
            'Meridian Multi-Entity CRM Suite',
        ], $matchedDeals);

        // Company: ANY with industry contains Biotech OR arr >= 240000
        $companySegment = Segment::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'created_by' => $this->alex->id,
            'name' => 'Biotech or Top ARR Accounts',
            'entity_type' => 'company',
            'match_mode' => 'any',
            'rules' => [
                ['field' => 'industry', 'operator' => 'contains', 'value' => 'biotech'],
                ['field' => 'arr', 'operator' => 'gte', 'value' => '240000'],
            ],
        ]);
        $matchedCompanies = $companySegment->evaluateQuery()->pluck('name')->all();
        $this->assertEqualsCanonicalizing([
            'Vanguard Cloud Systems',
            'Helios BioAnalytics',
            'Northstar Logistics',
        ], $matchedCompanies);
    }

    public function test_live_preview_json_and_field_whitelist_validation(): void
    {
        $acting = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id]);

        $acting->postJson('/segments/preview', [
            'entity_type' => 'company',
            'match_mode' => 'all',
            'rules' => [
                ['field' => 'location', 'operator' => 'contains', 'value' => 'New York'],
            ],
        ])
            ->assertOk()
            ->assertJsonPath('count', 1)
            ->assertJsonPath('sample.0.name', 'Meridian FinTech Group');

        // Reject unwhitelisted/injected field names
        $acting->postJson('/segments/preview', [
            'entity_type' => 'contact',
            'match_mode' => 'all',
            'rules' => [
                ['field' => 'org_id; DROP TABLE contacts;--', 'operator' => 'equals', 'value' => '1'],
            ],
        ])->assertStatus(422);
    }

    public function test_csv_export_streams_matched_records(): void
    {
        $segment = Segment::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'created_by' => $this->alex->id,
            'name' => 'California Tech Accounts',
            'entity_type' => 'company',
            'match_mode' => 'all',
            'rules' => [
                ['field' => 'location', 'operator' => 'contains', 'value' => 'San Francisco'],
            ],
        ]);

        $response = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id])
            ->get("/segments/{$segment->id}/export.csv");

        $response->assertOk();
        $this->assertStringContainsString('text/csv', (string) $response->headers->get('content-type'));

        $csv = $response->streamedContent();
        $this->assertStringContainsString('Vanguard Cloud Systems', $csv);
        $this->assertStringNotContainsString('Northstar Logistics', $csv);
    }

    public function test_bulk_enroll_in_sequence_and_reject_cross_org_sequence(): void
    {
        $acting = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id]);

        $contactSegment = Segment::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'created_by' => $this->alex->id,
            'name' => 'Top Customers',
            'entity_type' => 'contact',
            'match_mode' => 'all',
            'rules' => [
                ['field' => 'lead_status', 'operator' => 'equals', 'value' => 'customer'],
            ],
        ]);
        $contactSegment->evaluateQuery();
        $this->assertSame(2, $contactSegment->cached_count);

        $acmeSequence = Sequence::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'name' => 'Customer Advocacy Drip',
            'active' => true,
        ]);

        SequenceStep::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'sequence_id' => $acmeSequence->id,
            'step_order' => 1,
            'delay_days' => 2,
            'subject' => 'Thank you!',
            'body' => 'Hello {{contact.name}}',
        ]);

        $starterSequence = Sequence::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'name' => 'Starter Labs Sequence',
            'active' => true,
        ]);

        // Cross-org sequence must be rejected
        $acting->post("/segments/{$contactSegment->id}/enroll-sequence", [
            'sequence_id' => $starterSequence->id,
        ])->assertSessionHasErrors('sequence_id');

        $this->assertDatabaseMissing('sequence_enrollments', [
            'sequence_id' => $starterSequence->id,
        ]);

        // Same-org sequence enrolls matching contacts cleanly
        $acting->post("/segments/{$contactSegment->id}/enroll-sequence", [
            'sequence_id' => $acmeSequence->id,
        ])->assertRedirect();

        $this->assertSame(
            2,
            SequenceEnrollment::withoutGlobalScopes()
                ->where('sequence_id', $acmeSequence->id)
                ->count()
        );
        $this->assertSame(2, $acmeSequence->fresh()->enrolled_count);

        // Re-running enrollment does not duplicate or double-count
        $acting->post("/segments/{$contactSegment->id}/enroll-sequence", [
            'sequence_id' => $acmeSequence->id,
        ])->assertRedirect();
        $this->assertSame(2, $acmeSequence->fresh()->enrolled_count);

        // Non-contact segment cannot be enrolled in a sequence
        $dealSegment = Segment::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'created_by' => $this->alex->id,
            'name' => 'Won Deals',
            'entity_type' => 'deal',
            'match_mode' => 'all',
            'rules' => [
                ['field' => 'stage', 'operator' => 'equals', 'value' => 'won'],
            ],
        ]);

        $acting->post("/segments/{$dealSegment->id}/enroll-sequence", [
            'sequence_id' => $acmeSequence->id,
        ])->assertSessionHasErrors('segment');
    }

    public function test_tenant_isolation_blocks_cross_org_segment_access(): void
    {
        $acmeSegment = Segment::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'created_by' => $this->alex->id,
            'name' => 'Acme Secret Segment',
            'entity_type' => 'contact',
            'match_mode' => 'all',
            'rules' => [
                ['field' => 'lead_score', 'operator' => 'gte', 'value' => '50'],
            ],
        ]);

        $starterSession = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->starter->id]);

        $starterSession->get('/segments')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Segments/Index')
                ->where('segments', [])
            );

        $starterSession->get("/segments/{$acmeSegment->id}")->assertNotFound();
        $starterSession->put("/segments/{$acmeSegment->id}", [
            'name' => 'Hijack',
            'entity_type' => 'contact',
            'match_mode' => 'all',
            'rules' => [],
        ])->assertNotFound();
        $starterSession->delete("/segments/{$acmeSegment->id}")->assertNotFound();
        $starterSession->get("/segments/{$acmeSegment->id}/export.csv")->assertNotFound();

        // Preview in Starter Labs only evaluates Starter Labs records (1 contact: Jordan Blake)
        $starterSession->postJson('/segments/preview', [
            'entity_type' => 'contact',
            'match_mode' => 'all',
            'rules' => [
                ['field' => 'lead_score', 'operator' => 'gte', 'value' => '1'],
            ],
        ])
            ->assertOk()
            ->assertJsonPath('count', 1);
    }

    public function test_viewer_cannot_mutate_segments(): void
    {
        $segment = Segment::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'created_by' => $this->alex->id,
            'name' => 'Viewer Readable Segment',
            'entity_type' => 'contact',
            'match_mode' => 'all',
            'rules' => [
                ['field' => 'lead_status', 'operator' => 'equals', 'value' => 'qualified'],
            ],
        ]);

        $sequence = Sequence::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'name' => 'Acme Sequence',
            'active' => true,
        ]);

        $viewer = $this->actingAs($this->noah)
            ->withSession(['current_org_id' => $this->acme->id]);

        $viewer->get('/segments')->assertOk();
        $viewer->get("/segments/{$segment->id}")->assertOk();
        $viewer->get("/segments/{$segment->id}/export.csv")->assertOk();
        $viewer->postJson('/segments/preview', [
            'entity_type' => 'contact',
            'match_mode' => 'all',
            'rules' => [],
        ])->assertOk();

        $viewer->post('/segments', [
            'name' => 'Blocked Segment',
            'entity_type' => 'contact',
            'match_mode' => 'all',
            'rules' => [],
        ])->assertForbidden();

        $viewer->put("/segments/{$segment->id}", [
            'name' => 'Blocked Update',
            'entity_type' => 'contact',
            'match_mode' => 'all',
            'rules' => [],
        ])->assertForbidden();

        $viewer->delete("/segments/{$segment->id}")->assertForbidden();

        $viewer->post("/segments/{$segment->id}/enroll-sequence", [
            'sequence_id' => $sequence->id,
        ])->assertForbidden();
    }
}

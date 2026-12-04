<?php

namespace Tests\Feature;

use App\Mail\ContactTemplateMail;
use App\Models\Activity;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Organization;
use App\Models\Sequence;
use App\Models\SequenceEnrollment;
use App\Models\SequenceStep;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class SequenceTest extends TestCase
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

    public function test_sequences_crud_and_toggle_and_show(): void
    {
        $acting = $this->actingAs($this->liam)
            ->withSession(['current_org_id' => $this->acme->id]);

        $acting->get('/sequences')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Sequences/Index')
                ->has('sequences')
                ->has('kpis')
            );

        $acting->post('/sequences', [
            'name' => 'Q4 Executive Drip',
            'description' => 'Reach out to VP buyers.',
            'active' => true,
        ])->assertRedirect();

        $sequence = Sequence::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('name', 'Q4 Executive Drip')
            ->firstOrFail();

        $this->assertTrue($sequence->active);

        $acting->get("/sequences/{$sequence->id}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Sequences/Show')
                ->where('sequence.id', $sequence->id)
                ->has('contacts')
                ->has('templates')
            );

        $acting->put("/sequences/{$sequence->id}", [
            'name' => 'Q4 Enterprise Drip',
            'description' => 'Updated cadence.',
            'active' => true,
        ])->assertRedirect();

        $this->assertSame('Q4 Enterprise Drip', $sequence->fresh()->name);

        $acting->patch("/sequences/{$sequence->id}/toggle")->assertRedirect();
        $this->assertFalse($sequence->fresh()->active);

        $acting->patch("/sequences/{$sequence->id}/toggle")->assertRedirect();
        $this->assertTrue($sequence->fresh()->active);

        $acting->delete("/sequences/{$sequence->id}")->assertRedirect('/sequences');
        $this->assertDatabaseMissing('sequences', ['id' => $sequence->id]);
    }

    public function test_step_management_and_reordering(): void
    {
        $acting = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id]);

        $sequence = Sequence::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'name' => 'Step Builder Sequence',
            'active' => true,
        ]);

        $acting->post("/sequences/{$sequence->id}/steps", [
            'delay_days' => 0,
            'subject' => 'Step One Subject',
            'body' => 'Hello {{contact.name}}',
        ])->assertRedirect();

        $acting->post("/sequences/{$sequence->id}/steps", [
            'delay_days' => 3,
            'subject' => 'Step Two Subject',
            'body' => 'Follow up {{contact.name}}',
        ])->assertRedirect();

        $acting->post("/sequences/{$sequence->id}/steps", [
            'delay_days' => 5,
            'subject' => 'Step Three Subject',
            'body' => 'Final touch {{contact.name}}',
        ])->assertRedirect();

        $steps = SequenceStep::withoutGlobalScopes()
            ->where('sequence_id', $sequence->id)
            ->orderBy('step_order')
            ->get();

        $this->assertCount(3, $steps);
        $this->assertSame([1, 2, 3], $steps->pluck('step_order')->all());

        // Delete middle step and verify remaining steps are re-ordered 1, 2
        $acting->delete("/sequence-steps/{$steps[1]->id}")->assertRedirect();

        $remaining = SequenceStep::withoutGlobalScopes()
            ->where('sequence_id', $sequence->id)
            ->orderBy('step_order')
            ->get();

        $this->assertCount(2, $remaining);
        $this->assertSame([1, 2], $remaining->pluck('step_order')->all());
        $this->assertSame('Step Three Subject', $remaining[1]->subject);
    }

    public function test_enroll_contacts_and_reject_cross_org_contact(): void
    {
        $acting = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id]);

        $sequence = Sequence::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'name' => 'Outbound Enroll Test',
            'active' => true,
        ]);

        SequenceStep::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'sequence_id' => $sequence->id,
            'step_order' => 1,
            'delay_days' => 0,
            'subject' => 'Hi {{contact.name}}',
            'body' => 'Body for {{company.name}}',
        ]);

        $acmeContact = Contact::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $starterContact = Contact::withoutGlobalScopes()->where('org_id', $this->starter->id)->firstOrFail();

        // Cross-org contact must be rejected
        $acting->post("/sequences/{$sequence->id}/enroll", [
            'contact_ids' => [$starterContact->id],
        ])->assertSessionHasErrors('contact_ids.0');

        $this->assertDatabaseMissing('sequence_enrollments', [
            'sequence_id' => $sequence->id,
            'contact_id' => $starterContact->id,
        ]);

        // Same-org contact enrolls cleanly
        $acting->post("/sequences/{$sequence->id}/enroll", [
            'contact_ids' => [$acmeContact->id],
        ])->assertRedirect();

        $enrollment = SequenceEnrollment::withoutGlobalScopes()
            ->where('sequence_id', $sequence->id)
            ->where('contact_id', $acmeContact->id)
            ->firstOrFail();

        $this->assertSame('active', $enrollment->status);
        $this->assertSame(1, $enrollment->current_step);
        $this->assertSame(1, $sequence->fresh()->enrolled_count);

        // Enrolling same contact again should not fail or double-count
        $acting->post("/sequences/{$sequence->id}/enroll", [
            'contact_ids' => [$acmeContact->id],
        ])->assertRedirect();
        $this->assertSame(1, $sequence->fresh()->enrolled_count);

        // Pause and resume enrollment
        $acting->patch("/sequence-enrollments/{$enrollment->id}", ['status' => 'paused'])
            ->assertRedirect();
        $this->assertSame('paused', $enrollment->fresh()->status);

        $acting->patch("/sequence-enrollments/{$enrollment->id}", ['status' => 'active'])
            ->assertRedirect();
        $this->assertSame('active', $enrollment->fresh()->status);
    }

    public function test_process_due_enrollments_sends_mail_logs_activity_and_advances_to_completion(): void
    {
        Mail::fake();

        $company = Company::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'name' => 'Helios Robotics',
        ]);

        $contact = Contact::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $company->id,
            'owner_id' => $this->alex->id,
            'name' => 'Clara Oswald',
            'email' => 'clara@helios.test',
            'lead_status' => 'qualified',
        ]);

        $pausedContact = Contact::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $company->id,
            'owner_id' => $this->alex->id,
            'name' => 'Paused Prospect',
            'email' => 'paused@helios.test',
            'lead_status' => 'new',
        ]);

        $sequence = Sequence::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'name' => 'Two-Step Drip',
            'active' => true,
            'enrolled_count' => 2,
        ]);

        SequenceStep::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'sequence_id' => $sequence->id,
            'step_order' => 1,
            'delay_days' => 0,
            'subject' => 'Intro for {{company.name}}',
            'body' => 'Hi {{contact.name}}, from {{user.name}} at {{company.name}}.',
        ]);

        SequenceStep::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'sequence_id' => $sequence->id,
            'step_order' => 2,
            'delay_days' => 4,
            'subject' => 'Follow-up for {{contact.name}}',
            'body' => 'Checking back in on {{company.name}} — {{user.name}}.',
        ]);

        $enrollment = SequenceEnrollment::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'sequence_id' => $sequence->id,
            'contact_id' => $contact->id,
            'enrolled_by' => $this->alex->id,
            'current_step' => 1,
            'status' => 'active',
            'next_send_at' => now()->subMinutes(5),
        ]);

        SequenceEnrollment::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'sequence_id' => $sequence->id,
            'contact_id' => $pausedContact->id,
            'enrolled_by' => $this->alex->id,
            'current_step' => 1,
            'status' => 'paused',
            'next_send_at' => now()->subMinutes(5),
        ]);

        // Run due via HTTP endpoint
        $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id])
            ->post("/sequences/{$sequence->id}/run-due")
            ->assertRedirect();

        Mail::assertSent(ContactTemplateMail::class, 1);
        Mail::assertSent(ContactTemplateMail::class, function (ContactTemplateMail $mail) {
            return $mail->hasTo('clara@helios.test')
                && $mail->emailSubject === 'Intro for Helios Robotics'
                && str_contains($mail->emailBody, 'Hi Clara Oswald, from Alex Rivera at Helios Robotics.');
        });

        $this->assertDatabaseHas('activities', [
            'org_id' => $this->acme->id,
            'contact_id' => $contact->id,
            'type' => 'email',
            'subject' => 'Intro for Helios Robotics',
        ]);

        $this->assertNotNull($contact->fresh()->last_contacted_at);

        $enrollment->refresh();
        $this->assertSame(2, $enrollment->current_step);
        $this->assertSame('active', $enrollment->status);
        $this->assertNotNull($enrollment->last_sent_at);
        $this->assertTrue($enrollment->next_send_at->gt(now()->addDays(3)));
        $this->assertSame(0, $sequence->fresh()->completed_count);

        // Simulate step 2 becoming due and running Artisan command modrix:sequences
        $enrollment->update(['next_send_at' => now()->subMinute()]);
        TenantContext::clear();

        $this->artisan('modrix:sequences')
            ->assertSuccessful();

        $this->assertSame(
            2,
            Mail::sent(ContactTemplateMail::class)->filter(fn (ContactTemplateMail $mail) => $mail->hasTo('clara@helios.test'))->count()
        );
        Mail::assertSent(ContactTemplateMail::class, function (ContactTemplateMail $mail) {
            return $mail->hasTo('clara@helios.test')
                && $mail->emailSubject === 'Follow-up for Clara Oswald';
        });

        $enrollment->refresh();
        $this->assertSame('completed', $enrollment->status);
        $this->assertNull($enrollment->next_send_at);
        $this->assertSame(1, $sequence->fresh()->completed_count);

        // Verify Activity count for Clara is 2
        $this->assertSame(
            2,
            Activity::withoutGlobalScopes()
                ->where('contact_id', $contact->id)
                ->where('type', 'email')
                ->count()
        );
    }

    public function test_tenant_isolation_blocks_cross_org_access(): void
    {
        $acmeSequence = Sequence::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'name' => 'Acme Secret Sequence',
            'active' => true,
        ]);

        $step = SequenceStep::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'sequence_id' => $acmeSequence->id,
            'step_order' => 1,
            'delay_days' => 0,
            'subject' => 'Secret',
            'body' => 'Body',
        ]);

        $acmeContact = Contact::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $enrollment = SequenceEnrollment::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'sequence_id' => $acmeSequence->id,
            'contact_id' => $acmeContact->id,
            'enrolled_by' => $this->alex->id,
            'current_step' => 1,
            'status' => 'active',
            'next_send_at' => now(),
        ]);

        $starterSession = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->starter->id]);

        $starterSession->get('/sequences')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Sequences/Index')
                ->where('sequences', [])
            );

        $starterSession->get("/sequences/{$acmeSequence->id}")->assertNotFound();
        $starterSession->put("/sequences/{$acmeSequence->id}", ['name' => 'Hack'])->assertNotFound();
        $starterSession->patch("/sequences/{$acmeSequence->id}/toggle")->assertNotFound();
        $starterSession->delete("/sequences/{$acmeSequence->id}")->assertNotFound();
        $starterSession->delete("/sequence-steps/{$step->id}")->assertNotFound();
        $starterSession->patch("/sequence-enrollments/{$enrollment->id}", ['status' => 'paused'])->assertNotFound();
        $starterSession->post("/sequences/{$acmeSequence->id}/run-due")->assertNotFound();
    }

    public function test_viewer_cannot_mutate_sequences(): void
    {
        $sequence = Sequence::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'name' => 'Viewer Read Only Sequence',
            'active' => true,
        ]);

        $step = SequenceStep::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'sequence_id' => $sequence->id,
            'step_order' => 1,
            'delay_days' => 0,
            'subject' => 'Hi',
            'body' => 'Body',
        ]);

        $contact = Contact::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $enrollment = SequenceEnrollment::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'sequence_id' => $sequence->id,
            'contact_id' => $contact->id,
            'enrolled_by' => $this->alex->id,
            'current_step' => 1,
            'status' => 'active',
            'next_send_at' => now(),
        ]);

        $viewer = $this->actingAs($this->noah)
            ->withSession(['current_org_id' => $this->acme->id]);

        $viewer->get('/sequences')->assertOk();
        $viewer->get("/sequences/{$sequence->id}")->assertOk();

        $viewer->post('/sequences', ['name' => 'Blocked'])->assertForbidden();
        $viewer->put("/sequences/{$sequence->id}", ['name' => 'Blocked'])->assertForbidden();
        $viewer->patch("/sequences/{$sequence->id}/toggle")->assertForbidden();
        $viewer->delete("/sequences/{$sequence->id}")->assertForbidden();
        $viewer->post("/sequences/{$sequence->id}/steps", [
            'delay_days' => 1,
            'subject' => 'Blocked',
            'body' => 'Blocked',
        ])->assertForbidden();
        $viewer->delete("/sequence-steps/{$step->id}")->assertForbidden();
        $viewer->post("/sequences/{$sequence->id}/enroll", [
            'contact_ids' => [$contact->id],
        ])->assertForbidden();
        $viewer->patch("/sequence-enrollments/{$enrollment->id}", [
            'status' => 'paused',
        ])->assertForbidden();
        $viewer->post("/sequences/{$sequence->id}/run-due")->assertForbidden();
    }
}

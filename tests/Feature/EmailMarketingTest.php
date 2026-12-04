<?php

namespace Tests\Feature;

use App\Mail\MarketingCampaignMail;
use App\Models\Activity;
use App\Models\Contact;
use App\Models\ContactList;
use App\Models\EmailCampaign;
use App\Models\EmailCampaignRecipient;
use App\Models\Organization;
use App\Models\Segment;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class EmailMarketingTest extends TestCase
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

    public function test_email_marketing_index_and_contact_lists_crud_and_membership(): void
    {
        $acting = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id]);

        $acting->get('/email-marketing')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('EmailMarketing/Index')
                ->where('initialTab', 'campaigns')
                ->has('campaigns')
                ->has('lists')
                ->has('audienceContacts')
                ->has('kpis')
            );

        $acting->get('/contact-lists')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('EmailMarketing/Index')
                ->where('initialTab', 'lists')
            );

        $contact = Contact::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('is_lead', false)
            ->firstOrFail();

        $lead = Contact::create([
            'org_id' => $this->acme->id,
            'name' => 'Lead Olivia',
            'email' => 'olivia.lead@example.com',
            'is_lead' => true,
            'lead_status' => 'qualified',
            'lead_score' => 85,
        ]);

        // Create list with initial contact member
        $acting->post('/contact-lists', [
            'name' => 'VIP Newsletter',
            'description' => 'Top customers & hot leads',
            'color' => '#2563EB',
            'audience_type' => 'all',
            'contact_ids' => [$contact->id],
        ])->assertRedirect();

        $list = ContactList::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('name', 'VIP Newsletter')
            ->firstOrFail();

        $this->assertTrue($list->contacts()->where('contacts.id', $contact->id)->exists());

        // Add lead into the same group
        $acting->post("/contact-lists/{$list->id}/members", [
            'contact_ids' => [$lead->id],
        ])->assertRedirect();

        $this->assertEquals(2, $list->contacts()->count());

        // Toggle subscription pause & resume
        $acting->patch("/contact-lists/{$list->id}/members/{$lead->id}/toggle")->assertRedirect();
        $this->assertEquals(
            0,
            (int) $list->contacts()->where('contacts.id', $lead->id)->firstOrFail()->pivot->subscribed
        );

        $acting->patch("/contact-lists/{$list->id}/members/{$lead->id}/toggle")->assertRedirect();
        $this->assertEquals(
            1,
            (int) $list->contacts()->where('contacts.id', $lead->id)->firstOrFail()->pivot->subscribed
        );

        // Remove member & update list
        $acting->delete("/contact-lists/{$list->id}/members/{$lead->id}")->assertRedirect();
        $this->assertEquals(1, $list->contacts()->count());

        $acting->put("/contact-lists/{$list->id}", [
            'name' => 'VIP Broadcast List',
            'description' => 'Updated group',
            'color' => '#008060',
            'audience_type' => 'contacts',
        ])->assertRedirect();

        $this->assertEquals('VIP Broadcast List', $list->fresh()->name);

        // Delete list leaves contacts intact
        $acting->delete("/contact-lists/{$list->id}")->assertRedirect();
        $this->assertDatabaseMissing('contact_lists', ['id' => $list->id]);
        $this->assertDatabaseHas('contacts', ['id' => $contact->id]);
    }

    public function test_contacts_and_leads_pages_filter_by_list_and_sync_contact_list_ids(): void
    {
        $acting = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id]);

        $list = ContactList::create([
            'org_id' => $this->acme->id,
            'name' => 'Q4 Launch List',
            'audience_type' => 'all',
            'created_by' => $this->alex->id,
        ]);

        // Create Contact assigned to list
        $acting->post('/contacts', [
            'name' => 'Group Contact Alice',
            'email' => 'alice.group@example.com',
            'lead_status' => 'customer',
            'lead_score' => 90,
            'contact_list_ids' => [$list->id],
        ])->assertRedirect();

        $alice = Contact::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('email', 'alice.group@example.com')
            ->firstOrFail();

        $this->assertTrue($alice->contactLists()->where('contact_lists.id', $list->id)->exists());

        // Create Lead assigned to list
        $acting->post('/leads', [
            'name' => 'Group Lead Bob',
            'email' => 'bob.lead@example.com',
            'lead_status' => 'new',
            'lead_score' => 70,
            'contact_list_ids' => [$list->id],
        ])->assertRedirect();

        $bob = Contact::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('email', 'bob.lead@example.com')
            ->firstOrFail();

        $this->assertTrue((bool) $bob->is_lead);
        $this->assertTrue($bob->contactLists()->where('contact_lists.id', $list->id)->exists());

        // Filter Contacts by list_id returns Alice and includes contactLists prop
        $acting->get("/contacts?list_id={$list->id}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Contacts/Index')
                ->has('contactLists')
                ->has('emailTemplates')
                ->where('contacts.data.0.id', $alice->id)
            );

        // Filter Leads by list_id returns Bob and includes contactLists prop
        $acting->get("/leads?list_id={$list->id}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Leads/Index')
                ->has('contactLists')
                ->has('emailTemplates')
                ->where('leads.data.0.id', $bob->id)
            );

        // Contact update syncs contact_list_ids (detaching when empty)
        $acting->put("/contacts/{$alice->id}", [
            'name' => 'Group Contact Alice',
            'email' => 'alice.group@example.com',
            'lead_status' => 'customer',
            'lead_score' => 90,
            'contact_list_ids' => [],
        ])->assertRedirect();

        $this->assertFalse($alice->fresh()->contactLists()->where('contact_lists.id', $list->id)->exists());
    }

    public function test_campaign_send_merge_fields_open_tracking_and_unsubscribe(): void
    {
        Mail::fake();

        $acting = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id]);

        $contact = Contact::create([
            'org_id' => $this->acme->id,
            'name' => 'Elena Subscribed',
            'email' => 'elena.marketing@example.com',
            'is_lead' => false,
            'lead_status' => 'customer',
        ]);

        $unsubscribedLead = Contact::create([
            'org_id' => $this->acme->id,
            'name' => 'Marcus Unsubscribed',
            'email' => 'marcus.optout@example.com',
            'is_lead' => true,
            'lead_status' => 'new',
            'email_unsubscribed' => true,
            'email_unsubscribed_at' => now(),
        ]);

        $list = ContactList::create([
            'org_id' => $this->acme->id,
            'name' => 'Product Updates',
            'audience_type' => 'all',
            'created_by' => $this->alex->id,
        ]);

        $list->contacts()->attach([
            $contact->id => ['org_id' => $this->acme->id, 'subscribed' => true, 'added_at' => now()],
            $unsubscribedLead->id => ['org_id' => $this->acme->id, 'subscribed' => true, 'added_at' => now()],
        ]);

        // Create and immediately send campaign to the ContactList
        $acting->post('/email-marketing/campaigns', [
            'name' => 'Autumn Release',
            'subject' => 'Hello {{contact.name}} from {{organization.name}}',
            'preview_text' => 'What is new this month',
            'body' => 'Hi {{contact.name}}, welcome to {{organization.name}}!',
            'audience_filter' => 'list',
            'contact_list_id' => $list->id,
            'send_now' => true,
        ])->assertRedirect();

        $campaign = EmailCampaign::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('name', 'Autumn Release')
            ->firstOrFail();

        $this->assertEquals('sent', $campaign->status);
        $this->assertEquals(1, $campaign->total_recipients);
        $this->assertEquals(1, $campaign->sent_count);

        Mail::assertSent(MarketingCampaignMail::class, 1);
        Mail::assertSent(MarketingCampaignMail::class, function (MarketingCampaignMail $mail) use ($contact) {
            return $mail->hasTo($contact->email)
                && str_contains($mail->emailSubject, 'Elena Subscribed')
                && str_contains($mail->emailSubject, $this->acme->name)
                && str_contains($mail->emailBody, 'Hi Elena Subscribed');
        });

        // Verify Activity timeline logged
        $this->assertTrue(
            Activity::withoutGlobalScopes()
                ->where('org_id', $this->acme->id)
                ->where('contact_id', $contact->id)
                ->where('type', 'email')
                ->where('subject', 'like', '[Campaign: Autumn Release]%')
                ->exists()
        );

        // Inspect campaign recipients JSON endpoint
        $recipient = EmailCampaignRecipient::withoutGlobalScopes()
            ->where('email_campaign_id', $campaign->id)
            ->where('contact_id', $contact->id)
            ->firstOrFail();

        $acting->getJson("/email-marketing/campaigns/{$campaign->id}")
            ->assertOk()
            ->assertJsonPath('campaign.id', $campaign->id)
            ->assertJsonPath('campaign.recipients.0.recipient_email', $contact->email);

        // Public open tracking pixel increments opened_count
        $this->get("/email-marketing/track/open/{$recipient->tracking_token}")
            ->assertOk();

        $this->assertNotNull($recipient->fresh()->opened_at);
        $this->assertEquals(1, $campaign->fresh()->opened_count);

        // Public unsubscribe marks contact unsubscribed
        $this->get("/email-marketing/unsubscribe/{$recipient->tracking_token}")
            ->assertOk();

        $this->assertTrue((bool) $contact->fresh()->email_unsubscribed);

        // Quick-send wired from Contacts/Leads skips newly unsubscribed Elena
        Mail::fake();
        $acting->post('/email-marketing/quick-send', [
            'campaign_name' => 'Followup Blast',
            'subject' => 'Followup',
            'body' => 'Hello again',
            'contact_ids' => [$contact->id],
        ])->assertRedirect();

        Mail::assertNothingSent();
    }

    public function test_quick_send_from_leads_and_segment_campaign_audience(): void
    {
        Mail::fake();

        $acting = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id]);

        $leadA = Contact::create([
            'org_id' => $this->acme->id,
            'name' => 'Hot Lead Clara',
            'email' => 'clara.hot@example.com',
            'is_lead' => true,
            'lead_status' => 'qualified',
            'lead_score' => 92,
        ]);

        $acting->post('/email-marketing/quick-send', [
            'campaign_name' => 'Hot Leads Outreach',
            'subject' => 'Special Demo for {{contact.name}}',
            'body' => 'Hi {{contact.name}}, let us schedule a walkthrough.',
            'contact_ids' => [$leadA->id],
        ])->assertRedirect();

        Mail::assertSent(MarketingCampaignMail::class, function (MarketingCampaignMail $mail) use ($leadA) {
            return $mail->hasTo($leadA->email)
                && str_contains($mail->emailSubject, 'Hot Lead Clara');
        });

        // Segment-backed campaign
        $segment = Segment::create([
            'org_id' => $this->acme->id,
            'name' => 'Qualified 90+ Segment',
            'entity_type' => 'contact',
            'match_mode' => 'all',
            'rules' => [
                ['field' => 'lead_score', 'operator' => 'gte', 'value' => '90'],
                ['field' => 'lead_status', 'operator' => 'equals', 'value' => 'qualified'],
            ],
            'created_by' => $this->alex->id,
        ]);

        Mail::fake();

        $acting->post('/email-marketing/campaigns', [
            'name' => 'Segment Campaign',
            'subject' => 'Segment Offer',
            'body' => 'Tailored offer for {{contact.name}}.',
            'audience_filter' => 'segment',
            'segment_id' => $segment->id,
            'send_now' => true,
        ])->assertRedirect();

        Mail::assertSent(MarketingCampaignMail::class, function (MarketingCampaignMail $mail) use ($leadA) {
            return $mail->hasTo($leadA->email);
        });
    }

    public function test_tenant_isolation_and_viewer_rbac_for_email_marketing(): void
    {
        $acmeList = ContactList::create([
            'org_id' => $this->acme->id,
            'name' => 'Acme Private List',
            'audience_type' => 'all',
            'created_by' => $this->alex->id,
        ]);

        $acmeCampaign = EmailCampaign::create([
            'org_id' => $this->acme->id,
            'name' => 'Acme Private Campaign',
            'subject' => 'Private',
            'body' => 'Body',
            'audience_filter' => 'all_contacts',
            'status' => 'draft',
            'created_by' => $this->alex->id,
        ]);

        // Cross-org access from Starter Labs returns 404
        $starterUser = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->starter->id]);

        $starterUser->put("/contact-lists/{$acmeList->id}", [
            'name' => 'Hijack',
        ])->assertNotFound();

        $starterUser->getJson("/email-marketing/campaigns/{$acmeCampaign->id}")
            ->assertNotFound();

        $starterUser->post("/email-marketing/campaigns/{$acmeCampaign->id}/send")
            ->assertNotFound();

        // Viewer in Acme cannot mutate lists or campaigns (org.role:member -> 403)
        $viewerActing = $this->actingAs($this->noah)
            ->withSession(['current_org_id' => $this->acme->id]);

        $viewerActing->get('/email-marketing')->assertOk();

        $viewerActing->post('/contact-lists', [
            'name' => 'Viewer List',
        ])->assertForbidden();

        $viewerActing->post('/email-marketing/campaigns', [
            'name' => 'Viewer Campaign',
            'subject' => 'Test',
            'body' => 'Body',
            'audience_filter' => 'all_contacts',
        ])->assertForbidden();
    }
}

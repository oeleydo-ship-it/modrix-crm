<?php

namespace Tests\Feature;

use App\Mail\MarketingCampaignMail;
use App\Models\EmailCampaign;
use App\Models\EmailCampaignRecipient;
use App\Models\EmailConnection;
use App\Models\Organization;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class EmailMarketingFeaturesTest extends TestCase
{
    use RefreshDatabase;

    private Organization $acme;

    private User $alex;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed();
        TenantContext::clear();

        $this->acme = Organization::where('slug', 'acme-corp')->firstOrFail();
        $this->alex = User::where('email', 'alex@modrixcrm.io')->firstOrFail();
    }

    protected function tearDown(): void
    {
        TenantContext::clear();
        parent::tearDown();
    }

    public function test_ai_generate_returns_subject_preview_text_and_body_via_fallback(): void
    {
        $acting = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id]);

        $response = $acting->postJson('/email-marketing/ai-generate', [
            'message_type' => 'product_launch',
            'tone' => 'professional',
            'length' => 'medium',
            'prompt' => 'Announce our Q4 analytics dashboard release with faster reporting.',
            'audience_summary' => 'Active CRM customers',
        ]);

        $response->assertOk()
            ->assertJsonStructure([
                'subject',
                'preview_text',
                'body',
                'source',
                'provider',
                'model',
            ]);

        $data = $response->json();
        $this->assertNotEmpty($data['subject']);
        $this->assertNotEmpty($data['preview_text']);
        $this->assertNotEmpty($data['body']);
        $this->assertContains($data['source'], ['ai', 'fallback']);
    }

    public function test_store_campaign_persists_new_settings_and_supports_schedule_action(): void
    {
        $acting = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id]);

        $connection = EmailConnection::create([
            'org_id' => $this->acme->id,
            'user_id' => $this->alex->id,
            'provider' => 'gmail',
            'name' => 'Acme Marketing Mailbox',
            'email_address' => 'marketing@acmecorp.test',
            'auth_type' => 'oauth',
            'status' => 'connected',
            'is_active' => true,
        ]);

        $scheduledAt = now()->addDays(2)->startOfMinute()->format('Y-m-d\TH:i');

        $acting->post('/email-marketing/campaigns', [
            'name' => 'Q4 Launch Campaign',
            'subject' => 'Introducing Q4 Analytics',
            'preview_text' => 'See what is new in Q4',
            'body' => 'Hello {{contact.name}}, check out our new analytics release.',
            'from_name' => 'Acme Team',
            'from_email' => 'marketing@acmecorp.test',
            'reply_to' => 'replies@acmecorp.test',
            'email_connection_id' => $connection->id,
            'audience_filter' => 'all_contacts',
            'track_opens' => false,
            'track_clicks' => true,
            'include_unsubscribe' => false,
            'send_as_html' => true,
            'utm_source' => 'newsletter',
            'utm_medium' => 'email',
            'utm_campaign' => 'q4_launch',
            'ai_message_type' => 'Product Launch',
            'ai_tone' => 'Executive',
            'ai_prompt' => 'Announce Q4 analytics to enterprise buyers.',
            'action' => 'schedule',
            'scheduled_at' => $scheduledAt,
        ])->assertRedirect()->assertSessionHasNoErrors();

        $campaign = EmailCampaign::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('name', 'Q4 Launch Campaign')
            ->firstOrFail();

        $this->assertSame('marketing@acmecorp.test', $campaign->from_email);
        $this->assertSame($connection->id, $campaign->email_connection_id);
        $this->assertFalse($campaign->track_opens);
        $this->assertTrue($campaign->track_clicks);
        $this->assertFalse($campaign->include_unsubscribe);
        $this->assertTrue($campaign->send_as_html);
        $this->assertSame('newsletter', $campaign->utm_source);
        $this->assertSame('email', $campaign->utm_medium);
        $this->assertSame('q4_launch', $campaign->utm_campaign);
        $this->assertSame('Product Launch', $campaign->ai_message_type);
        $this->assertSame('Executive', $campaign->ai_tone);
        $this->assertSame('Announce Q4 analytics to enterprise buyers.', $campaign->ai_prompt);
        $this->assertSame('scheduled', $campaign->status);
        $this->assertNotNull($campaign->scheduled_at);
        $this->assertSame($connection->id, $campaign->emailConnection?->id);
    }

    public function test_test_send_dispatches_preview_email_with_resolved_merge_tags(): void
    {
        Mail::fake();

        $acting = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id]);

        $response = $acting->postJson('/email-marketing/campaigns/test-send', [
            'test_email' => 'preview@example.com',
            'subject' => 'Hello {{contact.name}} from {{workspace.name}}',
            'preview_text' => 'Quick preview',
            'body' => 'Hi {{contact.name}}, welcome from {{company.name}}.',
            'from_name' => 'Acme Marketing',
            'reply_to' => 'marketing@acmecorp.test',
        ]);

        $response->assertOk()
            ->assertJson([
                'ok' => true,
            ]);

        Mail::assertSent(MarketingCampaignMail::class, function (MarketingCampaignMail $mail) {
            return $mail->hasTo('preview@example.com')
                && str_starts_with($mail->emailSubject, '[Test] ')
                && str_contains($mail->emailSubject, 'Alex Rivera')
                && str_contains($mail->emailSubject, $this->acme->name)
                && str_contains($mail->emailBody, 'Alex Rivera')
                && str_contains($mail->emailBody, 'Acme Corp');
        });
    }

    public function test_track_click_records_clicked_at_increments_count_and_redirects(): void
    {
        $campaign = EmailCampaign::create([
            'org_id' => $this->acme->id,
            'created_by' => $this->alex->id,
            'name' => 'Click Tracking Campaign',
            'subject' => 'Click test',
            'body' => 'Visit our site.',
            'audience_filter' => 'all_contacts',
            'status' => 'sent',
            'clicked_count' => 0,
        ]);

        $recipient = EmailCampaignRecipient::create([
            'org_id' => $this->acme->id,
            'email_campaign_id' => $campaign->id,
            'recipient_email' => 'recipient@example.com',
            'recipient_name' => 'Recipient One',
            'status' => 'sent',
            'tracking_token' => 'click-token-12345',
            'sent_at' => now(),
        ]);

        $targetUrl = 'https://example.com/landing?utm_source=email';

        $response = $this->get('/email-marketing/track/click/click-token-12345?url='.urlencode($targetUrl));

        $response->assertRedirect($targetUrl);

        $recipient->refresh();
        $campaign->refresh();

        $this->assertNotNull($recipient->clicked_at);
        $this->assertSame(1, $campaign->clicked_count);

        // Subsequent click should still redirect without double-counting
        $this->get('/email-marketing/track/click/click-token-12345?url='.urlencode($targetUrl))
            ->assertRedirect($targetUrl);

        $this->assertSame(1, $campaign->fresh()->clicked_count);
    }
}

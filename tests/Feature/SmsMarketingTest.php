<?php

namespace Tests\Feature;

use App\Models\Activity;
use App\Models\Contact;
use App\Models\Organization;
use App\Models\PlatformSetting;
use App\Models\SmsCampaign;
use App\Models\SmsLog;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SmsMarketingTest extends TestCase
{
    use RefreshDatabase;

    public function test_superadmin_can_configure_sms_gateway_and_send_test_sms(): void
    {
        $superAdmin = User::factory()->create(['is_superadmin' => true]);

        $this->actingAs($superAdmin)
            ->patch('/superadmin/settings/sms', [
                'enabled' => true,
                'driver' => 'log',
                'from_number' => '+14155550199',
                'account_sid' => '',
                'auth_token' => '',
            ])
            ->assertRedirect();

        $cfg = PlatformSetting::smsConfig(true);
        $this->assertTrue($cfg['enabled']);
        $this->assertSame('log', $cfg['driver']);
        $this->assertSame('+14155550199', $cfg['from_number']);

        $this->actingAs($superAdmin)
            ->post('/superadmin/settings/sms/test', [
                'to' => '+14155550123',
                'message' => 'Hello from SuperAdmin test',
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertDatabaseHas('sms_logs', [
            'to_phone' => '+14155550123',
            'message' => 'Hello from SuperAdmin test',
            'provider' => 'log',
            'status' => 'sent',
        ]);
    }

    public function test_sms_marketing_is_gated_by_plan(): void
    {
        $user = User::factory()->create();
        $freeOrg = Organization::create([
            'name' => 'Free Co',
            'slug' => 'free-co',
            'plan' => 'free',
        ]);
        $freeOrg->users()->attach($user->id, ['role' => 'owner']);

        $this->actingAs($user)
            ->withSession(['current_org_id' => $freeOrg->id])
            ->get('/sms-marketing')
            ->assertRedirect()
            ->assertSessionHas('error');

        $this->actingAs($user)
            ->withSession(['current_org_id' => $freeOrg->id])
            ->post('/sms-marketing/quick-send', [
                'to_phone' => '+14155550123',
                'message' => 'Blocked on free plan',
            ])
            ->assertRedirect()
            ->assertSessionHas('error');
    }

    public function test_pro_workspace_can_send_sms_campaign_and_direct_lead_sms(): void
    {
        $user = User::factory()->create();
        $proOrg = Organization::create([
            'name' => 'Pro Co',
            'slug' => 'pro-co',
            'plan' => 'pro',
        ]);
        $proOrg->users()->attach($user->id, ['role' => 'owner']);

        $lead = Contact::create([
            'org_id' => $proOrg->id,
            'name' => 'Orlando Lead',
            'email' => 'orlando@example.com',
            'phone' => '+971551349142',
            'is_lead' => true,
            'lead_status' => 'new',
        ]);

        // Direct SMS to lead
        $this->actingAs($user)
            ->withSession(['current_org_id' => $proOrg->id])
            ->post('/sms-marketing/quick-send', [
                'contact_id' => $lead->id,
                'to_phone' => $lead->phone,
                'message' => 'Hi Orlando, quick follow up!',
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertDatabaseHas('sms_logs', [
            'org_id' => $proOrg->id,
            'contact_id' => $lead->id,
            'to_phone' => '+971551349142',
            'status' => 'sent',
        ]);

        $this->assertTrue(
            Activity::withoutGlobalScopes()
                ->where('org_id', $proOrg->id)
                ->where('contact_id', $lead->id)
                ->where('subject', 'like', 'SMS Sent:%')
                ->exists()
        );

        // Create & send SMS campaign to all leads
        $this->actingAs($user)
            ->withSession(['current_org_id' => $proOrg->id])
            ->post('/sms-marketing/campaigns', [
                'name' => 'Lead Outreach Blast',
                'audience_type' => 'all_leads',
                'message' => 'Hi {{name}}, check out our offer!',
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $campaign = SmsCampaign::withoutGlobalScopes()
            ->where('org_id', $proOrg->id)
            ->firstOrFail();

        $this->actingAs($user)
            ->withSession(['current_org_id' => $proOrg->id])
            ->post("/sms-marketing/campaigns/{$campaign->id}/send")
            ->assertRedirect()
            ->assertSessionHas('success');

        $campaign->refresh();
        $this->assertSame('sent', $campaign->status);
        $this->assertSame(1, $campaign->sent_count);
        $this->assertSame(0, $campaign->failed_count);
        $this->assertSame(
            'Hi Orlando Lead, check out our offer!',
            SmsLog::withoutGlobalScopes()->where('sms_campaign_id', $campaign->id)->value('message')
        );
    }
}

<?php

namespace Database\Seeders;

use App\Models\AppNotification;
use App\Models\Contact;
use App\Models\Deal;
use App\Models\Event;
use App\Models\Organization;
use App\Models\Project;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Database\Seeder;

class CalendarSeeder extends Seeder
{
    public function run(): void
    {
        TenantContext::clear();

        $acme = Organization::where('slug', 'acme-corp')->first();
        if (! $acme) {
            return;
        }

        $alex = User::where('email', 'alex@modrixcrm.io')->first();
        $maya = User::where('email', 'maya@modrixcrm.io')->first();
        $liam = User::where('email', 'liam@modrixcrm.io')->first();

        $contacts = Contact::withoutGlobalScopes()->where('org_id', $acme->id)->get();
        $deals = Deal::withoutGlobalScopes()->where('org_id', $acme->id)->get();
        $projects = Project::withoutGlobalScopes()->where('org_id', $acme->id)->get();

        $now = now()->startOfHour();

        $events = [
            [
                'title' => 'Executive Demo: Vanguard Cloud',
                'description' => 'Live architecture walkthrough and security Q&A with VP of Engineering.',
                'type' => 'meeting',
                'starts_at' => $now->copy()->addDays(1)->setHour(10)->setMinute(0),
                'ends_at' => $now->copy()->addDays(1)->setHour(11)->setMinute(0),
                'all_day' => false,
                'location' => 'Zoom · Link in invite',
                'owner_id' => $alex?->id,
                'contact_id' => $contacts->get(0)?->id,
                'deal_id' => $deals->get(0)?->id,
                'project_id' => null,
                'attendees' => array_values(array_filter([$alex?->id, $maya?->id])),
                'reminder_minutes' => 30,
            ],
            [
                'title' => 'Discovery Call: Meridian Fintech',
                'description' => 'Review compliance requirements and SOC2 timeline.',
                'type' => 'call',
                'starts_at' => $now->copy()->setHour(15)->setMinute(0),
                'ends_at' => $now->copy()->setHour(15)->setMinute(45),
                'all_day' => false,
                'location' => '+1-212-555-0190',
                'owner_id' => $liam?->id,
                'contact_id' => $contacts->get(2)?->id,
                'deal_id' => $deals->get(1)?->id,
                'project_id' => null,
                'attendees' => array_values(array_filter([$liam?->id, $alex?->id])),
                'reminder_minutes' => 15,
            ],
            [
                'title' => 'Send Redlined MSA to Helios Bio',
                'description' => 'Follow up with legal team before EOD.',
                'type' => 'reminder',
                'starts_at' => $now->copy()->addDays(2)->setHour(9)->setMinute(30),
                'ends_at' => $now->copy()->addDays(2)->setHour(10)->setMinute(0),
                'all_day' => false,
                'location' => null,
                'owner_id' => $maya?->id,
                'contact_id' => $contacts->get(4)?->id,
                'deal_id' => $deals->get(2)?->id,
                'project_id' => $projects->get(0)?->id,
                'attendees' => array_values(array_filter([$maya?->id])),
                'reminder_minutes' => 60,
            ],
            [
                'title' => 'Q4 Security Audit Submission',
                'description' => 'Hard deadline for enterprise compliance artifacts.',
                'type' => 'deadline',
                'starts_at' => $now->copy()->addDays(5)->startOfDay(),
                'ends_at' => $now->copy()->addDays(5)->endOfDay(),
                'all_day' => true,
                'location' => null,
                'owner_id' => $maya?->id,
                'contact_id' => null,
                'deal_id' => null,
                'project_id' => $projects->get(0)?->id,
                'attendees' => array_values(array_filter([$alex?->id, $maya?->id, $liam?->id])),
                'reminder_minutes' => 1440,
            ],
            [
                'title' => 'Weekly Pipeline & Delivery Sync',
                'description' => 'Cross-functional review of active deals and project milestones.',
                'type' => 'meeting',
                'starts_at' => $now->copy()->addDays(7)->setHour(14)->setMinute(0),
                'ends_at' => $now->copy()->addDays(7)->setHour(15)->setMinute(0),
                'all_day' => false,
                'location' => 'HQ Room 4B / Meet',
                'owner_id' => $alex?->id,
                'contact_id' => null,
                'deal_id' => null,
                'project_id' => $projects->get(1)?->id,
                'attendees' => array_values(array_filter([$alex?->id, $maya?->id, $liam?->id])),
                'reminder_minutes' => 15,
            ],
        ];

        foreach ($events as $item) {
            Event::withoutGlobalScopes()->firstOrCreate(
                ['org_id' => $acme->id, 'title' => $item['title']],
                [...$item, 'org_id' => $acme->id],
            );
        }

        if ($alex) {
            AppNotification::withoutGlobalScopes()->firstOrCreate(
                [
                    'org_id' => $acme->id,
                    'user_id' => $alex->id,
                    'title' => 'Upcoming meeting: Executive Demo: Vanguard Cloud',
                ],
                [
                    'org_id' => $acme->id,
                    'user_id' => $alex->id,
                    'type' => 'event.reminder',
                    'body' => 'Tomorrow at 10:00 AM · Zoom',
                    'url' => '/calendar',
                    'read_at' => null,
                ],
            );
            AppNotification::withoutGlobalScopes()->firstOrCreate(
                [
                    'org_id' => $acme->id,
                    'user_id' => $alex->id,
                    'title' => 'Mentioned in task: Finalize SSO SAML mapping',
                ],
                [
                    'org_id' => $acme->id,
                    'user_id' => $alex->id,
                    'type' => 'task.mentioned',
                    'body' => '@alex Can you confirm the Okta metadata URL before tomorrow?',
                    'url' => '/tasks',
                    'read_at' => null,
                ],
            );
        }

        if ($maya) {
            AppNotification::withoutGlobalScopes()->firstOrCreate(
                [
                    'org_id' => $acme->id,
                    'user_id' => $maya->id,
                    'title' => 'You were added to meeting: Executive Demo: Vanguard Cloud',
                ],
                [
                    'org_id' => $acme->id,
                    'user_id' => $maya->id,
                    'type' => 'event.invited',
                    'body' => 'Tomorrow at 10:00 AM',
                    'url' => '/calendar',
                    'read_at' => null,
                ],
            );
        }
    }
}

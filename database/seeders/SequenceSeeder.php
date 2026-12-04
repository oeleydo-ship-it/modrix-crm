<?php

namespace Database\Seeders;

use App\Models\Contact;
use App\Models\EmailTemplate;
use App\Models\Organization;
use App\Models\Sequence;
use App\Models\SequenceEnrollment;
use App\Models\SequenceStep;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Database\Seeder;

class SequenceSeeder extends Seeder
{
    public function run(): void
    {
        TenantContext::clear();

        $acme = Organization::where('slug', 'acme-corp')->first();
        if (! $acme) {
            return;
        }

        $alex = User::where('email', 'alex@modrixcrm.io')->first();
        $liam = User::where('email', 'liam@modrixcrm.io')->first();
        $outreachTemplate = EmailTemplate::withoutGlobalScopes()
            ->where('org_id', $acme->id)
            ->where('category', 'outreach')
            ->first();
        $onboardingTemplate = EmailTemplate::withoutGlobalScopes()
            ->where('org_id', $acme->id)
            ->where('category', 'onboarding')
            ->first();

        $contacts = Contact::withoutGlobalScopes()
            ->where('org_id', $acme->id)
            ->whereNotNull('email')
            ->orderBy('id')
            ->get();

        // 1. Enterprise Outbound Cadence
        $outbound = Sequence::withoutGlobalScopes()->updateOrCreate(
            ['org_id' => $acme->id, 'name' => 'Enterprise Outbound Cadence'],
            [
                'description' => '3-step executive outreach sequence for qualified enterprise prospects.',
                'active' => true,
            ]
        );

        $outboundSteps = [
            [
                'step_order' => 1,
                'delay_days' => 0,
                'subject' => 'Aligning {{company.name}} on faster revenue execution',
                'body' => "Hi {{contact.name}},\n\nI've been following the growth at {{company.name}} and wanted to share how ModrixCRM helps revenue and delivery teams stay aligned post-sale.\n\nWould you be open to a brief 15-minute intro this week?\n\nBest regards,\n{{user.name}}",
                'template_id' => $outreachTemplate?->id,
            ],
            [
                'step_order' => 2,
                'delay_days' => 3,
                'subject' => 'Quick follow-up for {{company.name}}',
                'body' => "Hi {{contact.name}},\n\nWanted to bubble this up in case my earlier note got buried. Happy to send over a 3-minute tailored walkthrough for {{company.name}}.\n\nBest,\n{{user.name}}",
                'template_id' => null,
            ],
            [
                'step_order' => 3,
                'delay_days' => 7,
                'subject' => 'Closing the loop — {{company.name}}',
                'body' => "Hi {{contact.name}},\n\nI won't crowd your inbox further if timing isn't right for {{company.name}} right now. Feel free to reply anytime if priorities shift.\n\nWarm regards,\n{{user.name}}",
                'template_id' => null,
            ],
        ];

        foreach ($outboundSteps as $stepData) {
            SequenceStep::withoutGlobalScopes()->updateOrCreate(
                [
                    'org_id' => $acme->id,
                    'sequence_id' => $outbound->id,
                    'step_order' => $stepData['step_order'],
                ],
                [
                    'delay_days' => $stepData['delay_days'],
                    'subject' => $stepData['subject'],
                    'body' => $stepData['body'],
                    'template_id' => $stepData['template_id'],
                ]
            );
        }

        if ($contacts->count() >= 3) {
            SequenceEnrollment::withoutGlobalScopes()->updateOrCreate(
                ['sequence_id' => $outbound->id, 'contact_id' => $contacts[0]->id],
                [
                    'org_id' => $acme->id,
                    'enrolled_by' => $alex?->id,
                    'current_step' => 3,
                    'status' => 'completed',
                    'next_send_at' => null,
                    'last_sent_at' => now()->subDays(2),
                ]
            );

            SequenceEnrollment::withoutGlobalScopes()->updateOrCreate(
                ['sequence_id' => $outbound->id, 'contact_id' => $contacts[1]->id],
                [
                    'org_id' => $acme->id,
                    'enrolled_by' => $alex?->id,
                    'current_step' => 2,
                    'status' => 'active',
                    'next_send_at' => now()->addDays(2),
                    'last_sent_at' => now()->subDay(),
                ]
            );

            SequenceEnrollment::withoutGlobalScopes()->updateOrCreate(
                ['sequence_id' => $outbound->id, 'contact_id' => $contacts[2]->id],
                [
                    'org_id' => $acme->id,
                    'enrolled_by' => $liam?->id ?? $alex?->id,
                    'current_step' => 1,
                    'status' => 'active',
                    'next_send_at' => now()->subMinutes(10),
                    'last_sent_at' => null,
                ]
            );
        }

        $outbound->update([
            'enrolled_count' => SequenceEnrollment::withoutGlobalScopes()->where('sequence_id', $outbound->id)->count(),
            'completed_count' => SequenceEnrollment::withoutGlobalScopes()->where('sequence_id', $outbound->id)->where('status', 'completed')->count(),
        ]);

        // 2. Customer Onboarding Drip
        $onboarding = Sequence::withoutGlobalScopes()->updateOrCreate(
            ['org_id' => $acme->id, 'name' => 'Customer Onboarding Drip'],
            [
                'description' => 'Automated welcome and milestone check-in cadence for new customers.',
                'active' => true,
            ]
        );

        $onboardingSteps = [
            [
                'step_order' => 1,
                'delay_days' => 0,
                'subject' => 'Welcome to ModrixCRM, {{contact.name}}!',
                'body' => "Hi {{contact.name}},\n\nWelcome aboard! We're thrilled to partner with {{company.name}}. Here is your kickoff checklist so we can get your team live smoothly.\n\nBest regards,\n{{user.name}}",
                'template_id' => $onboardingTemplate?->id,
            ],
            [
                'step_order' => 2,
                'delay_days' => 5,
                'subject' => 'Week 1 check-in for {{company.name}}',
                'body' => "Hi {{contact.name}},\n\nHow has your first week been going at {{company.name}}? Let me know if your team needs help configuring pipelines or permissions.\n\nBest,\n{{user.name}}",
                'template_id' => null,
            ],
        ];

        foreach ($onboardingSteps as $stepData) {
            SequenceStep::withoutGlobalScopes()->updateOrCreate(
                [
                    'org_id' => $acme->id,
                    'sequence_id' => $onboarding->id,
                    'step_order' => $stepData['step_order'],
                ],
                [
                    'delay_days' => $stepData['delay_days'],
                    'subject' => $stepData['subject'],
                    'body' => $stepData['body'],
                    'template_id' => $stepData['template_id'],
                ]
            );
        }

        if ($contacts->count() >= 5) {
            SequenceEnrollment::withoutGlobalScopes()->updateOrCreate(
                ['sequence_id' => $onboarding->id, 'contact_id' => $contacts[3]->id],
                [
                    'org_id' => $acme->id,
                    'enrolled_by' => $alex?->id,
                    'current_step' => 2,
                    'status' => 'active',
                    'next_send_at' => now()->addDays(3),
                    'last_sent_at' => now()->subDays(2),
                ]
            );

            SequenceEnrollment::withoutGlobalScopes()->updateOrCreate(
                ['sequence_id' => $onboarding->id, 'contact_id' => $contacts[4]->id],
                [
                    'org_id' => $acme->id,
                    'enrolled_by' => $liam?->id ?? $alex?->id,
                    'current_step' => 1,
                    'status' => 'paused',
                    'next_send_at' => now()->addDay(),
                    'last_sent_at' => null,
                ]
            );
        }

        $onboarding->update([
            'enrolled_count' => SequenceEnrollment::withoutGlobalScopes()->where('sequence_id', $onboarding->id)->count(),
            'completed_count' => SequenceEnrollment::withoutGlobalScopes()->where('sequence_id', $onboarding->id)->where('status', 'completed')->count(),
        ]);

        TenantContext::clear();
    }
}

<?php

namespace Database\Seeders;

use App\Models\EmailTemplate;
use App\Models\Organization;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Database\Seeder;

class EmailTemplateSeeder extends Seeder
{
    public function run(): void
    {
        TenantContext::clear();

        $acme = Organization::where('slug', 'acme-corp')->first();
        $starter = Organization::where('slug', 'starter-labs')->first();

        $alex = User::where('email', 'alex@modrixcrm.io')->first();
        $liam = User::where('email', 'liam@modrixcrm.io')->first();
        $maya = User::where('email', 'maya@modrixcrm.io')->first();

        if ($acme) {
            $templates = [
                [
                    'name' => 'Executive Discovery Outreach',
                    'category' => 'outreach',
                    'subject' => 'Aligning {{company.name}} on {{deal.title}}',
                    'body' => "Hi {{contact.name}},\n\nI've been following the growth at {{company.name}} and wanted to connect briefly regarding {{deal.title}}.\n\nOur revenue and delivery platform helps teams unify pipeline forecasting with post-sale onboarding so handoffs never stall. Would you be open to a 20-minute walkthrough later this week?\n\nBest regards,\n{{user.name}}",
                    'created_by' => $alex?->id,
                ],
                [
                    'name' => 'Post-Demo Follow-Up',
                    'category' => 'follow_up',
                    'subject' => 'Next steps & recap for {{company.name}}',
                    'body' => "Hi {{contact.name}},\n\nThank you for your time today! As promised, here is a quick recap of what we covered for {{company.name}} around {{deal.title}}:\n\n- Workspace multi-tenancy & RBAC controls\n- Automated deal risk scoring & executive reporting\n- Dedicated implementation milestones\n\nLet me know if there are any technical questions from your team.\n\nWarmly,\n{{user.name}}",
                    'created_by' => $liam?->id ?? $alex?->id,
                ],
                [
                    'name' => 'Proposal & Security Packet',
                    'category' => 'proposal',
                    'subject' => 'Commercial Proposal: {{deal.title}} — {{company.name}}',
                    'body' => "Hi {{contact.name}},\n\nAttached is the commercial proposal and SOC2 security summary for {{deal.title}}.\n\nWe've structured the rollout plan to get {{company.name}} live within 30 days with dedicated delivery support. Please let me know if your procurement team needs any redlines or additional documentation.\n\nBest,\n{{user.name}}",
                    'created_by' => $alex?->id,
                ],
                [
                    'name' => 'Customer Onboarding Kickoff',
                    'category' => 'onboarding',
                    'subject' => 'Welcome to ModrixCRM, {{contact.name}}!',
                    'body' => "Hi {{contact.name}},\n\nWelcome aboard! We're excited to kick off onboarding with {{company.name}}.\n\nI've prepared our milestone plan and initial workspace checklist so we can hit your target go-live smoothly. Please share two times that work for your team's kickoff call.\n\nBest regards,\n{{user.name}}",
                    'created_by' => $maya?->id ?? $alex?->id,
                ],
            ];

            foreach ($templates as $tpl) {
                EmailTemplate::withoutGlobalScopes()->updateOrCreate(
                    ['org_id' => $acme->id, 'name' => $tpl['name']],
                    [
                        'subject' => $tpl['subject'],
                        'body' => $tpl['body'],
                        'category' => $tpl['category'],
                        'created_by' => $tpl['created_by'],
                    ]
                );
            }
        }

        if ($starter) {
            EmailTemplate::withoutGlobalScopes()->updateOrCreate(
                ['org_id' => $starter->id, 'name' => 'Quick Intro & Demo Invite'],
                [
                    'subject' => 'Quick intro for {{company.name}}',
                    'body' => "Hi {{contact.name}},\n\nWould love to show how we can support {{company.name}} on {{deal.title}}. Do you have 15 minutes this week?\n\nBest,\n{{user.name}}",
                    'category' => 'outreach',
                    'created_by' => $alex?->id,
                ]
            );
        }

        TenantContext::clear();
    }
}

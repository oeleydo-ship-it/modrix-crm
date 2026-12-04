<?php

namespace Database\Seeders;

use App\Models\Automation;
use App\Models\AutomationRun;
use App\Models\Contact;
use App\Models\Deal;
use App\Models\Organization;
use App\Models\Project;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Database\Seeder;

class AutomationSeeder extends Seeder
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
        $project = Project::withoutGlobalScopes()->where('org_id', $acme->id)->orderBy('id')->first();
        $wonDeal = Deal::withoutGlobalScopes()->where('org_id', $acme->id)->where('stage', 'won')->first()
            ?? Deal::withoutGlobalScopes()->where('org_id', $acme->id)->first();
        $contact = Contact::withoutGlobalScopes()->where('org_id', $acme->id)->first();

        $definitions = [
            [
                'name' => 'Enterprise Deal Won → Onboarding Kickoff',
                'description' => 'Creates a high-priority onboarding task, logs a deal handoff note, and alerts admins when a $25k+ deal closes.',
                'trigger_event' => 'deal.won',
                'conditions' => ['min_value' => 25000],
                'actions' => [
                    [
                        'type' => 'create_task',
                        'title' => 'Kickoff onboarding for {{title}}',
                        'description' => 'Schedule technical kickoff and customer provisioning (${{value}}).',
                        'project_id' => $project?->id,
                        'assignee_id' => $maya?->id,
                        'priority' => 'high',
                        'due_days' => 1,
                    ],
                    [
                        'type' => 'create_activity',
                        'activity_type' => 'note',
                        'subject' => 'Closed-won automation: {{title}}',
                        'body' => 'Automated delivery handoff triggered upon closing deal.',
                    ],
                    [
                        'type' => 'send_notification',
                        'target' => 'admins',
                        'title' => 'Enterprise deal won: {{title}}',
                        'body' => 'Deal closed at ${{value}}. Delivery onboarding task assigned.',
                    ],
                ],
                'active' => true,
                'runs_count' => 2,
                'last_run_at' => now()->subHours(5),
                'seed_runs' => [
                    [
                        'trigger_event' => 'deal.won',
                        'entity_type' => 'deal',
                        'entity_id' => $wonDeal?->id,
                        'status' => 'success',
                        'summary' => 'Created task "Kickoff onboarding for '.($wonDeal?->title ?? 'Vanguard Enterprise Rollout').'"; Created note activity; Sent notification to 2 user(s)',
                        'executed_at' => now()->subHours(5),
                    ],
                    [
                        'trigger_event' => 'deal.won',
                        'entity_type' => 'deal',
                        'entity_id' => $wonDeal?->id,
                        'status' => 'skipped',
                        'summary' => 'Skipped: value (12,000) below min_value (25000)',
                        'executed_at' => now()->subDays(2),
                    ],
                ],
            ],
            [
                'name' => 'New Contact → Lead Scoring & Discovery Task',
                'description' => 'Automatically adds +15 lead score points to newly captured leads and schedules an intro call.',
                'trigger_event' => 'contact.created',
                'conditions' => ['lead_status' => 'new'],
                'actions' => [
                    [
                        'type' => 'update_lead_score',
                        'score_delta' => 15,
                    ],
                    [
                        'type' => 'create_task',
                        'title' => 'Discovery outreach: {{name}}',
                        'project_id' => $project?->id,
                        'assignee_id' => $alex?->id,
                        'priority' => 'medium',
                        'due_days' => 1,
                    ],
                ],
                'active' => true,
                'runs_count' => 3,
                'last_run_at' => now()->subDay(),
                'seed_runs' => [
                    [
                        'trigger_event' => 'contact.created',
                        'entity_type' => 'contact',
                        'entity_id' => $contact?->id,
                        'status' => 'success',
                        'summary' => 'Updated '.($contact?->name ?? 'Elena Rostova').' lead score (70 → 85); Created task "Discovery outreach"',
                        'executed_at' => now()->subDay(),
                    ],
                ],
            ],
            [
                'name' => 'Negotiation Stage → Executive Review Alert',
                'description' => 'Notifies leadership and logs a deal timeline note whenever an opportunity enters negotiation.',
                'trigger_event' => 'deal.stage_changed',
                'conditions' => ['stage' => 'negotiation'],
                'actions' => [
                    [
                        'type' => 'send_notification',
                        'target' => 'admins',
                        'title' => 'Deal entered negotiation: {{title}}',
                        'body' => 'Review redlines and pricing approval (${{value}}).',
                    ],
                    [
                        'type' => 'create_activity',
                        'activity_type' => 'note',
                        'subject' => 'Entered negotiation stage',
                        'body' => 'Executive notification dispatched automatically.',
                    ],
                ],
                'active' => true,
                'runs_count' => 1,
                'last_run_at' => now()->subDays(3),
                'seed_runs' => [
                    [
                        'trigger_event' => 'deal.stage_changed',
                        'entity_type' => 'deal',
                        'entity_id' => $wonDeal?->id,
                        'status' => 'success',
                        'summary' => 'Sent notification "Deal entered negotiation" to 2 user(s); Created note activity',
                        'executed_at' => now()->subDays(3),
                    ],
                ],
            ],
            [
                'name' => 'Urgent Support Ticket → Triage Escalation',
                'description' => 'Escalates urgent incoming support tickets to workspace owners and creates a same-day triage task.',
                'trigger_event' => 'ticket.created',
                'conditions' => ['priority' => 'urgent'],
                'actions' => [
                    [
                        'type' => 'send_notification',
                        'target' => 'admins',
                        'title' => 'Urgent ticket: {{title}}',
                        'body' => 'Immediate engineering triage requested.',
                    ],
                    [
                        'type' => 'create_task',
                        'title' => 'Triage urgent ticket: {{title}}',
                        'project_id' => $project?->id,
                        'assignee_id' => $maya?->id,
                        'priority' => 'urgent',
                        'due_days' => 0,
                    ],
                ],
                'active' => false,
                'runs_count' => 0,
                'last_run_at' => null,
                'seed_runs' => [],
            ],
        ];

        foreach ($definitions as $def) {
            $seedRuns = $def['seed_runs'];
            unset($def['seed_runs']);

            $automation = Automation::withoutGlobalScopes()->firstOrCreate(
                [
                    'org_id' => $acme->id,
                    'name' => $def['name'],
                ],
                [
                    ...$def,
                    'org_id' => $acme->id,
                ]
            );

            if ($automation->runs()->withoutGlobalScopes()->count() === 0) {
                foreach ($seedRuns as $runData) {
                    AutomationRun::withoutGlobalScopes()->create([
                        ...$runData,
                        'org_id' => $acme->id,
                        'automation_id' => $automation->id,
                    ]);
                }
            }
        }
    }
}

<?php

namespace App\Services;

use App\Models\Automation;
use App\Models\ContactList;
use App\Models\EmailCampaign;
use App\Models\EmailTemplate;
use App\Models\Organization;
use App\Models\Segment;
use App\Models\Sequence;
use App\Models\SequenceStep;
use App\Models\User;

class WorkspaceStarterTemplateService
{
    /**
     * Provision ready-made starter templates for Email Marketing, Automations,
     * Segments, and Sequences whenever a new workspace is created.
     */
    public function seedForOrganization(Organization $organization, ?User $owner = null): void
    {
        $orgId = (int) $organization->id;
        $ownerId = $owner?->id;

        $emailTemplates = $this->seedEmailMarketing($orgId, $ownerId, $organization->name);
        $this->seedAutomations($orgId, $ownerId);
        $this->seedSegments($orgId, $ownerId);
        $this->seedSequences($orgId, $emailTemplates);
    }

    /**
     * @return array<string, EmailTemplate>
     */
    private function seedEmailMarketing(int $orgId, ?int $ownerId, string $orgName): array
    {
        $templateDefinitions = [
            'outreach' => [
                'name' => 'Executive Discovery Outreach',
                'category' => 'outreach',
                'subject' => 'Aligning {{company.name}} on {{deal.title}}',
                'body' => "Hi {{contact.name}},\n\nI've been following the growth at {{company.name}} and wanted to connect briefly regarding {{deal.title}}.\n\nOur team helps organizations streamline pipeline execution and project delivery in one workspace. Would you be open to a 15-minute intro this week?\n\nBest regards,\n{{user.name}}",
            ],
            'follow_up' => [
                'name' => 'Post-Demo Follow-Up',
                'category' => 'follow_up',
                'subject' => 'Next steps & recap for {{company.name}}',
                'body' => "Hi {{contact.name}},\n\nThank you for your time today! Here is a quick recap of what we covered for {{company.name}}:\n\n- Key goals & timeline\n- Recommended rollout milestones\n- Next steps for team onboarding\n\nLet me know if you have any questions.\n\nWarmly,\n{{user.name}}",
            ],
            'proposal' => [
                'name' => 'Commercial Proposal & Next Steps',
                'category' => 'proposal',
                'subject' => 'Proposal for {{company.name}} — {{deal.title}}',
                'body' => "Hi {{contact.name}},\n\nPlease find our commercial proposal for {{deal.title}}.\n\nWe've structured the rollout to get {{company.name}} up and running smoothly with dedicated support. Let us know if your team needs any adjustments.\n\nBest,\n{{user.name}}",
            ],
            'onboarding' => [
                'name' => 'Welcome & Onboarding Kickoff',
                'category' => 'onboarding',
                'subject' => "Welcome to {$orgName}, {{contact.name}}!",
                'body' => "Hi {{contact.name}},\n\nWelcome aboard! We're excited to kick off onboarding with {{company.name}}.\n\nWe've prepared your initial milestone plan so we can hit your target go-live smoothly. Please share two times that work for your kickoff call.\n\nBest regards,\n{{user.name}}",
            ],
        ];

        $createdTemplates = [];
        foreach ($templateDefinitions as $key => $tpl) {
            $createdTemplates[$key] = EmailTemplate::withoutGlobalScopes()->firstOrCreate(
                ['org_id' => $orgId, 'name' => $tpl['name']],
                [
                    'subject' => $tpl['subject'],
                    'body' => $tpl['body'],
                    'category' => $tpl['category'],
                    'created_by' => $ownerId,
                ],
            );
        }

        $leadsList = ContactList::withoutGlobalScopes()->firstOrCreate(
            ['org_id' => $orgId, 'name' => 'Active Leads & Prospects'],
            [
                'slug' => ContactList::generateUniqueSlug('Active Leads & Prospects', $orgId),
                'description' => 'Starter audience list for inbound leads and outbound prospects.',
                'color' => '#2563EB',
                'audience_type' => 'leads',
                'created_by' => $ownerId,
            ],
        );

        $customersList = ContactList::withoutGlobalScopes()->firstOrCreate(
            ['org_id' => $orgId, 'name' => 'Customers & VIP Accounts'],
            [
                'slug' => ContactList::generateUniqueSlug('Customers & VIP Accounts', $orgId),
                'description' => 'Starter audience list for converted customers and key stakeholders.',
                'color' => '#10B981',
                'audience_type' => 'contacts',
                'created_by' => $ownerId,
            ],
        );

        EmailCampaign::withoutGlobalScopes()->firstOrCreate(
            ['org_id' => $orgId, 'name' => 'New Lead Welcome Broadcast'],
            [
                'subject' => $createdTemplates['outreach']->subject,
                'preview_text' => 'Ready-made intro campaign template — customize and send.',
                'body' => $createdTemplates['outreach']->body,
                'email_template_id' => $createdTemplates['outreach']->id,
                'contact_list_id' => $leadsList->id,
                'audience_filter' => 'all_leads',
                'track_opens' => true,
                'track_clicks' => true,
                'include_unsubscribe' => true,
                'send_as_html' => true,
                'status' => 'draft',
                'created_by' => $ownerId,
            ],
        );

        EmailCampaign::withoutGlobalScopes()->firstOrCreate(
            ['org_id' => $orgId, 'name' => 'Customer Onboarding & Check-In'],
            [
                'subject' => $createdTemplates['onboarding']->subject,
                'preview_text' => 'Ready-made customer onboarding broadcast template.',
                'body' => $createdTemplates['onboarding']->body,
                'email_template_id' => $createdTemplates['onboarding']->id,
                'contact_list_id' => $customersList->id,
                'audience_filter' => 'all_contacts',
                'track_opens' => true,
                'track_clicks' => true,
                'include_unsubscribe' => true,
                'send_as_html' => true,
                'status' => 'draft',
                'created_by' => $ownerId,
            ],
        );

        return $createdTemplates;
    }

    private function seedAutomations(int $orgId, ?int $ownerId): void
    {
        $definitions = [
            [
                'name' => 'New Lead → Auto-Score & Discovery Task',
                'description' => 'Automatically adds +15 lead score points to newly captured leads and schedules an intro follow-up task.',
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
                        'assignee_id' => $ownerId,
                        'priority' => 'medium',
                        'due_days' => 1,
                    ],
                ],
                'active' => true,
            ],
            [
                'name' => 'Deal Won → Onboarding Kickoff & Alert',
                'description' => 'Creates an onboarding task, logs a deal handoff note, and notifies admins when a deal is marked Won.',
                'trigger_event' => 'deal.won',
                'conditions' => ['min_value' => 1000],
                'actions' => [
                    [
                        'type' => 'create_task',
                        'title' => 'Kickoff onboarding for {{title}}',
                        'description' => 'Schedule customer kickoff and delivery setup (${{value}}).',
                        'assignee_id' => $ownerId,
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
                        'title' => 'Deal won: {{title}}',
                        'body' => 'Deal closed at ${{value}}. Onboarding task assigned.',
                    ],
                ],
                'active' => true,
            ],
            [
                'name' => 'Deal Stage Changed → Owner Notification',
                'description' => 'Notifies the deal owner whenever an opportunity advances to a new pipeline stage.',
                'trigger_event' => 'deal.stage_changed',
                'conditions' => [],
                'actions' => [
                    [
                        'type' => 'send_notification',
                        'target' => 'owner',
                        'title' => 'Deal stage updated: {{title}}',
                        'body' => 'Opportunity moved to {{stage}}.',
                    ],
                ],
                'active' => false,
            ],
        ];

        foreach ($definitions as $def) {
            Automation::withoutGlobalScopes()->firstOrCreate(
                ['org_id' => $orgId, 'name' => $def['name']],
                [
                    'description' => $def['description'],
                    'trigger_event' => $def['trigger_event'],
                    'conditions' => $def['conditions'],
                    'actions' => $def['actions'],
                    'active' => $def['active'],
                    'runs_count' => 0,
                    'created_by' => $ownerId,
                ],
            );
        }
    }

    private function seedSegments(int $orgId, ?int $ownerId): void
    {
        $definitions = [
            [
                'name' => 'High-Intent Qualified Leads',
                'description' => 'Active prospects with lead score 75+ excluding churned accounts.',
                'entity_type' => 'contact',
                'match_mode' => 'all',
                'rules' => [
                    ['field' => 'lead_score', 'operator' => 'gte', 'value' => '75'],
                    ['field' => 'lead_status', 'operator' => 'not_equals', 'value' => 'churned'],
                ],
            ],
            [
                'name' => 'Confirmed Customers',
                'description' => 'Converted customer contacts for retention and expansion campaigns.',
                'entity_type' => 'contact',
                'match_mode' => 'all',
                'rules' => [
                    ['field' => 'lead_status', 'operator' => 'equals', 'value' => 'customer'],
                ],
            ],
            [
                'name' => 'High-Value Active Pipeline',
                'description' => 'Deals valued at $10,000+ across active pipeline stages.',
                'entity_type' => 'deal',
                'match_mode' => 'all',
                'rules' => [
                    ['field' => 'value', 'operator' => 'gte', 'value' => '10000'],
                ],
            ],
            [
                'name' => 'Strategic Target Accounts',
                'description' => 'Companies with $50,000+ annual recurring revenue.',
                'entity_type' => 'company',
                'match_mode' => 'all',
                'rules' => [
                    ['field' => 'arr', 'operator' => 'gte', 'value' => '50000'],
                ],
            ],
        ];

        foreach ($definitions as $data) {
            Segment::withoutGlobalScopes()->firstOrCreate(
                ['org_id' => $orgId, 'name' => $data['name']],
                [
                    'description' => $data['description'],
                    'entity_type' => $data['entity_type'],
                    'match_mode' => $data['match_mode'],
                    'created_by' => $ownerId,
                    'rules' => $data['rules'],
                    'cached_count' => 0,
                ],
            );
        }
    }

    /**
     * @param array<string, EmailTemplate> $emailTemplates
     */
    private function seedSequences(int $orgId, array $emailTemplates): void
    {
        $outbound = Sequence::withoutGlobalScopes()->firstOrCreate(
            ['org_id' => $orgId, 'name' => 'Outbound Discovery Cadence'],
            [
                'description' => '3-step outreach sequence for newly qualified leads and prospects.',
                'active' => true,
            ],
        );

        $outboundSteps = [
            [
                'step_order' => 1,
                'delay_days' => 0,
                'subject' => 'Quick intro for {{company.name}}',
                'body' => "Hi {{contact.name}},\n\nWanted to connect briefly regarding {{company.name}} and share how our team helps streamline sales and delivery.\n\nDo you have 15 minutes this week?\n\nBest regards,\n{{user.name}}",
                'template_id' => $emailTemplates['outreach']?->id ?? null,
            ],
            [
                'step_order' => 2,
                'delay_days' => 3,
                'subject' => 'Following up — {{company.name}}',
                'body' => "Hi {{contact.name}},\n\nJust bubbling this up in case my earlier note got buried. Happy to send over a quick walkthrough tailored to {{company.name}}.\n\nBest,\n{{user.name}}",
                'template_id' => $emailTemplates['follow_up']?->id ?? null,
            ],
            [
                'step_order' => 3,
                'delay_days' => 7,
                'subject' => 'Closing the loop — {{company.name}}',
                'body' => "Hi {{contact.name}},\n\nI won't crowd your inbox further if timing isn't right for {{company.name}}. Feel free to reply anytime if priorities shift.\n\nWarm regards,\n{{user.name}}",
                'template_id' => null,
            ],
        ];

        foreach ($outboundSteps as $step) {
            SequenceStep::withoutGlobalScopes()->firstOrCreate(
                [
                    'org_id' => $orgId,
                    'sequence_id' => $outbound->id,
                    'step_order' => $step['step_order'],
                ],
                [
                    'delay_days' => $step['delay_days'],
                    'subject' => $step['subject'],
                    'body' => $step['body'],
                    'template_id' => $step['template_id'],
                ],
            );
        }

        $onboarding = Sequence::withoutGlobalScopes()->firstOrCreate(
            ['org_id' => $orgId, 'name' => 'Customer Onboarding Drip'],
            [
                'description' => '2-step welcome and check-in sequence for newly converted customers.',
                'active' => true,
            ],
        );

        $onboardingSteps = [
            [
                'step_order' => 1,
                'delay_days' => 0,
                'subject' => 'Welcome aboard, {{contact.name}}!',
                'body' => "Hi {{contact.name}},\n\nWelcome! We're excited to kick off onboarding with {{company.name}}. Reply anytime with questions.\n\nBest,\n{{user.name}}",
                'template_id' => $emailTemplates['onboarding']?->id ?? null,
            ],
            [
                'step_order' => 2,
                'delay_days' => 5,
                'subject' => 'How is onboarding going for {{company.name}}?',
                'body' => "Hi {{contact.name}},\n\nChecking in to make sure your team at {{company.name}} has everything needed for a smooth launch.\n\nBest,\n{{user.name}}",
                'template_id' => null,
            ],
        ];

        foreach ($onboardingSteps as $step) {
            SequenceStep::withoutGlobalScopes()->firstOrCreate(
                [
                    'org_id' => $orgId,
                    'sequence_id' => $onboarding->id,
                    'step_order' => $step['step_order'],
                ],
                [
                    'delay_days' => $step['delay_days'],
                    'subject' => $step['subject'],
                    'body' => $step['body'],
                    'template_id' => $step['template_id'],
                ],
            );
        }
    }
}

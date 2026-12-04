<?php

namespace Database\Seeders;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Organization;
use App\Models\Project;
use App\Models\Ticket;
use App\Models\TicketReply;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Database\Seeder;

class TicketSeeder extends Seeder
{
    public function run(): void
    {
        TenantContext::clear();

        $acme = Organization::where('slug', 'acme-corp')->first();
        if (! $acme) {
            return;
        }

        TenantContext::set($acme, 'owner');

        $alex = User::where('email', 'alex@modrixcrm.io')->first();
        $maya = User::where('email', 'maya@modrixcrm.io')->first();
        $liam = User::where('email', 'liam@modrixcrm.io')->first();

        $companies = Company::withoutGlobalScopes()
            ->where('org_id', $acme->id)
            ->orderBy('id')
            ->get();
        $contacts = Contact::withoutGlobalScopes()
            ->where('org_id', $acme->id)
            ->orderBy('id')
            ->get();
        $projects = Project::withoutGlobalScopes()
            ->where('org_id', $acme->id)
            ->orderBy('id')
            ->get();

        $vanguard = $companies->get(0);
        $meridian = $companies->get(1) ?? $vanguard;
        $helios = $companies->get(2) ?? $vanguard;
        $northstar = $companies->get(3) ?? $vanguard;
        $kestrel = $companies->get(4) ?? $vanguard;

        $c1 = $contacts->firstWhere('company_id', $vanguard?->id) ?? $contacts->get(0);
        $c2 = $contacts->firstWhere('company_id', $meridian?->id) ?? $contacts->get(1) ?? $c1;
        $c3 = $contacts->firstWhere('company_id', $helios?->id) ?? $contacts->get(2) ?? $c1;
        $c4 = $contacts->firstWhere('company_id', $northstar?->id) ?? $contacts->get(3) ?? $c1;
        $c5 = $contacts->firstWhere('company_id', $kestrel?->id) ?? $contacts->get(4) ?? $c1;

        $proj1 = $projects->get(0);
        $proj2 = $projects->get(1) ?? $proj1;

        $ticketsSpec = [
            [
                'number' => 'TKT-0001',
                'company_id' => $vanguard?->id,
                'contact_id' => $c1?->id,
                'project_id' => $proj1?->id,
                'assignee_id' => $maya?->id,
                'subject' => 'SAML SSO assertion fails for secondary Okta domain',
                'description' => 'Users authenticating from our eu.vanguardcloud.io subdomain receive a 403 Invalid Audience error after the certificate rotation.',
                'status' => 'in_progress',
                'priority' => 'urgent',
                'category' => 'bug',
                'sla_due_at' => now()->addHours(2),
                'resolved_at' => null,
                'replies' => [
                    [
                        'author_id' => null,
                        'contact_id' => $c1?->id,
                        'is_internal' => false,
                        'body' => 'Our EU engineering team is blocked from signing in since 08:30 UTC. Can you verify the IdP metadata XML we uploaded?',
                    ],
                    [
                        'author_id' => $maya?->id,
                        'contact_id' => null,
                        'is_internal' => true,
                        'body' => 'Checked tenant logs: ACS URL matches, but Audience URI still references the legacy staging entity ID. Updating the config now.',
                    ],
                    [
                        'author_id' => $maya?->id,
                        'contact_id' => null,
                        'is_internal' => false,
                        'body' => 'Hi Elena, we identified the Audience URI mismatch from the metadata rotation and are deploying the updated SSO configuration now.',
                    ],
                ],
            ],
            [
                'number' => 'TKT-0002',
                'company_id' => $helios?->id,
                'contact_id' => $c3?->id,
                'project_id' => $proj2?->id,
                'assignee_id' => $liam?->id,
                'subject' => 'Requesting HIPAA BAA countersignature & audit export access',
                'description' => 'InfoSec needs read-only audit log export permissions enabled for our compliance officer prior to production cutover.',
                'status' => 'open',
                'priority' => 'high',
                'category' => 'onboarding',
                'sla_due_at' => now()->addHours(3),
                'resolved_at' => null,
                'replies' => [
                    [
                        'author_id' => $alex?->id,
                        'contact_id' => null,
                        'is_internal' => true,
                        'body' => 'Legal approved the redlined BAA yesterday; Maya is enabling audit export role permissions today.',
                    ],
                ],
            ],
            [
                'number' => 'TKT-0003',
                'company_id' => $meridian?->id,
                'contact_id' => $c2?->id,
                'project_id' => null,
                'assignee_id' => $alex?->id,
                'subject' => 'Duplicate invoice line item tax on Q1 renewal',
                'description' => 'Invoice INV-0002 shows NY state tax applied twice on the Enterprise Seats bundle. Please review and reissue.',
                'status' => 'waiting_customer',
                'priority' => 'high',
                'category' => 'billing',
                'sla_due_at' => now()->addHours(18),
                'resolved_at' => null,
                'replies' => [
                    [
                        'author_id' => $alex?->id,
                        'contact_id' => null,
                        'is_internal' => false,
                        'body' => 'Hi Sophia, we corrected the tax exemption flag on your billing profile and sent an updated invoice PDF. Could you confirm receipt with AP?',
                    ],
                ],
            ],
            [
                'number' => 'TKT-0004',
                'company_id' => $northstar?->id,
                'contact_id' => $c4?->id,
                'project_id' => null,
                'assignee_id' => $maya?->id,
                'subject' => 'Support bulk CSV export with custom deal pipeline columns',
                'description' => 'Our regional ops managers would like to export filtered pipeline snapshots with probability-weighted ARR columns.',
                'status' => 'open',
                'priority' => 'medium',
                'category' => 'feature',
                'sla_due_at' => now()->addDays(2),
                'resolved_at' => null,
                'replies' => [
                    [
                        'author_id' => $liam?->id,
                        'contact_id' => null,
                        'is_internal' => true,
                        'body' => 'Logged as product feedback for Q2 reporting roadmap; Northstar is an enterprise expansion target.',
                    ],
                ],
            ],
            [
                'number' => 'TKT-0005',
                'company_id' => $vanguard?->id,
                'contact_id' => $c1?->id,
                'project_id' => $proj1?->id,
                'assignee_id' => $liam?->id,
                'subject' => 'Webhook signature verification example for Node 22',
                'description' => 'Looking for a quick snippet verifying X-Modrix-Signature HMAC-SHA256 headers using raw request buffers.',
                'status' => 'resolved',
                'priority' => 'low',
                'category' => 'support',
                'sla_due_at' => now()->subHours(6),
                'resolved_at' => now()->subHours(2),
                'replies' => [
                    [
                        'author_id' => $liam?->id,
                        'contact_id' => null,
                        'is_internal' => false,
                        'body' => 'Shared the Express raw-body HMAC-SHA256 verification snippet and confirmed 200 OK deliveries in staging.',
                    ],
                ],
            ],
            [
                'number' => 'TKT-0006',
                'company_id' => $kestrel?->id,
                'contact_id' => $c5?->id,
                'project_id' => null,
                'assignee_id' => $maya?->id,
                'subject' => 'Rate limit increase for sandbox API key',
                'description' => 'Integration tests hit 429 during nightly regression runs; requesting temporary burst allowance to 300 req/min.',
                'status' => 'closed',
                'priority' => 'medium',
                'category' => 'support',
                'sla_due_at' => now()->subHours(12),
                'resolved_at' => now()->subHours(4),
                'replies' => [
                    [
                        'author_id' => $maya?->id,
                        'contact_id' => null,
                        'is_internal' => false,
                        'body' => 'Burst limit raised to 300 req/min for your sandbox key. Nightly CI suite passed without throttling.',
                    ],
                ],
            ],
        ];

        foreach ($ticketsSpec as $spec) {
            $replies = $spec['replies'];
            unset($spec['replies']);

            $ticket = Ticket::withoutGlobalScopes()->firstOrCreate(
                ['org_id' => $acme->id, 'number' => $spec['number']],
                $spec
            );

            if ($ticket->replies()->count() === 0) {
                foreach ($replies as $replyData) {
                    TicketReply::withoutGlobalScopes()->create([
                        'org_id' => $acme->id,
                        'ticket_id' => $ticket->id,
                        ...$replyData,
                    ]);
                }
            }
        }

        TenantContext::clear();
    }
}

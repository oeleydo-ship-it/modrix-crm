<?php

namespace Database\Seeders;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Contract;
use App\Models\Deal;
use App\Models\Organization;
use App\Models\Playbook;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Database\Seeder;

class ExtrasSeeder extends Seeder
{
    public function run(): void
    {
        TenantContext::clear();

        $acme = Organization::where('slug', 'acme-corp')->first();
        if (! $acme) {
            return;
        }

        $alex = User::where('email', 'alex@modrixcrm.io')->first();
        $maya = User::where('email', 'maya@modrixcrm.io')->first() ?? $alex;
        $liam = User::where('email', 'liam@modrixcrm.io')->first() ?? $alex;

        $companies = Company::withoutGlobalScopes()
            ->where('org_id', $acme->id)
            ->orderBy('id')
            ->get();
        $contacts = Contact::withoutGlobalScopes()
            ->where('org_id', $acme->id)
            ->orderBy('id')
            ->get();
        $deals = Deal::withoutGlobalScopes()
            ->where('org_id', $acme->id)
            ->orderBy('id')
            ->get();

        $c1 = $companies->get(0);
        $c2 = $companies->get(1) ?? $c1;
        $c3 = $companies->get(2) ?? $c1;
        $c4 = $companies->get(3) ?? $c1;

        $ct1 = $contacts->firstWhere('company_id', $c1?->id) ?? $contacts->get(0);
        $ct2 = $contacts->firstWhere('company_id', $c2?->id) ?? $contacts->get(1) ?? $ct1;
        $ct3 = $contacts->firstWhere('company_id', $c3?->id) ?? $contacts->get(2) ?? $ct1;
        $ct4 = $contacts->firstWhere('company_id', $c4?->id) ?? $contacts->get(3) ?? $ct1;

        $d1 = $deals->get(0);
        $d2 = $deals->get(1) ?? $d1;
        $d3 = $deals->get(2) ?? $d1;
        $d4 = $deals->get(3) ?? $d1;

        Contract::withoutGlobalScopes()->updateOrCreate(
            ['org_id' => $acme->id, 'number' => 'CTR-0001'],
            [
                'title' => 'Vanguard Enterprise Platform MSA',
                'company_id' => $c1?->id,
                'contact_id' => $ct1?->id,
                'deal_id' => $d1?->id,
                'owner_id' => $alex?->id,
                'status' => 'signed',
                'value' => 125000.00,
                'start_date' => now()->subDays(345)->toDateString(),
                'end_date' => now()->addDays(20)->toDateString(),
                'auto_renew' => true,
                'terms' => "MASTER SERVICES AGREEMENT — CTR-0001\n\n1. SCOPE\nEnterprise CRM & Delivery Platform subscription for up to 250 seats, including SAML SSO and webhook sync.\n\n2. FEES\n$125,000.00 USD annually, Net-30.\n\n3. RENEWAL\nAutomatically renews for successive 12-month periods unless written notice is provided 30 days prior to term end.",
                'sent_at' => now()->subDays(350),
                'signed_at' => now()->subDays(346),
                'signed_by_name' => $ct1?->name ?? 'Elena Rostova',
                'signed_ip' => '198.51.100.42',
                'sign_token' => 'acme_ctr_0001_signed_token',
            ]
        );

        Contract::withoutGlobalScopes()->updateOrCreate(
            ['org_id' => $acme->id, 'number' => 'CTR-0002'],
            [
                'title' => 'Meridian Multi-Entity Subscription Agreement',
                'company_id' => $c2?->id,
                'contact_id' => $ct2?->id,
                'deal_id' => $d3?->id,
                'owner_id' => $alex?->id,
                'status' => 'sent',
                'value' => 145000.00,
                'start_date' => now()->toDateString(),
                'end_date' => now()->addYear()->toDateString(),
                'auto_renew' => true,
                'terms' => "MASTER SERVICES AGREEMENT — CTR-0002\n\n1. SCOPE\nMulti-entity workspace licensing, SOC 2 compliance controls, and executive analytics.\n\n2. FEES\n$145,000.00 USD annual subscription, payable Net-30 upon execution.\n\n3. CONFIDENTIALITY\nMutual NDA protections apply throughout the active subscription term and 3 years thereafter.",
                'sent_at' => now()->subDays(2),
                'sign_token' => 'acme_ctr_0002_awaiting_sign',
            ]
        );

        Contract::withoutGlobalScopes()->updateOrCreate(
            ['org_id' => $acme->id, 'number' => 'CTR-0003'],
            [
                'title' => 'Northstar Global Ops Command Center SOW',
                'company_id' => $c4?->id,
                'contact_id' => $ct4?->id,
                'deal_id' => $d4?->id,
                'owner_id' => $liam?->id,
                'status' => 'draft',
                'value' => 210000.00,
                'start_date' => now()->addDays(7)->toDateString(),
                'end_date' => now()->addYear()->addDays(7)->toDateString(),
                'auto_renew' => false,
                'terms' => "STATEMENT OF WORK — CTR-0003\n\n1. DELIVERABLES\nMulti-region tenant provisioning, fleet telemetry webhooks, and dedicated onboarding squad.\n\n2. COMMERCIALS\n$210,000.00 USD fixed-term annual commitment.",
            ]
        );

        Contract::withoutGlobalScopes()->updateOrCreate(
            ['org_id' => $acme->id, 'number' => 'CTR-0004'],
            [
                'title' => 'Helios Clinical Pipeline BAA & License',
                'company_id' => $c3?->id,
                'contact_id' => $ct3?->id,
                'deal_id' => $d2?->id,
                'owner_id' => $maya?->id,
                'status' => 'signed',
                'value' => 68000.00,
                'start_date' => now()->subDays(120)->toDateString(),
                'end_date' => now()->addDays(245)->toDateString(),
                'auto_renew' => true,
                'terms' => "BUSINESS ASSOCIATE & LICENSE AGREEMENT — CTR-0004\n\n1. COMPLIANCE\nHIPAA-aligned encryption at rest and in transit, audit log retention, and role-based tenant isolation.\n\n2. FEES\n$68,000.00 USD annual platform & compliance package.",
                'sent_at' => now()->subDays(125),
                'signed_at' => now()->subDays(121),
                'signed_by_name' => $ct3?->name ?? 'Dr. Priya Nair',
                'signed_ip' => '203.0.113.19',
                'sign_token' => 'acme_ctr_0004_signed_token',
            ]
        );

        Playbook::withoutGlobalScopes()->updateOrCreate(
            ['org_id' => $acme->id, 'slug' => 'enterprise-meddpicc-discovery-playbook'],
            [
                'author_id' => $alex?->id,
                'title' => 'Enterprise MEDDPICC Discovery Playbook',
                'category' => 'sales',
                'summary' => 'Structured discovery framework for qualifying $50k+ enterprise deals and identifying the economic buyer.',
                'content' => "## Objective\nQualify enterprise opportunities within the first two discovery calls using MEDDPICC.\n\n## Checklist\n1. Quantify business pain and executive Metrics.\n2. Identify the Economic Buyer before sending pricing.\n3. Map Decision Criteria, Procurement Process, and Paper Process.\n4. Confirm a Champion with internal influence and schedule next steps on the call.",
                'pinned' => true,
                'views_count' => 42,
            ]
        );

        Playbook::withoutGlobalScopes()->updateOrCreate(
            ['org_id' => $acme->id, 'slug' => '30-day-enterprise-customer-onboarding'],
            [
                'author_id' => $maya?->id,
                'title' => '30-Day Enterprise Customer Onboarding',
                'category' => 'onboarding',
                'summary' => 'Day-by-day kickoff, SSO setup, data migration, and milestone sign-off checklist for new enterprise accounts.',
                'content' => "## Phase 1 (Days 1–7): Kickoff & Identity\n- Confirm project milestones in ModrixCRM.\n- Provision SAML SSO and workspace roles.\n\n## Phase 2 (Days 8–21): Data & Integrations\n- Import contacts/deals and validate webhook HMAC endpoints.\n\n## Phase 3 (Days 22–30): Go-Live\n- Train champions and transition to steady-state QBR cadence.",
                'pinned' => true,
                'views_count' => 31,
            ]
        );

        Playbook::withoutGlobalScopes()->updateOrCreate(
            ['org_id' => $acme->id, 'slug' => 'high-severity-support-sla-escalation'],
            [
                'author_id' => $maya?->id,
                'title' => 'High-Severity Support SLA & Escalation',
                'category' => 'support',
                'summary' => 'Response SLAs, triage steps, and engineering escalation protocol for urgent customer tickets.',
                'content' => "## Response Targets\n- Urgent: 15-minute acknowledgment, 2-hour mitigation update.\n- High: 1-hour acknowledgment.\n\n## Escalation Flow\n1. Verify tenant impact and reproduction steps.\n2. Attach audit/webhook logs to the ticket.\n3. Page on-call engineering lead if SLA breach is within 30 minutes.",
                'pinned' => false,
                'views_count' => 19,
            ]
        );

        Playbook::withoutGlobalScopes()->updateOrCreate(
            ['org_id' => $acme->id, 'slug' => 'webhook-hmac-security-verification-guide'],
            [
                'author_id' => $liam?->id,
                'title' => 'Webhook HMAC Security & Verification Guide',
                'category' => 'engineering',
                'summary' => 'Reference implementation for verifying X-Modrix-Signature headers and handling retries safely.',
                'content' => "## Signature Verification\nEvery outbound webhook includes `X-Modrix-Signature: sha256=<hmac>` computed over the raw JSON body.\n\n## Best Practices\n1. Use constant-time comparison (`hash_equals`).\n2. Return HTTP 2xx within 3 seconds and process heavy work asynchronously.\n3. Deduplicate events using payload timestamps and entity IDs.",
                'pinned' => false,
                'views_count' => 27,
            ]
        );

        TenantContext::clear();
    }
}

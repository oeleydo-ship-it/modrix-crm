<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;

class ContractTemplate extends Model
{
    use BelongsToOrganization;

    public const CATEGORIES = [
        'msa',
        'nda',
        'sow',
        'sla',
        'dpa',
        'retainer',
        'custom',
    ];

    protected $fillable = [
        'org_id',
        'name',
        'category',
        'description',
        'content',
        'is_system',
    ];

    protected function casts(): array
    {
        return [
            'is_system' => 'boolean',
        ];
    }

    /**
     * Ensure default rich-text contract templates exist for the organization and return all templates.
     *
     * @return Collection<int, static>
     */
    public static function forOrganization(int $orgId): Collection
    {
        $existing = static::withoutGlobalScopes()
            ->where('org_id', $orgId)
            ->orderByDesc('is_system')
            ->orderBy('name')
            ->get();

        if ($existing->isEmpty()) {
            foreach (static::defaultTemplatesPayload() as $tpl) {
                static::withoutGlobalScopes()->create([
                    'org_id' => $orgId,
                    ...$tpl,
                ]);
            }

            $existing = static::withoutGlobalScopes()
                ->where('org_id', $orgId)
                ->orderByDesc('is_system')
                ->orderBy('name')
                ->get();
        }

        return $existing;
    }

    /**
     * @return array<int, array{name: string, category: string, description: string, is_system: bool, content: string}>
     */
    public static function defaultTemplatesPayload(): array
    {
        return [
            [
                'name' => 'Master Services Agreement (Enterprise MSA)',
                'category' => 'msa',
                'description' => 'Full commercial MSA covering software subscriptions, payment terms, IP ownership, confidentiality, and liability caps.',
                'is_system' => true,
                'content' => <<<'HTML'
<h2>MASTER SERVICES AGREEMENT</h2>
<p>This Master Services Agreement (<strong>"Agreement"</strong>) is entered into between <strong>{{org_name}}</strong> (<strong>"Provider"</strong>) and <strong>{{company_name}}</strong> (<strong>"Customer"</strong>), represented by <strong>{{contact_name}}</strong>, effective as of <strong>{{start_date}}</strong> through <strong>{{end_date}}</strong>.</p>
<hr />
<h3>1. Scope of Services &amp; Deliverables</h3>
<p>Provider shall grant Customer access to the contracted software platform, cloud environments, and implementation services described under <strong>{{contract_title}}</strong> in accordance with the service specifications agreed by the parties.</p>
<ul>
<li>Provisioning of enterprise workspace and administrative controls</li>
<li>Dedicated onboarding, data migration, and technical integration support</li>
<li>Ongoing platform updates, security patches, and tier-1/tier-2 support</li>
</ul>
<h3>2. Commercial Fees &amp; Payment Terms</h3>
<p>The Total Contract Value under this Agreement is <strong>{{contract_value}}</strong>. Unless otherwise specified in an Order Schedule:</p>
<ol>
<li>All subscription and service fees are invoiced in advance and payable <strong>Net-30</strong> from the invoice issue date.</li>
<li>Fees are exclusive of applicable value-added, sales, or withholding taxes.</li>
<li>Overdue undisputed balances may accrue a late charge of 1.5% per month or the maximum rate permitted by law.</li>
</ol>
<h3>3. Term &amp; Renewal</h3>
<p>This Agreement commences on <strong>{{start_date}}</strong> and continues until <strong>{{end_date}}</strong> (the <strong>"Initial Term"</strong>). Unless either party provides written notice of non-renewal at least thirty (30) days prior to expiration, this Agreement shall renew in accordance with the selected renewal election.</p>
<h3>4. Confidentiality &amp; Data Protection</h3>
<p>Each party agrees to protect the other party's Confidential Information using at least the same degree of care it uses to protect its own confidential data, and no less than reasonable care. Provider maintains industry-standard encryption in transit (TLS 1.3) and at rest (AES-256).</p>
<h3>5. Intellectual Property Rights</h3>
<p>Customer retains all right, title, and interest in and to Customer Data. Provider retains all right, title, and interest in its proprietary software platform, APIs, documentation, and pre-existing methodologies.</p>
<h3>6. Limitation of Liability</h3>
<p>Except for breaches of confidentiality or intellectual property indemnification, neither party's aggregate liability arising out of or related to this Agreement shall exceed the total amount paid by Customer hereunder in the twelve (12) months preceding the claim.</p>
<h3>7. Governing Law &amp; Electronic Execution</h3>
<p>This Agreement shall be governed by applicable commercial law and may be executed electronically with full legal force and effect.</p>
HTML,
            ],
            [
                'name' => 'Statement of Work (SOW & Delivery Milestones)',
                'category' => 'sow',
                'description' => 'Project delivery Statement of Work detailing phases, deliverables, acceptance criteria, and milestone billing.',
                'is_system' => true,
                'content' => <<<'HTML'
<h2>STATEMENT OF WORK (SOW)</h2>
<p><strong>Project Title:</strong> {{contract_title}}<br /><strong>Provider:</strong> {{org_name}}<br /><strong>Client:</strong> {{company_name}} (Attn: {{contact_name}})<br /><strong>Effective Period:</strong> {{start_date}} – {{end_date}}</p>
<hr />
<h3>1. Project Objectives &amp; Scope</h3>
<p>Under this Statement of Work, <strong>{{org_name}}</strong> will design, configure, test, and deploy the deliverables outlined below for <strong>{{company_name}}</strong>:</p>
<ul>
<li><strong>Phase 1 — Discovery &amp; Architecture:</strong> Requirements workshop, system blueprint, and security review.</li>
<li><strong>Phase 2 — Core Implementation &amp; Integration:</strong> Configuration of workflows, API connectors, and SSO authentication.</li>
<li><strong>Phase 3 — UAT &amp; Production Go-Live:</strong> End-to-end quality assurance, stakeholder training, and production cutover.</li>
</ul>
<h3>2. Milestone Schedule &amp; Investment</h3>
<p>Total Fixed / Time-and-Materials Budget: <strong>{{contract_value}}</strong>, billed according to the following schedule:</p>
<ol>
<li><strong>40% Upon SOW Execution:</strong> Project mobilization and environment provisioning.</li>
<li><strong>30% Upon UAT Sign-Off:</strong> Delivery of staging environment and integration verification.</li>
<li><strong>30% Upon Production Launch:</strong> Final go-live and handover documentation.</li>
</ol>
<h3>3. Deliverable Acceptance</h3>
<p>Client shall review each milestone deliverable within five (5) business days of submission and either provide written acceptance or a detailed list of material non-conformities.</p>
<h3>4. Change Management</h3>
<p>Any scope additions or timeline adjustments outside the baseline above shall be documented via a mutually executed Change Order.</p>
HTML,
            ],
            [
                'name' => 'Mutual Non-Disclosure Agreement (NDA)',
                'category' => 'nda',
                'description' => 'Standard bilateral confidentiality and non-disclosure agreement for protecting commercial and technical secrets.',
                'is_system' => true,
                'content' => <<<'HTML'
<h2>MUTUAL NON-DISCLOSURE AGREEMENT</h2>
<p>This Mutual Non-Disclosure Agreement (<strong>"NDA"</strong>) is entered into as of <strong>{{start_date}}</strong> between <strong>{{org_name}}</strong> and <strong>{{company_name}}</strong> (each a <strong>"Party"</strong> and collectively the <strong>"Parties"</strong>).</p>
<hr />
<h3>1. Purpose</h3>
<p>The Parties wish to explore and execute a business relationship relating to <strong>{{contract_title}}</strong> (the <strong>"Purpose"</strong>), in connection with which each Party may disclose Confidential Information to the other.</p>
<h3>2. Definition of Confidential Information</h3>
<p><strong>"Confidential Information"</strong> includes all non-public technical, product, financial, customer, pricing, architecture, and business information disclosed orally, visually, or in writing that is designated as confidential or that reasonably should be understood to be confidential.</p>
<h3>3. Obligations of Receiving Party</h3>
<ul>
<li>Use Confidential Information solely for the Purpose.</li>
<li>Restrict disclosure to employees, contractors, and advisors with a strict need to know who are bound by confidentiality obligations at least as protective as this NDA.</li>
<li>Protect Confidential Information with reasonable administrative, technical, and physical safeguards.</li>
</ul>
<h3>4. Exclusions</h3>
<p>Confidential Information does not include information that is publicly available without breach, independently developed without reference to disclosed materials, or rightfully received from a third party without restriction.</p>
<h3>5. Term &amp; Return of Materials</h3>
<p>This NDA remains in effect from <strong>{{start_date}}</strong> through <strong>{{end_date}}</strong>, and confidentiality obligations shall survive for three (3) years thereafter. Upon written request, the Receiving Party shall promptly destroy or return all Confidential Information.</p>
HTML,
            ],
            [
                'name' => 'SaaS Subscription & Service Level Agreement (SLA)',
                'category' => 'sla',
                'description' => 'Cloud SaaS subscription agreement with 99.95% uptime commitment, incident response tiers, and service credits.',
                'is_system' => true,
                'content' => <<<'HTML'
<h2>SAAS SUBSCRIPTION &amp; SERVICE LEVEL AGREEMENT</h2>
<p><strong>Subscriber:</strong> {{company_name}} (Primary Contact: {{contact_name}})<br /><strong>Service Provider:</strong> {{org_name}}<br /><strong>Subscription Value:</strong> {{contract_value}} ({{start_date}} to {{end_date}})</p>
<hr />
<h3>1. Platform Availability Commitment</h3>
<p>Provider commits to a Monthly Uptime Percentage of at least <strong>99.95%</strong> across all production cloud services, excluding scheduled maintenance windows announced at least 48 hours in advance.</p>
<h3>2. Incident Response &amp; Resolution Targets</h3>
<ul>
<li><strong>Severity 1 (Critical Production Outage):</strong> Initial response within 15 minutes; continuous engineering escalation until restored.</li>
<li><strong>Severity 2 (Major Feature Degradation):</strong> Initial response within 1 business hour; target workaround within 4 hours.</li>
<li><strong>Severity 3 (Standard Technical Inquiry):</strong> Initial response within 4 business hours.</li>
</ul>
<h3>3. Service Credits</h3>
<p>If Monthly Uptime falls below 99.95%, Subscriber shall be eligible for a service credit applied against the next billing cycle: 10% credit (<99.95%), 25% credit (<99.5%), or 50% credit (<99.0%).</p>
<h3>4. Backups &amp; Disaster Recovery</h3>
<p>Provider performs automated encrypted backups with a Recovery Point Objective (RPO) of 1 hour and a Recovery Time Objective (RTO) of 4 hours.</p>
HTML,
            ],
            [
                'name' => 'Data Processing Addendum (GDPR / Privacy DPA)',
                'category' => 'dpa',
                'description' => 'Data privacy and security addendum governing personal data processing, sub-processors, and breach notification.',
                'is_system' => true,
                'content' => <<<'HTML'
<h2>DATA PROCESSING ADDENDUM (DPA)</h2>
<p>This Data Processing Addendum forms part of the agreement <strong>{{contract_title}}</strong> between <strong>{{company_name}}</strong> (<strong>"Controller"</strong>) and <strong>{{org_name}}</strong> (<strong>"Processor"</strong>) effective <strong>{{start_date}}</strong>.</p>
<hr />
<h3>1. Scope &amp; Processing Instructions</h3>
<p>Processor shall process Personal Data only on documented instructions from Controller solely to provide the contracted services and in compliance with applicable data protection laws (including GDPR, UK GDPR, and CCPA).</p>
<h3>2. Technical &amp; Organizational Security Measures</h3>
<ul>
<li>Role-based access control (RBAC), multi-factor authentication, and tenant isolation.</li>
<li>Encryption of Personal Data in transit and at rest.</li>
<li>Continuous vulnerability scanning and immutable audit logging.</li>
</ul>
<h3>3. Sub-Processors &amp; Data Transfers</h3>
<p>Processor shall ensure all authorized sub-processors are bound by written data protection obligations equivalent to this DPA and maintain valid cross-border transfer mechanisms.</p>
<h3>4. Security Incident Notification</h3>
<p>Processor shall notify Controller without undue delay (and in any event within 48 hours) after becoming aware of a confirmed Personal Data Breach.</p>
HTML,
            ],
            [
                'name' => 'Monthly Advisory & Managed Services Retainer',
                'category' => 'retainer',
                'description' => 'Recurring monthly retainer contract for dedicated advisory, engineering, or revops support hours.',
                'is_system' => true,
                'content' => <<<'HTML'
<h2>MANAGED SERVICES &amp; ADVISORY RETAINER AGREEMENT</h2>
<p><strong>Client:</strong> {{company_name}} ({{contact_name}})<br /><strong>Advisor / Provider:</strong> {{org_name}}<br /><strong>Total Retainer Commitment:</strong> {{contract_value}} ({{start_date}} – {{end_date}})</p>
<hr />
<h3>1. Retainer Services &amp; Dedicated Capacity</h3>
<p>Provider will allocate dedicated monthly engineering, operations, and strategic advisory capacity to support Client's priorities under <strong>{{contract_title}}</strong>, including weekly sprint reviews and priority slack/ticket response.</p>
<h3>2. Billing &amp; Rollover Policy</h3>
<p>Retainer fees are billed monthly in advance. Unused hours up to 20% of the monthly allocation may roll over to the immediately following month.</p>
<h3>3. Term &amp; Cancellation Notice</h3>
<p>This retainer runs from <strong>{{start_date}}</strong> to <strong>{{end_date}}</strong> and may be adjusted or terminated upon thirty (30) days written notice by either party.</p>
HTML,
            ],
        ];
    }
}

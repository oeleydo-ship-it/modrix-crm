<?php

namespace Database\Seeders;

use App\Models\Activity;
use App\Models\AiConversation;
use App\Models\AiInsight;
use App\Models\AiMessage;
use App\Models\ApiKey;
use App\Models\AuditLog;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Deal;
use App\Models\Milestone;
use App\Models\Organization;
use App\Models\Project;
use App\Models\Task;
use App\Models\TaskComment;
use App\Models\TimeEntry;
use App\Models\User;
use App\Models\Webhook;
use App\Support\TenantContext;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        TenantContext::clear();

        // Real installs get no demo data and no default super admin account:
        // the first person to register becomes the super admin instead.
        if (! config('app.demo_mode')) {
            $this->call(SuperAdminSeeder::class);

            return;
        }

        $acme = Organization::updateOrCreate(
            ['slug' => 'acme-corp'],
            [
                'name' => 'Acme Corp',
                'plan' => 'pro',
                'seats_limit' => 25,
                'ai_credits_used' => 140,
                'ai_credits_limit' => 5000,
            ]
        );

        $starter = Organization::updateOrCreate(
            ['slug' => 'starter-labs'],
            [
                'name' => 'Starter Labs',
                'plan' => 'free',
                'seats_limit' => 5,
                'ai_credits_used' => 20,
                'ai_credits_limit' => 500,
            ]
        );

        $password = Hash::make('password');

        $alex = User::updateOrCreate(
            ['email' => 'alex@modrixcrm.io'],
            [
                'name' => 'Alex Rivera',
                'password' => $password,
                'avatar_color' => '#6366f1',
                'title' => 'VP of Revenue & Operations',
                'email_verified_at' => now(),
            ]
        );

        $maya = User::updateOrCreate(
            ['email' => 'maya@modrixcrm.io'],
            [
                'name' => 'Maya Chen',
                'password' => $password,
                'avatar_color' => '#10b981',
                'title' => 'Head of Delivery',
                'email_verified_at' => now(),
            ]
        );

        $liam = User::updateOrCreate(
            ['email' => 'liam@modrixcrm.io'],
            [
                'name' => "Liam O'Connor",
                'password' => $password,
                'avatar_color' => '#f59e0b',
                'title' => 'Senior Account Executive',
                'email_verified_at' => now(),
            ]
        );

        $noah = User::updateOrCreate(
            ['email' => 'noah@modrixcrm.io'],
            [
                'name' => 'Noah Patel',
                'password' => $password,
                'avatar_color' => '#ec4899',
                'title' => 'Finance & Strategy Analyst',
                'email_verified_at' => now(),
            ]
        );

        $acme->users()->syncWithoutDetaching([
            $alex->id => ['role' => 'owner'],
            $maya->id => ['role' => 'admin'],
            $liam->id => ['role' => 'member'],
            $noah->id => ['role' => 'viewer'],
        ]);

        $starter->users()->syncWithoutDetaching([
            $alex->id => ['role' => 'owner'],
        ]);

        $this->seedAcmeCorp($acme, $alex, $maya, $liam, $noah);
        $this->seedStarterLabs($starter, $alex);

        TenantContext::clear();

        $this->call(SuperAdminSeeder::class);
    }

    private function seedAcmeCorp(
        Organization $acme,
        User $alex,
        User $maya,
        User $liam,
        User $noah
    ): void {
        TenantContext::set($acme, 'owner');

        $companiesData = [
            [
                'name' => 'Vanguard Cloud Systems',
                'domain' => 'vanguardcloud.io',
                'website' => 'https://vanguardcloud.io',
                'phone' => '+1 (415) 890-4210',
                'email' => 'billing@vanguardcloud.io',
                'industry' => 'Cloud Infrastructure',
                'size' => '500-1000',
                'arr' => 240000.00,
                'location' => 'San Francisco, CA',
                'address' => '548 Market St, Suite 4200',
                'city' => 'San Francisco',
                'state' => 'CA',
                'postal_code' => '94104',
                'country' => 'United States',
                'tax_id' => 'US-94-3829104',
                'linkedin_url' => 'https://linkedin.com/company/vanguard-cloud',
                'founded_year' => 2018,
                'description' => 'Multi-region Kubernetes & zero-trust edge compute provider.',
            ],
            [
                'name' => 'Meridian FinTech Group',
                'domain' => 'meridianfintech.com',
                'website' => 'https://meridianfintech.com',
                'phone' => '+1 (212) 555-0194',
                'email' => 'ap@meridianfintech.com',
                'industry' => 'Financial Technology',
                'size' => '200-500',
                'arr' => 185000.00,
                'location' => 'New York, NY',
                'address' => '200 Vesey Street, Floor 31',
                'city' => 'New York',
                'state' => 'NY',
                'postal_code' => '10281',
                'country' => 'United States',
                'tax_id' => 'US-13-7749201',
                'linkedin_url' => 'https://linkedin.com/company/meridian-fintech',
                'founded_year' => 2016,
                'description' => 'Institutional settlement rails and treasury automation platform.',
            ],
            [
                'name' => 'Helios BioAnalytics',
                'domain' => 'heliosbio.ai',
                'website' => 'https://heliosbio.ai',
                'phone' => '+1 (617) 555-0148',
                'email' => 'finance@heliosbio.ai',
                'industry' => 'Biotech & Healthcare',
                'size' => '100-200',
                'arr' => 96000.00,
                'location' => 'Boston, MA',
                'address' => '245 Main Street, Kendall Square',
                'city' => 'Cambridge',
                'state' => 'MA',
                'postal_code' => '02142',
                'country' => 'United States',
                'tax_id' => 'US-04-6618230',
                'linkedin_url' => 'https://linkedin.com/company/helios-bioanalytics',
                'founded_year' => 2020,
                'description' => 'Clinical genomics and HIPAA-compliant biomarker data pipelines.',
            ],
            [
                'name' => 'Northstar Logistics',
                'domain' => 'northstarlogistics.com',
                'website' => 'https://northstarlogistics.com',
                'phone' => '+1 (312) 555-0173',
                'email' => 'accounts@northstarlogistics.com',
                'industry' => 'Supply Chain & Logistics',
                'size' => '1000+',
                'arr' => 310000.00,
                'location' => 'Chicago, IL',
                'address' => '233 S Wacker Dr, Suite 6100',
                'city' => 'Chicago',
                'state' => 'IL',
                'postal_code' => '60606',
                'country' => 'United States',
                'tax_id' => 'US-36-9012485',
                'linkedin_url' => 'https://linkedin.com/company/northstar-logistics',
                'founded_year' => 2012,
                'description' => 'Global freight visibility and autonomous warehouse routing.',
            ],
            [
                'name' => 'Kestrel Retail Labs',
                'domain' => 'kestrelretail.co',
                'website' => 'https://kestrelretail.co',
                'phone' => '+1 (512) 555-0162',
                'email' => 'ops@kestrelretail.co',
                'industry' => 'E-Commerce SaaS',
                'size' => '50-100',
                'arr' => 64000.00,
                'location' => 'Austin, TX',
                'address' => '500 W 2nd St, Suite 1900',
                'city' => 'Austin',
                'state' => 'TX',
                'postal_code' => '78701',
                'country' => 'United States',
                'tax_id' => 'US-74-5120983',
                'linkedin_url' => 'https://linkedin.com/company/kestrel-retail',
                'founded_year' => 2021,
                'description' => 'Omnichannel checkout and inventory intelligence for D2C brands.',
            ],
        ];

        $companies = [];
        foreach ($companiesData as $data) {
            $companies[] = Company::updateOrCreate(
                ['org_id' => $acme->id, 'name' => $data['name']],
                $data
            );
        }

        $contactsData = [
            ['company' => 0, 'owner' => $alex->id, 'name' => 'Elena Rostova', 'email' => 'elena@vanguardcloud.io', 'phone' => '+1-415-555-0141', 'role_title' => 'VP of Engineering', 'lead_score' => 94, 'lead_status' => 'customer', 'tags' => ['enterprise', 'champion'], 'days_ago' => 2],
            ['company' => 0, 'owner' => $liam->id, 'name' => 'Marcus Vance', 'email' => 'mvance@vanguardcloud.io', 'phone' => '+1-415-555-0142', 'role_title' => 'Director of Platform Ops', 'lead_score' => 81, 'lead_status' => 'qualified', 'tags' => ['technical-buyer'], 'days_ago' => 5],
            ['company' => 1, 'owner' => $alex->id, 'name' => 'Sophia Laurent', 'email' => 's.laurent@meridianfintech.com', 'phone' => '+1-212-555-0190', 'role_title' => 'Chief Information Officer', 'lead_score' => 91, 'lead_status' => 'qualified', 'tags' => ['c-suite', 'fintech'], 'days_ago' => 1],
            ['company' => 1, 'owner' => $liam->id, 'name' => 'David Kim', 'email' => 'dkim@meridianfintech.com', 'phone' => '+1-212-555-0194', 'role_title' => 'Head of Risk Automation', 'lead_score' => 76, 'lead_status' => 'contacted', 'tags' => ['compliance'], 'days_ago' => 4],
            ['company' => 2, 'owner' => $maya->id, 'name' => 'Dr. Priya Nair', 'email' => 'priya@heliosbio.ai', 'phone' => '+1-617-555-0118', 'role_title' => 'VP of Clinical Data', 'lead_score' => 88, 'lead_status' => 'customer', 'tags' => ['healthcare', 'expansion'], 'days_ago' => 3],
            ['company' => 2, 'owner' => $liam->id, 'name' => 'Owen Gallagher', 'email' => 'owen@heliosbio.ai', 'phone' => '+1-617-555-0122', 'role_title' => 'IT Security Lead', 'lead_score' => 65, 'lead_status' => 'contacted', 'tags' => ['security-review'], 'days_ago' => 9],
            ['company' => 3, 'owner' => $alex->id, 'name' => 'Hannah Brooks', 'email' => 'hbrooks@northstarlogistics.com', 'phone' => '+1-312-555-0177', 'role_title' => 'SVP Supply Chain Tech', 'lead_score' => 85, 'lead_status' => 'qualified', 'tags' => ['enterprise', 'multi-region'], 'days_ago' => 2],
            ['company' => 3, 'owner' => $liam->id, 'name' => 'Carlos Mendez', 'email' => 'cmendez@northstarlogistics.com', 'phone' => '+1-312-555-0181', 'role_title' => 'Fleet Operations Manager', 'lead_score' => 58, 'lead_status' => 'new', 'tags' => ['inbound'], 'days_ago' => 12],
            ['company' => 4, 'owner' => $liam->id, 'name' => 'Chloe Sterling', 'email' => 'chloe@kestrelretail.co', 'phone' => '+1-512-555-0133', 'role_title' => 'Head of Growth', 'lead_score' => 72, 'lead_status' => 'new', 'tags' => ['mid-market', 'saas'], 'days_ago' => 6],
            ['company' => 4, 'owner' => $maya->id, 'name' => 'Tariq Al-Mansoor', 'email' => 'tariq@kestrelretail.co', 'phone' => '+1-512-555-0139', 'role_title' => 'CTO', 'lead_score' => 44, 'lead_status' => 'churned', 'tags' => ['past-eval'], 'days_ago' => 28],
        ];

        $contacts = [];
        foreach ($contactsData as $data) {
            $contacts[] = Contact::updateOrCreate(
                ['org_id' => $acme->id, 'email' => $data['email']],
                [
                    'company_id' => $companies[$data['company']]->id,
                    'owner_id' => $data['owner'],
                    'name' => $data['name'],
                    'phone' => $data['phone'],
                    'role_title' => $data['role_title'],
                    'lead_score' => $data['lead_score'],
                    'lead_status' => $data['lead_status'],
                    'tags' => $data['tags'],
                    'notes' => "Key stakeholder at {$companies[$data['company']]->name}.",
                    'last_contacted_at' => now()->subDays($data['days_ago']),
                ]
            );
        }

        $dealsData = [
            ['company' => 0, 'contact' => 0, 'owner' => $alex->id, 'title' => 'Vanguard Enterprise Platform Rollout', 'value' => 125000.00, 'stage' => 'won', 'probability' => 100, 'ai_win_score' => 96, 'close_days' => -14],
            ['company' => 2, 'contact' => 4, 'owner' => $maya->id, 'title' => 'Helios Clinical Pipeline Integration', 'value' => 68000.00, 'stage' => 'won', 'probability' => 100, 'ai_win_score' => 92, 'close_days' => -7],
            ['company' => 1, 'contact' => 2, 'owner' => $alex->id, 'title' => 'Meridian Multi-Entity CRM Suite', 'value' => 145000.00, 'stage' => 'negotiation', 'probability' => 80, 'ai_win_score' => 84, 'close_days' => 10],
            ['company' => 3, 'contact' => 6, 'owner' => $alex->id, 'title' => 'Northstar Global Ops Command Center', 'value' => 210000.00, 'stage' => 'negotiation', 'probability' => 75, 'ai_win_score' => 79, 'close_days' => 18],
            ['company' => 0, 'contact' => 1, 'owner' => $liam->id, 'title' => 'Vanguard Observability Add-On', 'value' => 48000.00, 'stage' => 'proposal', 'probability' => 60, 'ai_win_score' => 71, 'close_days' => 24],
            ['company' => 1, 'contact' => 3, 'owner' => $liam->id, 'title' => 'Meridian Compliance Audit Portal', 'value' => 54000.00, 'stage' => 'qualified', 'probability' => 40, 'ai_win_score' => 63, 'close_days' => 35],
            ['company' => 4, 'contact' => 8, 'owner' => $liam->id, 'title' => 'Kestrel Omnichannel Growth Workspace', 'value' => 32000.00, 'stage' => 'lead', 'probability' => 20, 'ai_win_score' => 49, 'close_days' => 45],
            ['company' => 4, 'contact' => 9, 'owner' => $liam->id, 'title' => 'Kestrel Legacy Migration Pilot', 'value' => 22000.00, 'stage' => 'lost', 'probability' => 0, 'ai_win_score' => 15, 'close_days' => -21],
        ];

        $deals = [];
        foreach ($dealsData as $data) {
            $deals[] = Deal::updateOrCreate(
                ['org_id' => $acme->id, 'title' => $data['title']],
                [
                    'company_id' => $companies[$data['company']]->id,
                    'contact_id' => $contacts[$data['contact']]->id,
                    'owner_id' => $data['owner'],
                    'value' => $data['value'],
                    'stage' => $data['stage'],
                    'probability' => $data['probability'],
                    'ai_win_score' => $data['ai_win_score'],
                    'expected_close_date' => now()->addDays($data['close_days'])->toDateString(),
                    'notes' => "Commercial engagement for {$companies[$data['company']]->name}.",
                ]
            );
        }

        // 3 Projects (1st linked to a won deal)
        $project1 = Project::updateOrCreate(
            ['org_id' => $acme->id, 'name' => 'Vanguard Enterprise Onboarding'],
            [
                'company_id' => $companies[0]->id,
                'deal_id' => $deals[0]->id,
                'owner_id' => $maya->id,
                'description' => 'Full workspace deployment, SSO configuration, and telemetry integration for Vanguard Cloud Systems.',
                'status' => 'active',
                'priority' => 'high',
                'budget' => 95000.00,
                'start_date' => now()->subDays(12)->toDateString(),
                'due_date' => now()->addDays(42)->toDateString(),
            ]
        );

        $project2 = Project::updateOrCreate(
            ['org_id' => $acme->id, 'name' => 'Helios Data Mesh Implementation'],
            [
                'company_id' => $companies[2]->id,
                'deal_id' => $deals[1]->id,
                'owner_id' => $maya->id,
                'description' => 'HIPAA-compliant pipeline connectors and executive reporting dashboards for Helios BioAnalytics.',
                'status' => 'active',
                'priority' => 'urgent',
                'budget' => 58000.00,
                'start_date' => now()->subDays(5)->toDateString(),
                'due_date' => now()->addDays(30)->toDateString(),
            ]
        );

        $project3 = Project::updateOrCreate(
            ['org_id' => $acme->id, 'name' => 'Q4 Revenue Ops Automation'],
            [
                'company_id' => null,
                'deal_id' => null,
                'owner_id' => $alex->id,
                'description' => 'Internal RevOps initiative automating lead scoring, webhook alerts, and quarterly forecasting.',
                'status' => 'planning',
                'priority' => 'medium',
                'budget' => 25000.00,
                'start_date' => now()->addDays(3)->toDateString(),
                'due_date' => now()->addDays(60)->toDateString(),
            ]
        );

        // Milestones
        $m1 = Milestone::updateOrCreate(
            ['org_id' => $acme->id, 'project_id' => $project1->id, 'title' => 'Phase 1: Identity & Tenant Setup'],
            ['due_date' => now()->addDays(7)->toDateString(), 'completed' => true]
        );
        $m2 = Milestone::updateOrCreate(
            ['org_id' => $acme->id, 'project_id' => $project1->id, 'title' => 'Phase 2: API & Webhook Go-Live'],
            ['due_date' => now()->addDays(24)->toDateString(), 'completed' => false]
        );
        $m3 = Milestone::updateOrCreate(
            ['org_id' => $acme->id, 'project_id' => $project2->id, 'title' => 'Security Sign-Off & Sandbox'],
            ['due_date' => now()->addDays(14)->toDateString(), 'completed' => false]
        );

        // Tasks + Subtasks
        $t1 = Task::updateOrCreate(
            ['org_id' => $acme->id, 'project_id' => $project1->id, 'title' => 'Configure SAML SSO & SCIM provisioning'],
            [
                'milestone_id' => $m1->id,
                'assignee_id' => $maya->id,
                'description' => 'Connect Okta tenant and verify role mapping for Vanguard engineering teams.',
                'status' => 'done',
                'priority' => 'high',
                'due_date' => now()->subDays(2)->toDateString(),
                'estimated_hours' => 8.00,
                'logged_hours' => 7.50,
                'tags' => ['security', 'sso'],
                'position' => 1,
            ]
        );

        $t2 = Task::updateOrCreate(
            ['org_id' => $acme->id, 'project_id' => $project1->id, 'title' => 'Implement bi-directional CRM webhook sync'],
            [
                'milestone_id' => $m2->id,
                'assignee_id' => $liam->id,
                'description' => 'Subscribe to deal.won and contact.updated events with HMAC verification.',
                'status' => 'in_progress',
                'priority' => 'urgent',
                'due_date' => now()->addDays(5)->toDateString(),
                'estimated_hours' => 12.00,
                'logged_hours' => 5.50,
                'tags' => ['webhooks', 'api'],
                'position' => 2,
            ]
        );

        Task::updateOrCreate(
            ['org_id' => $acme->id, 'project_id' => $project1->id, 'title' => 'Verify HMAC signature helper in staging'],
            [
                'milestone_id' => $m2->id,
                'parent_task_id' => $t2->id,
                'assignee_id' => $maya->id,
                'description' => 'Subtask: validate X-Modrix-Signature header against staging endpoint.',
                'status' => 'review',
                'priority' => 'high',
                'due_date' => now()->addDays(3)->toDateString(),
                'estimated_hours' => 4.00,
                'logged_hours' => 2.50,
                'tags' => ['testing'],
                'position' => 1,
            ]
        );

        $t3 = Task::updateOrCreate(
            ['org_id' => $acme->id, 'project_id' => $project2->id, 'title' => 'Complete HIPAA BAA & encryption audit'],
            [
                'milestone_id' => $m3->id,
                'assignee_id' => $maya->id,
                'description' => 'Document data-at-rest encryption and access audit trails for Helios InfoSec.',
                'status' => 'in_progress',
                'priority' => 'urgent',
                'due_date' => now()->addDays(6)->toDateString(),
                'estimated_hours' => 10.00,
                'logged_hours' => 4.00,
                'tags' => ['compliance', 'audit'],
                'position' => 1,
            ]
        );

        Task::updateOrCreate(
            ['org_id' => $acme->id, 'project_id' => $project3->id, 'title' => 'Design automated deal-risk scoring rules'],
            [
                'assignee_id' => $alex->id,
                'description' => 'Define thresholds for stalled deals and automatic AI insight generation.',
                'status' => 'backlog',
                'priority' => 'medium',
                'due_date' => now()->addDays(20)->toDateString(),
                'estimated_hours' => 6.00,
                'logged_hours' => 0.00,
                'tags' => ['ai', 'revops'],
                'position' => 1,
            ]
        );

        // Task Comments
        TaskComment::updateOrCreate(
            ['org_id' => $acme->id, 'task_id' => $t2->id, 'author_id' => $maya->id, 'body' => 'Staging webhook endpoint is live. Remember to verify the SHA-256 HMAC header.'],
            []
        );
        TaskComment::updateOrCreate(
            ['org_id' => $acme->id, 'task_id' => $t2->id, 'author_id' => $liam->id, 'body' => 'Confirmed! Payload envelope matches Vanguard ingestion schema.'],
            []
        );
        TaskComment::updateOrCreate(
            ['org_id' => $acme->id, 'task_id' => $t3->id, 'author_id' => $alex->id, 'body' => 'Dr. Priya requested the final compliance packet by Friday.'],
            []
        );

        // Time Entries
        TimeEntry::updateOrCreate(
            ['org_id' => $acme->id, 'project_id' => $project1->id, 'task_id' => $t1->id, 'user_id' => $maya->id, 'note' => 'Okta SAML metadata exchange and role tests'],
            ['hours' => 7.50, 'logged_at' => now()->subDays(3)]
        );
        TimeEntry::updateOrCreate(
            ['org_id' => $acme->id, 'project_id' => $project1->id, 'task_id' => $t2->id, 'user_id' => $liam->id, 'note' => 'Webhook dispatcher and retry backoff'],
            ['hours' => 5.50, 'logged_at' => now()->subDay()]
        );
        TimeEntry::updateOrCreate(
            ['org_id' => $acme->id, 'project_id' => $project2->id, 'task_id' => $t3->id, 'user_id' => $maya->id, 'note' => 'Prepared audit log export controls'],
            ['hours' => 4.00, 'logged_at' => now()->subHours(8)]
        );

        // Activities
        $activitiesData = [
            ['actor_id' => $alex->id, 'contact_id' => $contacts[0]->id, 'deal_id' => $deals[0]->id, 'project_id' => $project1->id, 'type' => 'meeting', 'subject' => 'Executive Kickoff with Elena Rostova', 'body' => 'Aligned on 45-day rollout milestones and API key scopes.'],
            ['actor_id' => $alex->id, 'contact_id' => $contacts[2]->id, 'deal_id' => $deals[2]->id, 'project_id' => null, 'type' => 'call', 'subject' => 'Pricing & Legal Redline Review', 'body' => 'Sophia confirmed procurement approval pending SOC2 attachment.'],
            ['actor_id' => $liam->id, 'contact_id' => $contacts[6]->id, 'deal_id' => $deals[3]->id, 'project_id' => null, 'type' => 'email', 'subject' => 'Sent Northstar Multi-Region Architecture Brief', 'body' => 'Shared tenant isolation model and SLA guarantees.'],
            ['actor_id' => $maya->id, 'contact_id' => $contacts[4]->id, 'deal_id' => $deals[1]->id, 'project_id' => $project2->id, 'type' => 'note', 'subject' => 'Helios Sandbox Environment Provisioned', 'body' => 'Delivered initial credentials and sample pipeline fixtures.'],
        ];

        foreach ($activitiesData as $act) {
            Activity::updateOrCreate(
                ['org_id' => $acme->id, 'subject' => $act['subject']],
                $act
            );
        }

        // 4 AI Insights
        $insightsData = [
            [
                'entity_type' => 'deal',
                'entity_id' => $deals[2]->id,
                'category' => 'win_probability',
                'title' => 'Meridian Multi-Entity Deal Accelerating',
                'summary' => 'CIO engagement increased 2x this week. Sharing the SOC2 compliance brief within 48 hours raises projected close probability to 89%.',
                'confidence' => 91,
                'dismissed' => false,
            ],
            [
                'entity_type' => 'deal',
                'entity_id' => $deals[3]->id,
                'category' => 'risk_alert',
                'title' => 'Northstar Global Ops Needs Technical Champion Follow-up',
                'summary' => 'No engineering touchpoint logged in 9 days while in negotiation stage. Recommend scheduling an architecture Q&A with Fleet Ops.',
                'confidence' => 84,
                'dismissed' => false,
            ],
            [
                'entity_type' => 'contact',
                'entity_id' => $contacts[1]->id,
                'category' => 'upsell_signal',
                'title' => 'Expansion Signal at Vanguard Cloud Systems',
                'summary' => 'Marcus Vance requested API telemetry benchmarks—strong fit for the $48k Observability Add-On bundle.',
                'confidence' => 88,
                'dismissed' => false,
            ],
            [
                'entity_type' => 'project',
                'entity_id' => $project2->id,
                'category' => 'delivery_forecast',
                'title' => 'Helios Compliance Milestone At Risk of 3-Day Slip',
                'summary' => 'Security sign-off task is at 40% logged hours with deadline in 6 days. Reassigning verification review can protect the launch date.',
                'confidence' => 86,
                'dismissed' => false,
            ],
        ];

        foreach ($insightsData as $insight) {
            AiInsight::updateOrCreate(
                ['org_id' => $acme->id, 'title' => $insight['title']],
                $insight
            );
        }

        // Seed 1 sample AI conversation, API key, Webhook, AuditLog for completeness
        $conv = AiConversation::updateOrCreate(
            ['org_id' => $acme->id, 'user_id' => $alex->id, 'title' => 'Q4 Pipeline Risk Briefing'],
            ['context_type' => 'organization', 'context_id' => $acme->id]
        );

        AiMessage::updateOrCreate(
            ['org_id' => $acme->id, 'conversation_id' => $conv->id, 'role' => 'user'],
            ['user_id' => $alex->id, 'content' => 'Summarize our highest-value active deals and any delivery risks.']
        );

        AiMessage::updateOrCreate(
            ['org_id' => $acme->id, 'conversation_id' => $conv->id, 'role' => 'assistant'],
            ['user_id' => $alex->id, 'content' => 'Top active deals are Northstar Global Ops ($210k, negotiation) and Meridian Multi-Entity CRM Suite ($145k, negotiation). On delivery, Helios Data Mesh has an urgent HIPAA compliance task due in 6 days.']
        );

        ApiKey::updateOrCreate(
            ['org_id' => $acme->id, 'name' => 'Production CRM Sync'],
            [
                'key_prefix' => 'mdx_live_9f2a',
                'key_hash' => hash('sha256', 'mdx_live_9f2a_demo_secret_key_acme'),
                'scopes' => ['contacts:read', 'contacts:write', 'deals:read', 'projects:read'],
            ]
        );

        Webhook::updateOrCreate(
            ['org_id' => $acme->id, 'url' => 'https://hooks.acme-internal.example/modrix'],
            [
                'events' => ['deal.won', 'deal.stage_changed', 'project.created'],
                'active' => true,
                'secret_prefix' => 'whsec_acme_74b1',
            ]
        );

        AuditLog::updateOrCreate(
            ['org_id' => $acme->id, 'action' => 'workspace.seeded', 'resource_type' => 'organization', 'resource_id' => $acme->id],
            ['actor_id' => $alex->id, 'metadata' => ['source' => 'DatabaseSeeder']]
        );
    }

    private function seedStarterLabs(Organization $starter, User $alex): void
    {
        TenantContext::set($starter, 'owner');

        $company = Company::updateOrCreate(
            ['org_id' => $starter->id, 'name' => 'Apex Indie Studio'],
            [
                'domain' => 'apexindie.dev',
                'industry' => 'Developer Tools',
                'size' => '10-50',
                'arr' => 28000.00,
                'location' => 'Seattle, WA',
            ]
        );

        $contact = Contact::updateOrCreate(
            ['org_id' => $starter->id, 'email' => 'jordan@apexindie.dev'],
            [
                'company_id' => $company->id,
                'owner_id' => $alex->id,
                'name' => 'Jordan Blake',
                'phone' => '+1-206-555-0155',
                'role_title' => 'Founder',
                'lead_score' => 74,
                'lead_status' => 'qualified',
                'tags' => ['starter', 'founder'],
                'notes' => 'Evaluating Starter Labs workflow package.',
                'last_contacted_at' => now()->subDays(2),
            ]
        );

        $deal = Deal::updateOrCreate(
            ['org_id' => $starter->id, 'title' => 'Apex Annual Team Plan'],
            [
                'company_id' => $company->id,
                'contact_id' => $contact->id,
                'owner_id' => $alex->id,
                'value' => 14400.00,
                'stage' => 'proposal',
                'probability' => 65,
                'ai_win_score' => 76,
                'expected_close_date' => now()->addDays(15)->toDateString(),
            ]
        );

        $project = Project::updateOrCreate(
            ['org_id' => $starter->id, 'name' => 'Starter Labs Launch Checklist'],
            [
                'company_id' => $company->id,
                'deal_id' => $deal->id,
                'owner_id' => $alex->id,
                'description' => 'Lightweight workspace setup for Starter Labs.',
                'status' => 'active',
                'priority' => 'medium',
                'budget' => 8000.00,
                'start_date' => now()->subDays(3)->toDateString(),
                'due_date' => now()->addDays(21)->toDateString(),
            ]
        );

        $milestone = Milestone::updateOrCreate(
            ['org_id' => $starter->id, 'project_id' => $project->id, 'title' => 'Initial Beta Rollout'],
            ['due_date' => now()->addDays(10)->toDateString(), 'completed' => false]
        );

        Task::updateOrCreate(
            ['org_id' => $starter->id, 'project_id' => $project->id, 'title' => 'Import initial customer CSV'],
            [
                'milestone_id' => $milestone->id,
                'assignee_id' => $alex->id,
                'status' => 'todo',
                'priority' => 'medium',
                'due_date' => now()->addDays(5)->toDateString(),
                'estimated_hours' => 3.00,
                'logged_hours' => 0.00,
                'position' => 1,
            ]
        );

        Activity::updateOrCreate(
            ['org_id' => $starter->id, 'subject' => 'Intro Discovery Call with Jordan Blake'],
            [
                'actor_id' => $alex->id,
                'contact_id' => $contact->id,
                'deal_id' => $deal->id,
                'project_id' => $project->id,
                'type' => 'call',
                'body' => 'Reviewed free-plan limits and team onboarding timeline.',
            ]
        );

        AiInsight::updateOrCreate(
            ['org_id' => $starter->id, 'title' => 'Apex Annual Plan Ready for Proposal Follow-Up'],
            [
                'entity_type' => 'deal',
                'entity_id' => $deal->id,
                'category' => 'next_best_action',
                'summary' => 'Proposal opened twice in the last 24 hours. Send a 15-minute implementation walkthrough invite.',
                'confidence' => 82,
                'dismissed' => false,
            ]
        );

        $this->call([
            InvoicingSeeder::class,
            CalendarSeeder::class,
            EmailTemplateSeeder::class,
            AutomationSeeder::class,
            TicketSeeder::class,
            LeadFormSeeder::class,
            ProductSeeder::class,
            SequenceSeeder::class,
            GoalSeeder::class,
            ExtrasSeeder::class,
            RoleSeeder::class,
            SegmentSeeder::class,
            SubscriptionSeeder::class,
            ClientPortalSeeder::class,
            ExpenseSeeder::class,
            CrmHubSeeder::class,
        ]);
    }
}

<?php

namespace Database\Seeders;

use App\Models\Company;
use App\Models\Expense;
use App\Models\Organization;
use App\Models\Project;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Database\Seeder;

class ExpenseSeeder extends Seeder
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

        $projects = Project::withoutGlobalScopes()
            ->where('org_id', $acme->id)
            ->get()
            ->keyBy('name');

        $companies = Company::withoutGlobalScopes()
            ->where('org_id', $acme->id)
            ->get()
            ->keyBy('name');

        $vanguardProject = $projects->get('Vanguard Enterprise Onboarding');
        $heliosProject = $projects->get('Helios Data Mesh Implementation');
        $revopsProject = $projects->get('Q4 Revenue Ops Automation');

        $vanguardCo = $companies->get('Vanguard Cloud Systems');
        $heliosCo = $companies->get('Helios BioAnalytics');
        $meridianCo = $companies->get('Meridian FinTech Group');

        $items = [
            [
                'project_id' => $vanguardProject?->id,
                'company_id' => $vanguardCo?->id,
                'submitted_by' => $liam?->id,
                'approved_by' => $maya?->id,
                'title' => 'AWS Staging Cluster & VPC Peering',
                'vendor' => 'Amazon Web Services',
                'category' => 'software',
                'amount' => 1450.00,
                'currency' => 'USD',
                'expense_date' => now()->subDays(9)->toDateString(),
                'billable' => true,
                'status' => 'approved',
                'notes' => 'Dedicated staging environment provisioned for Vanguard SSO & telemetry testing.',
                'approved_at' => now()->subDays(7),
            ],
            [
                'project_id' => $vanguardProject?->id,
                'company_id' => $vanguardCo?->id,
                'submitted_by' => $maya?->id,
                'approved_by' => $alex?->id,
                'title' => 'Security Architecture External Review',
                'vendor' => 'Aegis Cloud Advisory',
                'category' => 'contractor',
                'amount' => 3200.00,
                'currency' => 'USD',
                'expense_date' => now()->subDays(6)->toDateString(),
                'billable' => true,
                'status' => 'approved',
                'notes' => 'Third-party SOC2 & SAML penetration sign-off for Vanguard go-live.',
                'approved_at' => now()->subDays(4),
            ],
            [
                'project_id' => $heliosProject?->id,
                'company_id' => $heliosCo?->id,
                'submitted_by' => $liam?->id,
                'approved_by' => null,
                'title' => 'Boston On-Site Kickoff Flights & Hotel',
                'vendor' => 'Delta Air Lines',
                'category' => 'travel',
                'amount' => 890.50,
                'currency' => 'USD',
                'expense_date' => now()->subDays(3)->toDateString(),
                'billable' => true,
                'status' => 'pending',
                'notes' => 'Two-day on-site data mesh workshop with Helios clinical engineering.',
                'approved_at' => null,
            ],
            [
                'project_id' => $revopsProject?->id,
                'company_id' => null,
                'submitted_by' => $liam?->id,
                'approved_by' => null,
                'title' => 'Workflow Observability & Log Retention Add-On',
                'vendor' => 'Datadog',
                'category' => 'software',
                'amount' => 420.00,
                'currency' => 'USD',
                'expense_date' => now()->subDays(2)->toDateString(),
                'billable' => false,
                'status' => 'pending',
                'notes' => 'Extended 30-day webhook trace retention for Q4 RevOps automation.',
                'approved_at' => null,
            ],
            [
                'project_id' => $heliosProject?->id,
                'company_id' => $heliosCo?->id,
                'submitted_by' => $maya?->id,
                'approved_by' => $alex?->id,
                'title' => 'Dedicated YubiKey Hardware Security Keys (10-Pack)',
                'vendor' => 'Yubico Enterprise',
                'category' => 'hardware',
                'amount' => 650.00,
                'currency' => 'USD',
                'expense_date' => now()->subDays(14)->toDateString(),
                'billable' => false,
                'status' => 'reimbursed',
                'notes' => 'Hardware MFA tokens issued to delivery engineers; reimbursed via payroll.',
                'approved_at' => now()->subDays(11),
            ],
            [
                'project_id' => null,
                'company_id' => $meridianCo?->id,
                'submitted_by' => $liam?->id,
                'approved_by' => $alex?->id,
                'title' => 'FinTech Summit VIP Dinner Sponsorship',
                'vendor' => 'Apex Events NYC',
                'category' => 'marketing',
                'amount' => 2500.00,
                'currency' => 'USD',
                'expense_date' => now()->subDays(18)->toDateString(),
                'billable' => false,
                'status' => 'rejected',
                'notes' => 'Out of Q4 regional field marketing budget.',
                'approved_at' => now()->subDays(16),
            ],
        ];

        foreach ($items as $item) {
            Expense::withoutGlobalScopes()->firstOrCreate(
                [
                    'org_id' => $acme->id,
                    'title' => $item['title'],
                ],
                $item
            );
        }

        TenantContext::clear();
    }
}

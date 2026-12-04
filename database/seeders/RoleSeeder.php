<?php

namespace Database\Seeders;

use App\Models\Organization;
use App\Models\Role;
use App\Support\TenantContext;
use Illuminate\Database\Seeder;

class RoleSeeder extends Seeder
{
    public function run(): void
    {
        TenantContext::clear();

        $acme = Organization::where('slug', 'acme-corp')->first();
        if (! $acme) {
            return;
        }

        $roles = [
            [
                'slug' => 'sales-representative',
                'name' => 'Sales Representative',
                'description' => 'Manage CRM contacts, pipeline deals, quotes, contracts, templates, and sequences without billing or admin access.',
                'base_role' => 'member',
                'color' => '#0EA5E9',
                'is_system' => false,
                'permissions' => [
                    'crm.view',
                    'crm.manage',
                    'deals.view',
                    'deals.manage',
                    'goals.view',
                    'products.view',
                    'quotes.view',
                    'quotes.manage',
                    'contracts.view',
                    'contracts.manage',
                    'calendar.view',
                    'calendar.manage',
                    'templates.view',
                    'templates.manage',
                    'sequences.view',
                    'sequences.manage',
                    'reports.view',
                    'ai.use',
                    'settings.view',
                ],
            ],
            [
                'slug' => 'support-specialist',
                'name' => 'Support Specialist',
                'description' => 'Full support ticket handling, task escalation, and read-only customer context.',
                'base_role' => 'viewer',
                'color' => '#10B981',
                'is_system' => false,
                'permissions' => [
                    'crm.view',
                    'projects.view',
                    'tasks.view',
                    'tasks.manage',
                    'calendar.view',
                    'tickets.view',
                    'tickets.manage',
                    'templates.view',
                    'ai.use',
                    'settings.view',
                ],
            ],
            [
                'slug' => 'finance-billing',
                'name' => 'Finance & Billing',
                'description' => 'Manage products, quotes, invoices, contracts, and view financial reports.',
                'base_role' => 'member',
                'color' => '#F59E0B',
                'is_system' => false,
                'permissions' => [
                    'crm.view',
                    'deals.view',
                    'goals.view',
                    'products.view',
                    'products.manage',
                    'quotes.view',
                    'quotes.manage',
                    'invoices.view',
                    'invoices.manage',
                    'contracts.view',
                    'contracts.manage',
                    'reports.view',
                    'audit.view',
                    'settings.view',
                ],
            ],
        ];

        foreach ($roles as $data) {
            Role::withoutGlobalScopes()->updateOrCreate(
                ['org_id' => $acme->id, 'slug' => $data['slug']],
                [
                    'name' => $data['name'],
                    'description' => $data['description'],
                    'base_role' => $data['base_role'],
                    'color' => $data['color'],
                    'is_system' => $data['is_system'],
                    'permissions' => $data['permissions'],
                ]
            );
        }

        TenantContext::clear();
    }
}

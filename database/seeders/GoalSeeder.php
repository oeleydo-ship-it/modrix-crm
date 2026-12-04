<?php

namespace Database\Seeders;

use App\Models\Goal;
use App\Models\Organization;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Database\Seeder;

class GoalSeeder extends Seeder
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

        $goals = [
            [
                'title' => 'Team Closed-Won Revenue Quota',
                'owner_id' => null,
                'metric' => 'revenue_won',
                'target_value' => 350000.00,
                'period_start' => now()->subDays(30)->toDateString(),
                'period_end' => now()->addDays(60)->toDateString(),
                'status' => 'active',
            ],
            [
                'title' => 'Alex Rivera — Enterprise Deals Won',
                'owner_id' => $alex?->id,
                'metric' => 'deals_won',
                'target_value' => 3,
                'period_start' => now()->subDays(30)->toDateString(),
                'period_end' => now()->addDays(45)->toDateString(),
                'status' => 'active',
            ],
            [
                'title' => "Liam O'Connor — New Qualified Contacts",
                'owner_id' => $liam?->id,
                'metric' => 'contacts_created',
                'target_value' => 8,
                'period_start' => now()->subDays(30)->toDateString(),
                'period_end' => now()->addDays(30)->toDateString(),
                'status' => 'active',
            ],
            [
                'title' => 'Maya Chen — Delivery Tasks Completed',
                'owner_id' => $maya?->id,
                'metric' => 'tasks_completed',
                'target_value' => 4,
                'period_start' => now()->subDays(30)->toDateString(),
                'period_end' => now()->addDays(30)->toDateString(),
                'status' => 'active',
            ],
        ];

        foreach ($goals as $spec) {
            Goal::withoutGlobalScopes()->updateOrCreate(
                ['org_id' => $acme->id, 'title' => $spec['title']],
                $spec
            );
        }

        TenantContext::clear();
    }
}

<?php

namespace Database\Seeders;

use App\Models\Company;
use App\Models\Organization;
use App\Models\Product;
use App\Models\Subscription;
use App\Support\TenantContext;
use Illuminate\Database\Seeder;

class SubscriptionSeeder extends Seeder
{
    public function run(): void
    {
        TenantContext::clear();

        $acme = Organization::where('slug', 'acme-corp')->first();
        if (! $acme) {
            return;
        }

        $companies = Company::withoutGlobalScopes()
            ->where('org_id', $acme->id)
            ->get()
            ->keyBy('name');

        if ($companies->isEmpty()) {
            return;
        }

        $products = Product::withoutGlobalScopes()
            ->where('org_id', $acme->id)
            ->get()
            ->keyBy('sku');

        $enterpriseProduct = $products->get('MOD-PLAT-ENT');
        $growthProduct = $products->get('MOD-GROWTH-MO');
        $retainerProduct = $products->get('MOD-ADV-RET');

        $items = [
            [
                'company' => 'Vanguard Cloud Systems',
                'product_id' => $enterpriseProduct?->id,
                'plan_name' => 'Modrix Enterprise Platform',
                'billing_cycle' => 'annual',
                'amount' => 12000.00,
                'seats' => 50,
                'status' => 'active',
                'started_at' => now()->subMonths(11)->addDays(12)->toDateString(),
                'current_period_end' => now()->addDays(12)->toDateString(),
                'canceled_at' => null,
                'auto_renew' => true,
            ],
            [
                'company' => 'Meridian FinTech Group',
                'product_id' => $growthProduct?->id,
                'plan_name' => 'Growth Seat Bundle (30 Seats)',
                'billing_cycle' => 'monthly',
                'amount' => 1470.00,
                'seats' => 30,
                'status' => 'active',
                'started_at' => now()->subMonths(5)->toDateString(),
                'current_period_end' => now()->addDays(8)->toDateString(),
                'canceled_at' => null,
                'auto_renew' => true,
            ],
            [
                'company' => 'Helios BioAnalytics',
                'product_id' => $retainerProduct?->id,
                'plan_name' => 'RevOps Advisory & Core Plan',
                'billing_cycle' => 'monthly',
                'amount' => 2200.00,
                'seats' => 15,
                'status' => 'past_due',
                'started_at' => now()->subMonths(4)->toDateString(),
                'current_period_end' => now()->subDays(5)->toDateString(),
                'canceled_at' => null,
                'auto_renew' => true,
            ],
            [
                'company' => 'Northstar Logistics',
                'product_id' => $enterpriseProduct?->id,
                'plan_name' => 'Enterprise Pilot Workspace',
                'billing_cycle' => 'annual',
                'amount' => 18000.00,
                'seats' => 75,
                'status' => 'trialing',
                'started_at' => now()->subDays(10)->toDateString(),
                'current_period_end' => now()->addDays(20)->toDateString(),
                'canceled_at' => null,
                'auto_renew' => true,
            ],
            [
                'company' => 'Kestrel Retail Labs',
                'product_id' => $growthProduct?->id,
                'plan_name' => 'Growth Seat Bundle (10 Seats)',
                'billing_cycle' => 'monthly',
                'amount' => 490.00,
                'seats' => 10,
                'status' => 'canceled',
                'started_at' => now()->subMonths(6)->toDateString(),
                'current_period_end' => now()->subDays(14)->toDateString(),
                'canceled_at' => now()->subDays(14),
                'auto_renew' => false,
            ],
        ];

        $fallbackCompany = $companies->first();

        foreach ($items as $item) {
            $company = $companies->get($item['company']) ?? $fallbackCompany;

            Subscription::withoutGlobalScopes()->firstOrCreate(
                [
                    'org_id' => $acme->id,
                    'company_id' => $company->id,
                    'plan_name' => $item['plan_name'],
                ],
                [
                    'product_id' => $item['product_id'],
                    'billing_cycle' => $item['billing_cycle'],
                    'amount' => $item['amount'],
                    'seats' => $item['seats'],
                    'status' => $item['status'],
                    'started_at' => $item['started_at'],
                    'current_period_end' => $item['current_period_end'],
                    'canceled_at' => $item['canceled_at'],
                    'auto_renew' => $item['auto_renew'],
                ]
            );
        }

        TenantContext::clear();
    }
}

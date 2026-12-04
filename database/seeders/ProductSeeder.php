<?php

namespace Database\Seeders;

use App\Models\Organization;
use App\Models\Product;
use App\Support\TenantContext;
use Illuminate\Database\Seeder;

class ProductSeeder extends Seeder
{
    public function run(): void
    {
        TenantContext::clear();

        $acme = Organization::where('slug', 'acme-corp')->first();
        if (! $acme) {
            return;
        }

        $products = [
            [
                'sku' => 'MOD-PLAT-ENT',
                'name' => 'Modrix Enterprise Platform',
                'category' => 'Platform Licenses',
                'description' => 'Full-featured multi-workspace CRM platform license with SSO, audit trails, and dedicated SLA.',
                'unit_price' => 12000.00,
                'currency' => 'USD',
                'billing_type' => 'annual',
                'status' => 'active',
                'taxable' => true,
                'stock_qty' => null,
            ],
            [
                'sku' => 'MOD-GROWTH-MO',
                'name' => 'Growth Seat Bundle (10 Seats)',
                'category' => 'Platform Licenses',
                'description' => 'Monthly recurring seat expansion pack including pipeline automation and AI copilot credits.',
                'unit_price' => 490.00,
                'currency' => 'USD',
                'billing_type' => 'monthly',
                'status' => 'active',
                'taxable' => true,
                'stock_qty' => null,
            ],
            [
                'sku' => 'MOD-ONB-PKG',
                'name' => 'Enterprise Onboarding & Data Migration',
                'category' => 'Professional Services',
                'description' => 'Turnkey implementation, historical CRM data import, custom field mapping, and team training.',
                'unit_price' => 3500.00,
                'currency' => 'USD',
                'billing_type' => 'one_time',
                'status' => 'active',
                'taxable' => false,
                'stock_qty' => null,
            ],
            [
                'sku' => 'MOD-SSO-INT',
                'name' => 'Custom SSO & Webhook Integration',
                'category' => 'Integrations',
                'description' => 'Dedicated SAML 2.0 / OIDC setup and bi-directional webhook synchronization.',
                'unit_price' => 1800.00,
                'currency' => 'USD',
                'billing_type' => 'one_time',
                'status' => 'active',
                'taxable' => true,
                'stock_qty' => 25,
            ],
            [
                'sku' => 'MOD-ADV-RET',
                'name' => 'RevOps Advisory Retainer',
                'category' => 'Consulting',
                'description' => 'Monthly revenue operations advisory, funnel optimization, and executive reporting cadence.',
                'unit_price' => 2200.00,
                'currency' => 'USD',
                'billing_type' => 'monthly',
                'status' => 'draft',
                'taxable' => false,
                'stock_qty' => 10,
            ],
            [
                'sku' => 'MOD-LEG-SYNC',
                'name' => 'Legacy CSV Sync Connector',
                'category' => 'Integrations',
                'description' => 'Deprecated batch CSV sync add-on superseded by real-time API webhooks.',
                'unit_price' => 650.00,
                'currency' => 'USD',
                'billing_type' => 'annual',
                'status' => 'archived',
                'taxable' => true,
                'stock_qty' => 0,
            ],
        ];

        foreach ($products as $item) {
            Product::withoutGlobalScopes()->firstOrCreate(
                ['org_id' => $acme->id, 'sku' => $item['sku']],
                $item
            );
        }

        TenantContext::clear();
    }
}

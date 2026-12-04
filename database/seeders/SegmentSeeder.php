<?php

namespace Database\Seeders;

use App\Models\Organization;
use App\Models\Segment;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Database\Seeder;

class SegmentSeeder extends Seeder
{
    public function run(): void
    {
        TenantContext::clear();

        $acme = Organization::where('slug', 'acme-corp')->first();
        if (! $acme) {
            return;
        }

        $alex = User::where('email', 'alex@modrixcrm.io')->first();
        $liam = User::where('email', 'liam@modrixcrm.io')->first();

        $definitions = [
            [
                'name' => 'High-Intent Qualified Leads',
                'description' => 'Active prospects with lead score 75+ excluding churned accounts.',
                'entity_type' => 'contact',
                'match_mode' => 'all',
                'created_by' => $alex?->id,
                'rules' => [
                    ['field' => 'lead_score', 'operator' => 'gte', 'value' => '75'],
                    ['field' => 'lead_status', 'operator' => 'not_equals', 'value' => 'churned'],
                ],
            ],
            [
                'name' => 'Enterprise Champions & Customers',
                'description' => 'Existing customers or executive leads with top engagement scores (85+).',
                'entity_type' => 'contact',
                'match_mode' => 'any',
                'created_by' => $liam?->id ?? $alex?->id,
                'rules' => [
                    ['field' => 'lead_status', 'operator' => 'equals', 'value' => 'customer'],
                    ['field' => 'lead_score', 'operator' => 'gte', 'value' => '85'],
                ],
            ],
            [
                'name' => 'High-Value Active Pipeline',
                'description' => 'Deals at $50k+ with AI win confidence score of at least 70.',
                'entity_type' => 'deal',
                'match_mode' => 'all',
                'created_by' => $alex?->id,
                'rules' => [
                    ['field' => 'value', 'operator' => 'gte', 'value' => '50000'],
                    ['field' => 'ai_win_score', 'operator' => 'gte', 'value' => '70'],
                ],
            ],
            [
                'name' => 'Enterprise Target Accounts',
                'description' => 'Strategic organizations with $100k+ ARR.',
                'entity_type' => 'company',
                'match_mode' => 'all',
                'created_by' => $alex?->id,
                'rules' => [
                    ['field' => 'arr', 'operator' => 'gte', 'value' => '100000'],
                ],
            ],
        ];

        foreach ($definitions as $data) {
            $segment = Segment::withoutGlobalScopes()->updateOrCreate(
                ['org_id' => $acme->id, 'name' => $data['name']],
                [
                    'description' => $data['description'],
                    'entity_type' => $data['entity_type'],
                    'match_mode' => $data['match_mode'],
                    'created_by' => $data['created_by'],
                    'rules' => $data['rules'],
                ]
            );

            $segment->evaluateQuery();
        }

        TenantContext::clear();
    }
}

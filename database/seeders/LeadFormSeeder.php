<?php

namespace Database\Seeders;

use App\Models\Contact;
use App\Models\CustomFieldDefinition;
use App\Models\CustomFieldValue;
use App\Models\Deal;
use App\Models\LeadForm;
use App\Models\Organization;
use App\Models\Project;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Database\Seeder;

class LeadFormSeeder extends Seeder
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

        // 1. Seed 2 Lead Forms
        LeadForm::withoutGlobalScopes()->firstOrCreate(
            ['slug' => 'enterprise-demo'],
            [
                'org_id' => $acme->id,
                'name' => 'Enterprise Demo Request',
                'headline' => 'Book a Tailored ModrixCRM Walkthrough',
                'description' => 'Tell us about your team and workflows. A solutions specialist will reach out within one business day.',
                'fields' => [
                    [
                        'key' => 'name',
                        'label' => 'Full Name',
                        'type' => 'text',
                        'required' => true,
                        'placeholder' => 'Jane Doe',
                    ],
                    [
                        'key' => 'email',
                        'label' => 'Work Email',
                        'type' => 'email',
                        'required' => true,
                        'placeholder' => 'jane@company.com',
                    ],
                    [
                        'key' => 'phone',
                        'label' => 'Phone Number',
                        'type' => 'phone',
                        'required' => false,
                        'placeholder' => '+1 (555) 234-5678',
                    ],
                    [
                        'key' => 'company_size',
                        'label' => 'Company Size',
                        'type' => 'select',
                        'required' => false,
                        'options' => ['1-10', '11-50', '51-250', '251-1000', '1000+'],
                    ],
                    [
                        'key' => 'notes',
                        'label' => 'What are you looking to solve?',
                        'type' => 'textarea',
                        'required' => false,
                        'placeholder' => 'Share your pipeline, onboarding, or custom field goals...',
                    ],
                ],
                'default_lead_status' => 'qualified',
                'create_deal' => true,
                'default_deal_stage' => 'qualified',
                'assign_to_id' => $alex?->id,
                'active' => true,
                'submissions_count' => 14,
            ],
        );

        LeadForm::withoutGlobalScopes()->firstOrCreate(
            ['slug' => 'product-updates'],
            [
                'org_id' => $acme->id,
                'name' => 'Product Updates & Early Access',
                'headline' => 'Join the ModrixCRM Release Insider List',
                'description' => 'Get quarterly product briefings, AI copilot feature previews, and customer benchmarks.',
                'fields' => [
                    [
                        'key' => 'name',
                        'label' => 'Full Name',
                        'type' => 'text',
                        'required' => true,
                        'placeholder' => 'Alex Rivera',
                    ],
                    [
                        'key' => 'email',
                        'label' => 'Email Address',
                        'type' => 'email',
                        'required' => true,
                        'placeholder' => 'alex@acme.io',
                    ],
                    [
                        'key' => 'role_title',
                        'label' => 'Role / Title',
                        'type' => 'text',
                        'required' => false,
                        'placeholder' => 'VP of Revenue Operations',
                    ],
                ],
                'default_lead_status' => 'new',
                'create_deal' => false,
                'default_deal_stage' => 'lead',
                'assign_to_id' => $maya?->id,
                'active' => true,
                'submissions_count' => 27,
            ],
        );

        // 2. Seed 4 Custom Field Definitions
        $companySizeDef = CustomFieldDefinition::withoutGlobalScopes()->firstOrCreate(
            ['org_id' => $acme->id, 'entity_type' => 'contact', 'key' => 'company_size'],
            [
                'name' => 'Company Size',
                'field_type' => 'select',
                'options' => ['1-10', '11-50', '51-250', '251-1000', '1000+'],
                'required' => false,
                'position' => 1,
            ],
        );

        $linkedinDef = CustomFieldDefinition::withoutGlobalScopes()->firstOrCreate(
            ['org_id' => $acme->id, 'entity_type' => 'contact', 'key' => 'linkedin_url'],
            [
                'name' => 'LinkedIn Profile',
                'field_type' => 'text',
                'options' => null,
                'required' => false,
                'position' => 2,
            ],
        );

        $procurementDef = CustomFieldDefinition::withoutGlobalScopes()->firstOrCreate(
            ['org_id' => $acme->id, 'entity_type' => 'deal', 'key' => 'procurement_timeline'],
            [
                'name' => 'Procurement Timeline',
                'field_type' => 'select',
                'options' => ['Immediate (< 30 days)', 'This Quarter', 'Next Quarter', 'Exploratory'],
                'required' => false,
                'position' => 1,
            ],
        );

        $sponsorDef = CustomFieldDefinition::withoutGlobalScopes()->firstOrCreate(
            ['org_id' => $acme->id, 'entity_type' => 'project', 'key' => 'executive_sponsor_confirmed'],
            [
                'name' => 'Executive Sponsor Confirmed',
                'field_type' => 'boolean',
                'options' => null,
                'required' => false,
                'position' => 1,
            ],
        );

        // 3. Seed Sample Values for Acme Corp
        $contacts = Contact::withoutGlobalScopes()->where('org_id', $acme->id)->orderBy('id')->take(2)->get();
        if ($firstContact = $contacts->get(0)) {
            CustomFieldValue::withoutGlobalScopes()->updateOrCreate(
                ['definition_id' => $companySizeDef->id, 'entity_type' => 'contact', 'entity_id' => $firstContact->id],
                ['org_id' => $acme->id, 'value' => '251-1000'],
            );
            CustomFieldValue::withoutGlobalScopes()->updateOrCreate(
                ['definition_id' => $linkedinDef->id, 'entity_type' => 'contact', 'entity_id' => $firstContact->id],
                ['org_id' => $acme->id, 'value' => 'https://linkedin.com/in/elena-rostova-cloud'],
            );
        }

        if ($secondContact = $contacts->get(1)) {
            CustomFieldValue::withoutGlobalScopes()->updateOrCreate(
                ['definition_id' => $companySizeDef->id, 'entity_type' => 'contact', 'entity_id' => $secondContact->id],
                ['org_id' => $acme->id, 'value' => '51-250'],
            );
        }

        if ($firstDeal = Deal::withoutGlobalScopes()->where('org_id', $acme->id)->orderBy('id')->first()) {
            CustomFieldValue::withoutGlobalScopes()->updateOrCreate(
                ['definition_id' => $procurementDef->id, 'entity_type' => 'deal', 'entity_id' => $firstDeal->id],
                ['org_id' => $acme->id, 'value' => 'This Quarter'],
            );
        }

        if ($firstProject = Project::withoutGlobalScopes()->where('org_id', $acme->id)->orderBy('id')->first()) {
            CustomFieldValue::withoutGlobalScopes()->updateOrCreate(
                ['definition_id' => $sponsorDef->id, 'entity_type' => 'project', 'entity_id' => $firstProject->id],
                ['org_id' => $acme->id, 'value' => '1'],
            );
        }
    }
}

<?php

namespace Database\Seeders;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Deal;
use App\Models\Invoice;
use App\Models\Organization;
use App\Models\Payment;
use App\Models\Project;
use App\Models\Quote;
use App\Support\TenantContext;
use Illuminate\Database\Seeder;

class InvoicingSeeder extends Seeder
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
        $projects = Project::withoutGlobalScopes()
            ->where('org_id', $acme->id)
            ->orderBy('id')
            ->get();

        $company1 = $companies->get(0);
        $company2 = $companies->get(1) ?? $company1;
        $company3 = $companies->get(2) ?? $company1;

        $contact1 = $contacts->firstWhere('company_id', $company1?->id) ?? $contacts->get(0);
        $contact2 = $contacts->firstWhere('company_id', $company2?->id) ?? $contacts->get(1) ?? $contact1;
        $contact3 = $contacts->firstWhere('company_id', $company3?->id) ?? $contacts->get(2) ?? $contact1;

        $deal1 = $deals->get(0);
        $deal2 = $deals->get(1) ?? $deal1;
        $project1 = $projects->get(0);

        // Quote 1: Accepted & converted to INV-0001 (Paid)
        $q1 = Quote::withoutGlobalScopes()->firstOrCreate(
            ['org_id' => $acme->id, 'number' => 'Q-0001'],
            [
                'deal_id' => $deal1?->id,
                'company_id' => $company1?->id,
                'contact_id' => $contact1?->id,
                'status' => 'accepted',
                'issue_date' => now()->subDays(28)->toDateString(),
                'valid_until' => now()->addDays(2)->toDateString(),
                'currency' => 'USD',
                'tax_rate' => 8.25,
                'discount' => 500,
                'notes' => 'Annual platform license and onboarding implementation package.',
            ]
        );
        if ($q1->lineItems()->count() === 0) {
            $q1->syncLineItems([
                ['description' => 'Enterprise CRM Platform Annual License (50 seats)', 'quantity' => 1, 'unit_price' => 12000, 'position' => 1],
                ['description' => 'Dedicated SSO & Webhook Integration Setup', 'quantity' => 12, 'unit_price' => 250, 'position' => 2],
            ]);
        }

        // Quote 2: Sent & awaiting response
        $q2 = Quote::withoutGlobalScopes()->firstOrCreate(
            ['org_id' => $acme->id, 'number' => 'Q-0002'],
            [
                'deal_id' => $deal2?->id,
                'company_id' => $company2?->id,
                'contact_id' => $contact2?->id,
                'status' => 'sent',
                'issue_date' => now()->subDays(6)->toDateString(),
                'valid_until' => now()->addDays(24)->toDateString(),
                'currency' => 'USD',
                'tax_rate' => 7.5,
                'discount' => 0,
                'notes' => 'Net-30 payment terms upon signature.',
            ]
        );
        if ($q2->lineItems()->count() === 0) {
            $q2->syncLineItems([
                ['description' => 'Custom Analytics Pipeline & Executive Dashboards', 'quantity' => 1, 'unit_price' => 8500, 'position' => 1],
                ['description' => 'Team Training & Enablement Workshops', 'quantity' => 4, 'unit_price' => 450, 'position' => 2],
            ]);
        }

        // Quote 3: Draft
        $q3 = Quote::withoutGlobalScopes()->firstOrCreate(
            ['org_id' => $acme->id, 'number' => 'Q-0003'],
            [
                'deal_id' => null,
                'company_id' => $company3?->id,
                'contact_id' => $contact3?->id,
                'status' => 'draft',
                'issue_date' => now()->toDateString(),
                'valid_until' => now()->addDays(30)->toDateString(),
                'currency' => 'USD',
                'tax_rate' => 0,
                'discount' => 250,
                'notes' => 'Draft expansion proposal for Q2.',
            ]
        );
        if ($q3->lineItems()->count() === 0) {
            $q3->syncLineItems([
                ['description' => 'Q2 Advisory Retainer (Monthly)', 'quantity' => 3, 'unit_price' => 1800, 'position' => 1],
            ]);
        }

        // Invoice 1: Paid this month
        $inv1 = Invoice::withoutGlobalScopes()->firstOrCreate(
            ['org_id' => $acme->id, 'number' => 'INV-0001'],
            [
                'quote_id' => $q1->id,
                'project_id' => $project1?->id,
                'company_id' => $company1?->id,
                'contact_id' => $contact1?->id,
                'status' => 'paid',
                'issue_date' => now()->subDays(20)->toDateString(),
                'due_date' => now()->subDays(5)->toDateString(),
                'paid_at' => now()->subDays(3),
                'currency' => 'USD',
                'tax_rate' => 8.25,
                'discount' => 500,
                'notes' => 'Thank you for your business!',
            ]
        );
        if ($inv1->lineItems()->count() === 0) {
            $inv1->syncLineItems([
                ['description' => 'Enterprise CRM Platform Annual License (50 seats)', 'quantity' => 1, 'unit_price' => 12000, 'position' => 1],
                ['description' => 'Dedicated SSO & Webhook Integration Setup', 'quantity' => 12, 'unit_price' => 250, 'position' => 2],
            ]);
        }
        if ($inv1->payments()->count() === 0) {
            Payment::withoutGlobalScopes()->create([
                'org_id' => $acme->id,
                'invoice_id' => $inv1->id,
                'amount' => $inv1->total,
                'method' => 'bank_transfer',
                'paid_at' => now()->subDays(3),
                'reference' => 'ACH-849201',
            ]);
            $inv1->recalculatePayments();
        }

        // Invoice 2: Sent & Outstanding (partially paid)
        $inv2 = Invoice::withoutGlobalScopes()->firstOrCreate(
            ['org_id' => $acme->id, 'number' => 'INV-0002'],
            [
                'project_id' => $project1?->id,
                'company_id' => $company2?->id,
                'contact_id' => $contact2?->id,
                'status' => 'sent',
                'issue_date' => now()->subDays(7)->toDateString(),
                'due_date' => now()->addDays(23)->toDateString(),
                'currency' => 'USD',
                'tax_rate' => 5.0,
                'discount' => 0,
                'notes' => '50% deposit received; remaining balance due Net-30.',
            ]
        );
        if ($inv2->lineItems()->count() === 0) {
            $inv2->syncLineItems([
                ['description' => 'Delivery Milestone 1: Architecture & Discovery', 'quantity' => 24, 'unit_price' => 175, 'position' => 1],
                ['description' => 'Cloud Environment Provisioning', 'quantity' => 1, 'unit_price' => 1600, 'position' => 2],
            ]);
        }
        if ($inv2->payments()->count() === 0) {
            Payment::withoutGlobalScopes()->create([
                'org_id' => $acme->id,
                'invoice_id' => $inv2->id,
                'amount' => 2500,
                'method' => 'card',
                'paid_at' => now()->subDays(2),
                'reference' => 'CH_3P9K2L',
            ]);
            $inv2->recalculatePayments();
        }

        // Invoice 3: Overdue
        $inv3 = Invoice::withoutGlobalScopes()->firstOrCreate(
            ['org_id' => $acme->id, 'number' => 'INV-0003'],
            [
                'company_id' => $company3?->id,
                'contact_id' => $contact3?->id,
                'status' => 'overdue',
                'issue_date' => now()->subDays(45)->toDateString(),
                'due_date' => now()->subDays(15)->toDateString(),
                'currency' => 'USD',
                'tax_rate' => 0,
                'discount' => 0,
                'notes' => 'Overdue balance — follow up with AP department.',
            ]
        );
        if ($inv3->lineItems()->count() === 0) {
            $inv3->syncLineItems([
                ['description' => 'Security Audit & Penetration Test Remediation', 'quantity' => 18, 'unit_price' => 200, 'position' => 1],
            ]);
        }

        // Invoice 4: Draft
        $inv4 = Invoice::withoutGlobalScopes()->firstOrCreate(
            ['org_id' => $acme->id, 'number' => 'INV-0004'],
            [
                'company_id' => $company1?->id,
                'contact_id' => $contact1?->id,
                'status' => 'draft',
                'issue_date' => now()->toDateString(),
                'due_date' => now()->addDays(30)->toDateString(),
                'currency' => 'USD',
                'tax_rate' => 8.25,
                'discount' => 0,
                'notes' => 'Draft monthly support retainer.',
            ]
        );
        if ($inv4->lineItems()->count() === 0) {
            $inv4->syncLineItems([
                ['description' => 'Managed Support SLA (Monthly)', 'quantity' => 1, 'unit_price' => 2200, 'position' => 1],
            ]);
        }

        TenantContext::clear();
    }
}

<?php

namespace Database\Seeders;

use App\Models\Company;
use App\Models\CompanyVaultItem;
use App\Models\CreditNote;
use App\Models\Deal;
use App\Models\FileAttachment;
use App\Models\Invoice;
use App\Models\Organization;
use App\Models\Project;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Storage;

class PerfexSeeder extends Seeder
{
    public function run(): void
    {
        TenantContext::clear();

        $acme = Organization::where('slug', 'acme-corp')->first();
        if (! $acme) {
            return;
        }

        $alex = User::where('email', 'alex@modrixcrm.io')->first();
        $maya = User::where('email', 'maya@modrixcrm.io')->first() ?? $alex;

        $companies = Company::withoutGlobalScopes()
            ->where('org_id', $acme->id)
            ->orderBy('id')
            ->get();
        $company1 = $companies->get(0);
        $company2 = $companies->get(1) ?? $company1;
        $company3 = $companies->get(2) ?? $company1;

        $project1 = Project::withoutGlobalScopes()
            ->where('org_id', $acme->id)
            ->orderBy('id')
            ->first();
        $deal1 = Deal::withoutGlobalScopes()
            ->where('org_id', $acme->id)
            ->orderBy('id')
            ->first();
        $invoice2 = Invoice::withoutGlobalScopes()
            ->where('org_id', $acme->id)
            ->where('status', '!=', 'paid')
            ->orderBy('id')
            ->first();

        // 1. Seed 2 Credit Notes
        $cn1 = CreditNote::withoutGlobalScopes()->firstOrCreate(
            ['org_id' => $acme->id, 'number' => 'CN-0001'],
            [
                'company_id' => $company2?->id,
                'invoice_id' => $invoice2?->id,
                'status' => 'open',
                'issue_date' => now()->subDays(5)->toDateString(),
                'currency' => 'USD',
                'tax_rate' => 0,
                'discount' => 0,
                'amount_applied' => 0,
                'reference' => 'SLA-2026-Q1',
                'notes' => 'SLA uptime credit adjustment for Q1 maintenance window.',
            ]
        );
        if ($cn1->lineItems()->count() === 0) {
            $cn1->syncLineItems([
                ['description' => 'Q1 SLA Uptime Credit (5% Monthly Fee)', 'quantity' => 1, 'unit_price' => 450, 'position' => 1],
                ['description' => 'Onboarding Support Hour Adjustment', 'quantity' => 2, 'unit_price' => 150, 'position' => 2],
            ]);
        }

        $cn2 = CreditNote::withoutGlobalScopes()->firstOrCreate(
            ['org_id' => $acme->id, 'number' => 'CN-0002'],
            [
                'company_id' => $company3?->id,
                'invoice_id' => null,
                'status' => 'open',
                'issue_date' => now()->subDays(2)->toDateString(),
                'currency' => 'USD',
                'tax_rate' => 0,
                'discount' => 0,
                'amount_applied' => 200,
                'reference' => 'SEAT-REBALANCE',
                'notes' => 'Unused license seat reduction credit.',
            ]
        );
        if ($cn2->lineItems()->count() === 0) {
            $cn2->syncLineItems([
                ['description' => 'Unused Enterprise Seat Proration (10 seats)', 'quantity' => 10, 'unit_price' => 85, 'position' => 1],
            ]);
        }

        // 2. Seed 3 Sample File Attachments with real local files
        $sampleFiles = [
            [
                'attachable_type' => 'company',
                'attachable_id' => $company1?->id ?? 1,
                'original_name' => 'vanguard-security-questionnaire.txt',
                'stored_path' => "org_{$acme->id}/attachments/vanguard-security-questionnaire.txt",
                'mime_type' => 'text/plain',
                'visible_to_client' => true,
                'description' => 'Completed SOC 2 Type II vendor security questionnaire.',
                'content' => "Vanguard Cloud Systems - Vendor Security Summary\nStatus: Approved\nEncryption: AES-256 at rest, TLS 1.3 in transit\n",
            ],
            [
                'attachable_type' => $project1 ? 'project' : 'company',
                'attachable_id' => $project1?->id ?? ($company1?->id ?? 1),
                'original_name' => 'architecture-runbook.md',
                'stored_path' => "org_{$acme->id}/attachments/architecture-runbook.md",
                'mime_type' => 'text/markdown',
                'visible_to_client' => false,
                'description' => 'Internal deployment runbook and SSO cutover checklist.',
                'content' => "# Architecture Runbook\n\n1. Provision SSO metadata\n2. Verify webhook signatures\n3. Run smoke tests\n",
            ],
            [
                'attachable_type' => $deal1 ? 'deal' : 'company',
                'attachable_id' => $deal1?->id ?? ($company2?->id ?? 1),
                'original_name' => 'enterprise-pricing-schedule.csv',
                'stored_path' => "org_{$acme->id}/attachments/enterprise-pricing-schedule.csv",
                'mime_type' => 'text/csv',
                'visible_to_client' => true,
                'description' => 'Approved multi-year tier pricing breakdown.',
                'content' => "Item,Seats,Unit Price\nPlatform License,250,48.00\nDedicated Support,1,1200.00\n",
            ],
        ];

        foreach ($sampleFiles as $idx => $fileData) {
            Storage::disk('local')->put($fileData['stored_path'], $fileData['content']);
            $size = Storage::disk('local')->size($fileData['stored_path']);

            FileAttachment::withoutGlobalScopes()->updateOrCreate(
                [
                    'org_id' => $acme->id,
                    'stored_path' => $fileData['stored_path'],
                ],
                [
                    'attachable_type' => $fileData['attachable_type'],
                    'attachable_id' => $fileData['attachable_id'],
                    'uploaded_by' => $idx === 1 ? $maya?->id : $alex?->id,
                    'original_name' => $fileData['original_name'],
                    'mime_type' => $fileData['mime_type'],
                    'size_bytes' => $size,
                    'visible_to_client' => $fileData['visible_to_client'],
                    'description' => $fileData['description'],
                ]
            );
        }

        // 3. Seed 3 Vault Items for Acme Corp
        if ($company1) {
            $vaultSeeds = [
                [
                    'title' => 'Production SAML IdP Signing Key',
                    'username' => 'sso-admin@vanguardcloud.io',
                    'secret' => 'vg_prod_saml_9f8e7d6c5b4a3210',
                    'host_url' => 'https://sso.vanguardcloud.io/admin',
                    'notes' => 'Rotate annually in Q4; contact IT SecOps before rotation.',
                ],
                [
                    'title' => 'Webhook Staging Signing Secret',
                    'username' => 'webhook-svc',
                    'secret' => 'whsec_staging_acme_4c2a918b7e6d',
                    'host_url' => 'https://hooks.vanguardcloud.io/crm',
                    'notes' => 'Used for sandbox integration testing.',
                ],
                [
                    'title' => 'SFTP Billing Export Credentials',
                    'username' => 'acme_billing_sftp',
                    'secret' => 'Sftp!Vanguard#2026$Key',
                    'host_url' => 'sftp://sftp.vanguardcloud.io:22',
                    'notes' => 'Automated nightly invoice CSV drop.',
                ],
            ];

            foreach ($vaultSeeds as $seed) {
                $existing = CompanyVaultItem::withoutGlobalScopes()
                    ->where('org_id', $acme->id)
                    ->where('company_id', $company1->id)
                    ->where('title', $seed['title'])
                    ->first();

                if (! $existing) {
                    $item = new CompanyVaultItem([
                        'org_id' => $acme->id,
                        'company_id' => $company1->id,
                        'created_by' => $alex?->id,
                        'title' => $seed['title'],
                        'username' => $seed['username'],
                        'host_url' => $seed['host_url'],
                        'notes' => $seed['notes'],
                    ]);
                    $item->setSecret($seed['secret']);
                    $item->save();
                }
            }
        }

        TenantContext::clear();
    }
}

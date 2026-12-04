<?php

namespace Database\Seeders;

use App\Models\ClientPortal;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Organization;
use App\Support\TenantContext;
use Illuminate\Database\Seeder;

class ClientPortalSeeder extends Seeder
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

        if ($companies->isEmpty()) {
            return;
        }

        $contacts = Contact::withoutGlobalScopes()
            ->where('org_id', $acme->id)
            ->orderBy('id')
            ->get();

        $vanguard = $companies->firstWhere('name', 'Vanguard Cloud Systems') ?? $companies->get(0);
        $meridian = $companies->firstWhere('name', 'Meridian FinTech Group') ?? $companies->get(1) ?? $vanguard;
        $helios = $companies->firstWhere('name', 'Helios BioAnalytics') ?? $companies->get(2) ?? $vanguard;

        $vanguardContact = $contacts->firstWhere('company_id', $vanguard->id);
        $meridianContact = $contacts->firstWhere('company_id', $meridian->id);
        $heliosContact = $contacts->firstWhere('company_id', $helios->id);

        $portals = [
            [
                'token' => 'acme_vanguard_portal',
                'company_id' => $vanguard->id,
                'contact_id' => $vanguardContact?->id,
                'name' => 'Vanguard Cloud Systems — Executive Portal',
                'welcome_message' => 'Welcome to your dedicated Acme Corp hub. Track onboarding milestones, review commercial quotes and invoices, sign agreements, or open a support ticket with our delivery team.',
                'allow_ticket_creation' => true,
                'allow_quote_acceptance' => true,
                'active' => true,
                'views_count' => 14,
                'last_accessed_at' => now()->subHours(6),
            ],
            [
                'token' => 'acme_meridian_portal',
                'company_id' => $meridian->id,
                'contact_id' => $meridianContact?->id,
                'name' => 'Meridian FinTech Group — Deal & Billing Hub',
                'welcome_message' => 'Review your active multi-entity proposal, pending MSA e-signature, and account billing statements.',
                'allow_ticket_creation' => true,
                'allow_quote_acceptance' => true,
                'active' => true,
                'views_count' => 7,
                'last_accessed_at' => now()->subDays(2),
            ],
            [
                'token' => 'acme_helios_portal',
                'company_id' => $helios->id,
                'contact_id' => $heliosContact?->id,
                'name' => 'Helios BioAnalytics — Delivery & Compliance Hub',
                'welcome_message' => 'Follow HIPAA data mesh implementation milestones, review executed compliance agreements, and submit technical requests.',
                'allow_ticket_creation' => true,
                'allow_quote_acceptance' => false,
                'active' => true,
                'views_count' => 4,
                'last_accessed_at' => now()->subDays(4),
            ],
        ];

        foreach ($portals as $data) {
            ClientPortal::withoutGlobalScopes()->updateOrCreate(
                ['token' => $data['token']],
                array_merge($data, ['org_id' => $acme->id])
            );
        }

        TenantContext::clear();
    }
}

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('contacts', function (Blueprint $table) {
            $table->boolean('is_lead')->default(false)->after('org_id');
            $table->index(['org_id', 'is_lead']);
        });

        // Seed fresh standalone Leads (is_lead = true, not existing in Contacts) for existing organizations
        $orgs = DB::table('organizations')->get(['id']);
        $now = now();

        $sampleLeads = [
            [
                'name' => 'Aiden Thorne',
                'email' => 'aiden.thorne@novapulse.ai',
                'phone' => '+1 (415) 891-3301',
                'role_title' => 'VP of AI Engineering',
                'company_name' => 'NovaPulse AI Labs',
                'lead_status' => 'new',
                'lead_score' => 84,
                'source' => 'web_form',
                'estimated_value' => 75000.00,
                'tags' => json_encode(['ai-infra', 'inbound-demo']),
                'notes' => 'Submitted enterprise demo request for 150 seats and SSO integration.',
            ],
            [
                'name' => 'Camila Reyes',
                'email' => 'creyes@solarisenergy.io',
                'phone' => '+1 (512) 640-2190',
                'role_title' => 'Director of Grid Operations',
                'company_name' => 'Solaris Clean Energy',
                'lead_status' => 'qualified',
                'lead_score' => 91,
                'source' => 'outbound',
                'estimated_value' => 110000.00,
                'tags' => json_encode(['energy', 'enterprise']),
                'notes' => 'Budget confirmed for Q2 rollout; ready to convert to Company & Deal.',
            ],
            [
                'name' => 'Kenji Takahashi',
                'email' => 'kenji@kuroshiorobotics.jp',
                'phone' => '+81 3-5550-1920',
                'role_title' => 'Head of Digital Transformation',
                'company_name' => 'Kuroshio Robotics Corp',
                'lead_status' => 'contacted',
                'lead_score' => 77,
                'source' => 'linkedin',
                'estimated_value' => 62000.00,
                'tags' => json_encode(['apac', 'manufacturing']),
                'notes' => 'Had initial discovery call; evaluating multi-currency billing & client portal.',
            ],
            [
                'name' => 'Zara Al-Hashemi',
                'email' => 'zara@crescentventures.ae',
                'phone' => '+971 4 420 8810',
                'role_title' => 'Chief Operating Officer',
                'company_name' => 'Crescent Gulf Ventures',
                'lead_status' => 'qualified',
                'lead_score' => 89,
                'source' => 'referral',
                'estimated_value' => 95000.00,
                'tags' => json_encode(['mena', 'vip-referral']),
                'notes' => 'Referred by Codearena Technology; needs custom MSA contract & dedicated portal.',
            ],
            [
                'name' => 'Lucas Lindqvist',
                'email' => 'lucas@nordicfreight.se',
                'phone' => '+46 8 501 2400',
                'role_title' => 'VP of Supply Chain',
                'company_name' => 'Nordic Freight Systems',
                'lead_status' => 'new',
                'lead_score' => 68,
                'source' => 'web_form',
                'estimated_value' => 48000.00,
                'tags' => json_encode(['logistics', 'emea']),
                'notes' => 'Interested in automated quoting and project milestone tracking.',
            ],
            [
                'name' => 'Simone Beaumont',
                'email' => 's.beaumont@lumieremedical.fr',
                'phone' => '+33 1 42 68 55 00',
                'role_title' => 'Procurement Director',
                'company_name' => 'Lumiere Medical Devices',
                'lead_status' => 'contacted',
                'lead_score' => 74,
                'source' => 'partner',
                'estimated_value' => 54000.00,
                'tags' => json_encode(['medtech', 'gdpr-dpa']),
                'notes' => 'Requested GDPR Data Processing Addendum review before deal kickoff.',
            ],
        ];

        foreach ($orgs as $org) {
            $ownerId = DB::table('organization_user')
                ->where('org_id', $org->id)
                ->value('user_id');

            foreach ($sampleLeads as $lead) {
                $exists = DB::table('contacts')
                    ->where('org_id', $org->id)
                    ->where('email', $lead['email'])
                    ->exists();

                if (! $exists) {
                    DB::table('contacts')->insert([
                        'org_id' => $org->id,
                        'is_lead' => true,
                        'company_id' => null,
                        'company_name' => $lead['company_name'],
                        'owner_id' => $ownerId,
                        'name' => $lead['name'],
                        'email' => $lead['email'],
                        'phone' => $lead['phone'],
                        'role_title' => $lead['role_title'],
                        'lead_score' => $lead['lead_score'],
                        'lead_status' => $lead['lead_status'],
                        'source' => $lead['source'],
                        'estimated_value' => $lead['estimated_value'],
                        'tags' => $lead['tags'],
                        'notes' => $lead['notes'],
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);
                }
            }
        }
    }

    public function down(): void
    {
        Schema::table('contacts', function (Blueprint $table) {
            $table->dropIndex(['org_id', 'is_lead']);
            $table->dropColumn('is_lead');
        });
    }
};

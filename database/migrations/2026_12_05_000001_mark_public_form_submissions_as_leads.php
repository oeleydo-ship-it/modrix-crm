<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Website landing page and lead form submissions used to create contacts
 * without is_lead, so they never appeared on the Leads page. Mark those
 * submissions as leads. Converted leads (converted_at set) are left alone.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::table('contacts')
            ->where('is_lead', false)
            ->whereNull('converted_at')
            ->where(function ($q) {
                $q->where('source', 'web_form')
                    ->orWhere('notes', 'like', 'Submitted via Landing Page%')
                    ->orWhere('notes', 'like', 'Submitted Form "%" on Page%')
                    ->orWhere('notes', 'like', 'Subscribed via Newsletter Block%');
            })
            ->update([
                'is_lead' => true,
                'source' => DB::raw("COALESCE(source, 'web_form')"),
            ]);
    }

    public function down(): void
    {
        // Data fix only; nothing to roll back.
    }
};

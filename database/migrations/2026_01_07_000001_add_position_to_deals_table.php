<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('deals', function (Blueprint $table) {
            $table->unsignedInteger('position')->default(0)->after('notes');
            $table->index(['org_id', 'stage', 'position']);
        });

        // Backfill: sequential position within each org + stage, oldest first.
        $counters = [];
        $deals = DB::table('deals')->orderBy('org_id')->orderBy('stage')->orderBy('id')->get(['id', 'org_id', 'stage']);
        foreach ($deals as $deal) {
            $key = $deal->org_id.'|'.$deal->stage;
            $counters[$key] = ($counters[$key] ?? 0) + 1;
            DB::table('deals')->where('id', $deal->id)->update(['position' => $counters[$key]]);
        }
    }

    public function down(): void
    {
        Schema::table('deals', function (Blueprint $table) {
            $table->dropIndex(['org_id', 'stage', 'position']);
            $table->dropColumn('position');
        });
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('projects', function (Blueprint $table) {
            $table->string('number', 32)->nullable()->after('org_id');
            $table->unique(['org_id', 'number']);
        });

        // Backfill existing projects sequentially per organization
        $orgIds = DB::table('projects')
            ->select('org_id')
            ->distinct()
            ->pluck('org_id');

        foreach ($orgIds as $orgId) {
            $projects = DB::table('projects')
                ->where('org_id', $orgId)
                ->orderBy('id')
                ->get(['id', 'number']);

            $seq = 1;
            foreach ($projects as $project) {
                if (empty($project->number)) {
                    $number = 'PRJ-'.str_pad((string) $seq, 4, '0', STR_PAD_LEFT);
                    DB::table('projects')
                        ->where('id', $project->id)
                        ->update(['number' => $number]);
                }
                $seq++;
            }
        }
    }

    public function down(): void
    {
        Schema::table('projects', function (Blueprint $table) {
            $table->dropUnique(['org_id', 'number']);
            $table->dropColumn('number');
        });
    }
};

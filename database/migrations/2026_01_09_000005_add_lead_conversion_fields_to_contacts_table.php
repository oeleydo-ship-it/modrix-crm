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
            $table->string('company_name')->nullable()->after('company_id');
            $table->string('source', 60)->default('manual')->after('lead_status');
            $table->decimal('estimated_value', 14, 2)->nullable()->after('source');
            $table->timestamp('converted_at')->nullable()->after('last_contacted_at');
        });

        // Backfill converted_at for existing contacts already marked as 'customer'
        DB::table('contacts')
            ->where('lead_status', 'customer')
            ->whereNull('converted_at')
            ->update(['converted_at' => now()]);
    }

    public function down(): void
    {
        Schema::table('contacts', function (Blueprint $table) {
            $table->dropColumn([
                'company_name',
                'source',
                'estimated_value',
                'converted_at',
            ]);
        });
    }
};

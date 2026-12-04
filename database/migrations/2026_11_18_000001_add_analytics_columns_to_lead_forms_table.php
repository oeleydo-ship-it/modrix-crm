<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('lead_forms', function (Blueprint $table) {
            if (! Schema::hasColumn('lead_forms', 'views_count')) {
                $table->unsignedInteger('views_count')->default(0)->after('submissions_count');
            }
            if (! Schema::hasColumn('lead_forms', 'last_submitted_at')) {
                $table->timestamp('last_submitted_at')->nullable()->after('views_count');
            }
        });
    }

    public function down(): void
    {
        Schema::table('lead_forms', function (Blueprint $table) {
            $table->dropColumn(['views_count', 'last_submitted_at']);
        });
    }
};

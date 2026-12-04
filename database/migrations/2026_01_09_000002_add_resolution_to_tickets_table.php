<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tickets', function (Blueprint $table) {
            if (! Schema::hasColumn('tickets', 'resolution')) {
                $table->text('resolution')->nullable()->after('description');
            }
            if (! Schema::hasColumn('tickets', 'resolved_by')) {
                $table->foreignId('resolved_by')
                    ->nullable()
                    ->after('resolved_at')
                    ->constrained('users')
                    ->nullOnDelete();
            }
        });
    }

    public function down(): void
    {
        Schema::table('tickets', function (Blueprint $table) {
            if (Schema::hasColumn('tickets', 'resolved_by')) {
                $table->dropConstrainedForeignId('resolved_by');
            }
            if (Schema::hasColumn('tickets', 'resolution')) {
                $table->dropColumn('resolution');
            }
        });
    }
};

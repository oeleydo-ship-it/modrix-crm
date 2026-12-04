<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('tasks') && ! Schema::hasColumn('tasks', 'contact_id')) {
            Schema::table('tasks', function (Blueprint $table) {
                $table->foreignId('contact_id')
                    ->nullable()
                    ->after('project_id')
                    ->constrained('contacts')
                    ->nullOnDelete();

                $table->index(['org_id', 'contact_id']);
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('tasks') && Schema::hasColumn('tasks', 'contact_id')) {
            Schema::table('tasks', function (Blueprint $table) {
                $table->dropIndex(['org_id', 'contact_id']);
                $table->dropConstrainedForeignId('contact_id');
            });
        }
    }
};

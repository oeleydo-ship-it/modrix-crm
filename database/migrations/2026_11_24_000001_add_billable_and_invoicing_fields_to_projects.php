<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('tasks')) {
            Schema::table('tasks', function (Blueprint $table) {
                if (! Schema::hasColumn('tasks', 'is_billable')) {
                    $table->boolean('is_billable')->default(true)->after('logged_hours');
                }
                if (! Schema::hasColumn('tasks', 'hourly_rate')) {
                    $table->decimal('hourly_rate', 12, 2)->nullable()->after('is_billable');
                }
                if (! Schema::hasColumn('tasks', 'fixed_amount')) {
                    $table->decimal('fixed_amount', 12, 2)->nullable()->after('hourly_rate');
                }
                if (! Schema::hasColumn('tasks', 'invoice_id')) {
                    $table->foreignId('invoice_id')->nullable()->after('fixed_amount')->constrained('invoices')->nullOnDelete();
                }
            });
        }

        if (Schema::hasTable('time_entries')) {
            Schema::table('time_entries', function (Blueprint $table) {
                if (! Schema::hasColumn('time_entries', 'is_billable')) {
                    $table->boolean('is_billable')->default(true)->after('hours');
                }
                if (! Schema::hasColumn('time_entries', 'hourly_rate')) {
                    $table->decimal('hourly_rate', 12, 2)->nullable()->after('is_billable');
                }
            });
        }

        if (Schema::hasTable('milestones')) {
            Schema::table('milestones', function (Blueprint $table) {
                if (! Schema::hasColumn('milestones', 'amount')) {
                    $table->decimal('amount', 12, 2)->nullable()->after('completed');
                }
                if (! Schema::hasColumn('milestones', 'invoice_id')) {
                    $table->foreignId('invoice_id')->nullable()->after('amount')->constrained('invoices')->nullOnDelete();
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('tasks')) {
            Schema::table('tasks', function (Blueprint $table) {
                if (Schema::hasColumn('tasks', 'invoice_id')) {
                    $table->dropConstrainedForeignId('invoice_id');
                }
                foreach (['fixed_amount', 'hourly_rate', 'is_billable'] as $col) {
                    if (Schema::hasColumn('tasks', $col)) {
                        $table->dropColumn($col);
                    }
                }
            });
        }

        if (Schema::hasTable('time_entries')) {
            Schema::table('time_entries', function (Blueprint $table) {
                foreach (['hourly_rate', 'is_billable'] as $col) {
                    if (Schema::hasColumn('time_entries', $col)) {
                        $table->dropColumn($col);
                    }
                }
            });
        }

        if (Schema::hasTable('milestones')) {
            Schema::table('milestones', function (Blueprint $table) {
                if (Schema::hasColumn('milestones', 'invoice_id')) {
                    $table->dropConstrainedForeignId('invoice_id');
                }
                if (Schema::hasColumn('milestones', 'amount')) {
                    $table->dropColumn('amount');
                }
            });
        }
    }
};

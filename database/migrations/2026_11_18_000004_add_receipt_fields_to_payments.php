<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('payments', function (Blueprint $table): void {
            if (! Schema::hasColumn('payments', 'receipt_number')) {
                $table->string('receipt_number', 32)->nullable()->after('reference');
            }
            if (! Schema::hasColumn('payments', 'receipt_sent_at')) {
                $table->timestamp('receipt_sent_at')->nullable()->after('status');
            }
        });
    }

    public function down(): void
    {
        Schema::table('payments', function (Blueprint $table): void {
            $cols = array_values(array_filter([
                Schema::hasColumn('payments', 'receipt_number') ? 'receipt_number' : null,
                Schema::hasColumn('payments', 'receipt_sent_at') ? 'receipt_sent_at' : null,
            ]));
            if ($cols !== []) {
                $table->dropColumn($cols);
            }
        });
    }
};

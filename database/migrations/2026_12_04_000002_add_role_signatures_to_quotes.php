<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('quotes', function (Blueprint $table) {
            if (! Schema::hasColumn('quotes', 'prepared_sign_token')) {
                $table->string('prepared_sign_token', 64)->nullable()->unique()->after('signature_data');
            }
            if (! Schema::hasColumn('quotes', 'prepared_signed_at')) {
                $table->timestamp('prepared_signed_at')->nullable()->after('prepared_sign_token');
            }
            if (! Schema::hasColumn('quotes', 'prepared_signed_by_name')) {
                $table->string('prepared_signed_by_name')->nullable()->after('prepared_signed_at');
            }
            if (! Schema::hasColumn('quotes', 'prepared_signed_by_email')) {
                $table->string('prepared_signed_by_email')->nullable()->after('prepared_signed_by_name');
            }
            if (! Schema::hasColumn('quotes', 'prepared_signed_ip')) {
                $table->string('prepared_signed_ip', 64)->nullable()->after('prepared_signed_by_email');
            }
            if (! Schema::hasColumn('quotes', 'prepared_signature_data')) {
                $table->longText('prepared_signature_data')->nullable()->after('prepared_signed_ip');
            }

            if (! Schema::hasColumn('quotes', 'finance_sign_token')) {
                $table->string('finance_sign_token', 64)->nullable()->unique()->after('prepared_signature_data');
            }
            if (! Schema::hasColumn('quotes', 'finance_signed_at')) {
                $table->timestamp('finance_signed_at')->nullable()->after('finance_sign_token');
            }
            if (! Schema::hasColumn('quotes', 'finance_signed_by_name')) {
                $table->string('finance_signed_by_name')->nullable()->after('finance_signed_at');
            }
            if (! Schema::hasColumn('quotes', 'finance_signed_by_email')) {
                $table->string('finance_signed_by_email')->nullable()->after('finance_signed_by_name');
            }
            if (! Schema::hasColumn('quotes', 'finance_signed_ip')) {
                $table->string('finance_signed_ip', 64)->nullable()->after('finance_signed_by_email');
            }
            if (! Schema::hasColumn('quotes', 'finance_signature_data')) {
                $table->longText('finance_signature_data')->nullable()->after('finance_signed_ip');
            }
        });
    }

    public function down(): void
    {
        Schema::table('quotes', function (Blueprint $table) {
            foreach ([
                'prepared_sign_token',
                'prepared_signed_at',
                'prepared_signed_by_name',
                'prepared_signed_by_email',
                'prepared_signed_ip',
                'prepared_signature_data',
                'finance_sign_token',
                'finance_signed_at',
                'finance_signed_by_name',
                'finance_signed_by_email',
                'finance_signed_ip',
                'finance_signature_data',
            ] as $col) {
                if (Schema::hasColumn('quotes', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('workspace_payment_gateways', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->string('provider', 32); // stripe|paypal|razorpay|square|paddle|manual
            $table->string('display_name');
            $table->string('mode', 16)->default('sandbox'); // sandbox|live
            $table->boolean('is_enabled')->default(true);
            $table->boolean('is_default')->default(false);
            $table->longText('credentials')->nullable(); // encrypted JSON
            $table->json('supported_currencies')->nullable();
            $table->timestamp('last_tested_at')->nullable();
            $table->string('last_test_status', 32)->nullable();
            $table->string('last_test_message')->nullable();
            $table->timestamps();

            $table->index(['org_id', 'is_enabled']);
            $table->index(['org_id', 'provider']);
        });

        Schema::table('invoices', function (Blueprint $table) {
            if (! Schema::hasColumn('invoices', 'payment_token')) {
                $table->string('payment_token', 64)->nullable()->unique()->after('number');
            }
        });

        Schema::table('payments', function (Blueprint $table) {
            if (! Schema::hasColumn('payments', 'workspace_payment_gateway_id')) {
                $table->foreignId('workspace_payment_gateway_id')
                    ->nullable()
                    ->after('invoice_id')
                    ->constrained('workspace_payment_gateways')
                    ->nullOnDelete();
            }
            if (! Schema::hasColumn('payments', 'provider')) {
                $table->string('provider', 32)->nullable()->after('method');
            }
            if (! Schema::hasColumn('payments', 'gateway_transaction_id')) {
                $table->string('gateway_transaction_id')->nullable()->after('reference');
            }
            if (! Schema::hasColumn('payments', 'status')) {
                $table->string('status', 32)->default('completed')->after('gateway_transaction_id');
            }
            if (! Schema::hasColumn('payments', 'metadata')) {
                $table->json('metadata')->nullable()->after('status');
            }
        });

        Schema::create('invoice_payment_sessions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('invoice_id')->constrained('invoices')->cascadeOnDelete();
            $table->foreignId('workspace_payment_gateway_id')
                ->constrained('workspace_payment_gateways')
                ->cascadeOnDelete();
            $table->string('provider', 32);
            $table->string('session_reference', 64)->unique();
            $table->string('external_id')->nullable();
            $table->decimal('amount', 14, 2);
            $table->string('currency', 3)->default('USD');
            $table->string('status', 32)->default('pending'); // pending|completed|cancelled|failed
            $table->text('checkout_url')->nullable();
            $table->json('metadata')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();

            $table->index(['org_id', 'invoice_id']);
            $table->index(['external_id', 'provider']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('invoice_payment_sessions');

        Schema::table('payments', function (Blueprint $table) {
            if (Schema::hasColumn('payments', 'workspace_payment_gateway_id')) {
                $table->dropConstrainedForeignId('workspace_payment_gateway_id');
            }
            foreach (['provider', 'gateway_transaction_id', 'status', 'metadata'] as $col) {
                if (Schema::hasColumn('payments', $col)) {
                    $table->dropColumn($col);
                }
            }
        });

        Schema::table('invoices', function (Blueprint $table) {
            if (Schema::hasColumn('invoices', 'payment_token')) {
                $table->dropUnique(['payment_token']);
                $table->dropColumn('payment_token');
            }
        });

        Schema::dropIfExists('workspace_payment_gateways');
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('quotes', function (Blueprint $table): void {
            if (! Schema::hasColumn('quotes', 'title')) {
                $table->string('title', 255)->nullable()->after('number');
            }
            if (! Schema::hasColumn('quotes', 'requested_payment_methods')) {
                $table->json('requested_payment_methods')->nullable()->after('notes');
            }
            if (! Schema::hasColumn('quotes', 'preferred_payment_method')) {
                $table->string('preferred_payment_method', 60)->nullable()->after('requested_payment_methods');
            }
            if (! Schema::hasColumn('quotes', 'payment_gateway_id')) {
                $table->foreignId('payment_gateway_id')
                    ->nullable()
                    ->after('preferred_payment_method')
                    ->constrained('workspace_payment_gateways')
                    ->nullOnDelete();
            }
            if (! Schema::hasColumn('quotes', 'payment_instructions')) {
                $table->text('payment_instructions')->nullable()->after('payment_gateway_id');
            }
            if (! Schema::hasColumn('quotes', 'terms_conditions')) {
                $table->text('terms_conditions')->nullable()->after('payment_instructions');
            }
            if (! Schema::hasColumn('quotes', 'po_number')) {
                $table->string('po_number', 80)->nullable()->after('terms_conditions');
            }
            if (! Schema::hasColumn('quotes', 'reference')) {
                $table->string('reference', 120)->nullable()->after('po_number');
            }
        });

        Schema::table('invoices', function (Blueprint $table): void {
            if (! Schema::hasColumn('invoices', 'title')) {
                $table->string('title', 255)->nullable()->after('number');
            }
            if (! Schema::hasColumn('invoices', 'requested_payment_methods')) {
                $table->json('requested_payment_methods')->nullable()->after('notes');
            }
            if (! Schema::hasColumn('invoices', 'preferred_payment_method')) {
                $table->string('preferred_payment_method', 60)->nullable()->after('requested_payment_methods');
            }
            if (! Schema::hasColumn('invoices', 'payment_gateway_id')) {
                $table->foreignId('payment_gateway_id')
                    ->nullable()
                    ->after('preferred_payment_method')
                    ->constrained('workspace_payment_gateways')
                    ->nullOnDelete();
            }
            if (! Schema::hasColumn('invoices', 'payment_instructions')) {
                $table->text('payment_instructions')->nullable()->after('payment_gateway_id');
            }
            if (! Schema::hasColumn('invoices', 'terms_conditions')) {
                $table->text('terms_conditions')->nullable()->after('payment_instructions');
            }
            if (! Schema::hasColumn('invoices', 'po_number')) {
                $table->string('po_number', 80)->nullable()->after('terms_conditions');
            }
            if (! Schema::hasColumn('invoices', 'reference')) {
                $table->string('reference', 120)->nullable()->after('po_number');
            }
            if (! Schema::hasColumn('invoices', 'reminder_sent_at')) {
                $table->timestamp('reminder_sent_at')->nullable()->after('reference');
            }
            if (! Schema::hasColumn('invoices', 'reminder_count')) {
                $table->unsignedInteger('reminder_count')->default(0)->after('reminder_sent_at');
            }
        });
    }

    public function down(): void
    {
        Schema::table('quotes', function (Blueprint $table): void {
            if (Schema::hasColumn('quotes', 'payment_gateway_id')) {
                $table->dropConstrainedForeignId('payment_gateway_id');
            }

            $cols = array_values(array_filter([
                Schema::hasColumn('quotes', 'title') ? 'title' : null,
                Schema::hasColumn('quotes', 'requested_payment_methods') ? 'requested_payment_methods' : null,
                Schema::hasColumn('quotes', 'preferred_payment_method') ? 'preferred_payment_method' : null,
                Schema::hasColumn('quotes', 'payment_instructions') ? 'payment_instructions' : null,
                Schema::hasColumn('quotes', 'terms_conditions') ? 'terms_conditions' : null,
                Schema::hasColumn('quotes', 'po_number') ? 'po_number' : null,
                Schema::hasColumn('quotes', 'reference') ? 'reference' : null,
            ]));

            if ($cols !== []) {
                $table->dropColumn($cols);
            }
        });

        Schema::table('invoices', function (Blueprint $table): void {
            if (Schema::hasColumn('invoices', 'payment_gateway_id')) {
                $table->dropConstrainedForeignId('payment_gateway_id');
            }

            $cols = array_values(array_filter([
                Schema::hasColumn('invoices', 'title') ? 'title' : null,
                Schema::hasColumn('invoices', 'requested_payment_methods') ? 'requested_payment_methods' : null,
                Schema::hasColumn('invoices', 'preferred_payment_method') ? 'preferred_payment_method' : null,
                Schema::hasColumn('invoices', 'payment_instructions') ? 'payment_instructions' : null,
                Schema::hasColumn('invoices', 'terms_conditions') ? 'terms_conditions' : null,
                Schema::hasColumn('invoices', 'po_number') ? 'po_number' : null,
                Schema::hasColumn('invoices', 'reference') ? 'reference' : null,
                Schema::hasColumn('invoices', 'reminder_sent_at') ? 'reminder_sent_at' : null,
                Schema::hasColumn('invoices', 'reminder_count') ? 'reminder_count' : null,
            ]));

            if ($cols !== []) {
                $table->dropColumn($cols);
            }
        });
    }
};

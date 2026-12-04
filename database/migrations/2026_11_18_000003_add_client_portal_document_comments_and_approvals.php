<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('invoices', function (Blueprint $table): void {
            if (! Schema::hasColumn('invoices', 'client_status')) {
                $table->string('client_status', 24)->default('pending')->after('status');
            }
            if (! Schema::hasColumn('invoices', 'client_responded_at')) {
                $table->timestamp('client_responded_at')->nullable()->after('client_status');
            }
            if (! Schema::hasColumn('invoices', 'client_responded_by')) {
                $table->string('client_responded_by', 150)->nullable()->after('client_responded_at');
            }
        });

        if (! Schema::hasTable('portal_comments')) {
            Schema::create('portal_comments', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
                $table->foreignId('client_portal_id')->nullable()->constrained('client_portals')->nullOnDelete();
                $table->foreignId('contact_id')->nullable()->constrained('contacts')->nullOnDelete();
                $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
                $table->string('commentable_type', 40);
                $table->unsignedBigInteger('commentable_id');
                $table->string('author_name', 150);
                $table->string('author_type', 20)->default('client');
                $table->text('body');
                $table->timestamps();

                $table->index(['org_id', 'commentable_type', 'commentable_id'], 'portal_comments_lookup_idx');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('portal_comments');

        Schema::table('invoices', function (Blueprint $table): void {
            $cols = array_values(array_filter([
                Schema::hasColumn('invoices', 'client_status') ? 'client_status' : null,
                Schema::hasColumn('invoices', 'client_responded_at') ? 'client_responded_at' : null,
                Schema::hasColumn('invoices', 'client_responded_by') ? 'client_responded_by' : null,
            ]));
            if ($cols !== []) {
                $table->dropColumn($cols);
            }
        });
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ad_websites', function (Blueprint $table) {
            $table->foreignId('default_owner_id')->nullable()->after('default_contact_list_id')->constrained('users')->nullOnDelete();
            $table->boolean('auto_create_deal')->default(false)->after('default_owner_id');
            $table->decimal('default_deal_value', 12, 2)->default(0)->after('auto_create_deal');
        });

        Schema::create('ad_audience_syncs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('contact_list_id')->constrained('contact_lists')->cascadeOnDelete();
            $table->foreignId('ad_account_id')->constrained('ad_accounts')->cascadeOnDelete();
            $table->string('platform', 30);
            $table->string('audience_name');
            $table->string('external_audience_id', 120)->nullable();
            $table->unsignedInteger('matched_count')->default(0);
            $table->string('status', 30)->default('synced');
            $table->text('last_error')->nullable();
            $table->timestamp('synced_at')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['org_id', 'platform']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ad_audience_syncs');

        Schema::table('ad_websites', function (Blueprint $table) {
            $table->dropConstrainedForeignId('default_owner_id');
            $table->dropColumn(['auto_create_deal', 'default_deal_value']);
        });
    }
};

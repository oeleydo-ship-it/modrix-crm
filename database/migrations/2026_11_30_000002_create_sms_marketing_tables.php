<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('sms_campaigns')) {
            Schema::create('sms_campaigns', function (Blueprint $table) {
                $table->id();
                $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
                $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
                $table->string('name');
                $table->text('message');
                $table->string('audience_type')->default('all_contacts'); // all_contacts|all_leads|contact_list
                $table->foreignId('contact_list_id')->nullable()->constrained('contact_lists')->nullOnDelete();
                $table->string('status')->default('draft'); // draft|sending|sent|failed
                $table->unsignedInteger('total_recipients')->default(0);
                $table->unsignedInteger('sent_count')->default(0);
                $table->unsignedInteger('failed_count')->default(0);
                $table->timestamp('sent_at')->nullable();
                $table->timestamps();

                $table->index(['org_id', 'status']);
            });
        }

        if (! Schema::hasTable('sms_logs')) {
            Schema::create('sms_logs', function (Blueprint $table) {
                $table->id();
                $table->foreignId('org_id')->nullable()->constrained('organizations')->cascadeOnDelete();
                $table->foreignId('sms_campaign_id')->nullable()->constrained('sms_campaigns')->nullOnDelete();
                $table->foreignId('contact_id')->nullable()->constrained('contacts')->nullOnDelete();
                $table->foreignId('sent_by')->nullable()->constrained('users')->nullOnDelete();
                $table->string('to_phone', 64);
                $table->string('from_phone', 64)->nullable();
                $table->text('message');
                $table->string('provider', 40)->default('log');
                $table->string('provider_message_id')->nullable();
                $table->string('status', 32)->default('sent'); // sent|failed
                $table->text('error_message')->nullable();
                $table->timestamp('sent_at')->nullable();
                $table->timestamps();

                $table->index(['org_id', 'created_at']);
                $table->index(['org_id', 'sms_campaign_id']);
                $table->index(['org_id', 'contact_id']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('sms_logs');
        Schema::dropIfExists('sms_campaigns');
    }
};

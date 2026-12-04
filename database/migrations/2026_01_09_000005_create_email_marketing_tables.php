<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('contacts', function (Blueprint $table) {
            if (! Schema::hasColumn('contacts', 'email_unsubscribed')) {
                $table->boolean('email_unsubscribed')->default(false)->after('portal_last_login_at');
            }
            if (! Schema::hasColumn('contacts', 'email_unsubscribed_at')) {
                $table->timestamp('email_unsubscribed_at')->nullable()->after('email_unsubscribed');
            }
        });

        Schema::create('contact_lists', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->string('name');
            $table->string('slug');
            $table->text('description')->nullable();
            $table->string('color', 20)->default('#6366f1');
            $table->string('audience_type', 24)->default('all'); // all|contacts|leads
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->unique(['org_id', 'slug']);
            $table->index(['org_id', 'audience_type']);
        });

        Schema::create('contact_list_members', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('contact_list_id')->constrained('contact_lists')->cascadeOnDelete();
            $table->foreignId('contact_id')->constrained('contacts')->cascadeOnDelete();
            $table->boolean('subscribed')->default(true);
            $table->timestamp('added_at')->nullable();
            $table->timestamps();

            $table->unique(['contact_list_id', 'contact_id']);
            $table->index(['org_id', 'contact_id']);
        });

        Schema::create('email_campaigns', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->string('name');
            $table->string('subject');
            $table->string('preview_text')->nullable();
            $table->longText('body');
            $table->string('from_name')->nullable();
            $table->string('reply_to')->nullable();
            $table->foreignId('email_template_id')->nullable()->constrained('email_templates')->nullOnDelete();
            $table->foreignId('contact_list_id')->nullable()->constrained('contact_lists')->nullOnDelete();
            $table->foreignId('segment_id')->nullable()->constrained('segments')->nullOnDelete();
            $table->string('audience_filter', 32)->default('list'); // list|segment|all_contacts|all_leads|all_contacts_and_leads|manual
            $table->string('status', 24)->default('draft'); // draft|scheduled|sending|sent|failed
            $table->timestamp('scheduled_at')->nullable();
            $table->timestamp('sent_at')->nullable();
            $table->unsignedInteger('total_recipients')->default(0);
            $table->unsignedInteger('sent_count')->default(0);
            $table->unsignedInteger('failed_count')->default(0);
            $table->unsignedInteger('opened_count')->default(0);
            $table->unsignedInteger('clicked_count')->default(0);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['org_id', 'status']);
        });

        Schema::create('email_campaign_recipients', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('email_campaign_id')->constrained('email_campaigns')->cascadeOnDelete();
            $table->foreignId('contact_id')->nullable()->constrained('contacts')->nullOnDelete();
            $table->string('recipient_email');
            $table->string('recipient_name')->nullable();
            $table->string('recipient_type', 16)->default('contact'); // contact|lead
            $table->string('tracking_token', 64)->unique();
            $table->string('status', 24)->default('pending'); // pending|sent|failed|unsubscribed
            $table->text('error_message')->nullable();
            $table->timestamp('sent_at')->nullable();
            $table->timestamp('opened_at')->nullable();
            $table->timestamp('clicked_at')->nullable();
            $table->timestamps();

            $table->index(['email_campaign_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('email_campaign_recipients');
        Schema::dropIfExists('email_campaigns');
        Schema::dropIfExists('contact_list_members');
        Schema::dropIfExists('contact_lists');

        Schema::table('contacts', function (Blueprint $table) {
            if (Schema::hasColumn('contacts', 'email_unsubscribed_at')) {
                $table->dropColumn('email_unsubscribed_at');
            }
            if (Schema::hasColumn('contacts', 'email_unsubscribed')) {
                $table->dropColumn('email_unsubscribed');
            }
        });
    }
};

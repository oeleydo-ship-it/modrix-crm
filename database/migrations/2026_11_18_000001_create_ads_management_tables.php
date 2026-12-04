<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ad_websites', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->string('name');
            $table->string('domain');
            $table->string('website_url');
            $table->string('tracking_key', 80)->unique();
            $table->string('verification_token', 80);
            $table->boolean('is_verified')->default(false);
            $table->timestamp('verified_at')->nullable();
            $table->string('meta_pixel_id', 80)->nullable();
            $table->boolean('meta_capi_enabled')->default(false);
            $table->string('meta_test_event_code', 80)->nullable();
            $table->string('google_tag_id', 80)->nullable();
            $table->string('google_conversion_label', 120)->nullable();
            $table->boolean('auto_capture_leads')->default(true);
            $table->string('default_lead_status', 40)->default('new');
            $table->foreignId('default_contact_list_id')->nullable()->constrained('contact_lists')->nullOnDelete();
            $table->string('status', 30)->default('active');
            $table->unsignedInteger('events_count')->default(0);
            $table->unsignedInteger('leads_captured')->default(0);
            $table->timestamp('last_event_at')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['org_id', 'status']);
            $table->index(['org_id', 'domain']);
        });

        Schema::create('ad_accounts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('ad_website_id')->nullable()->constrained('ad_websites')->nullOnDelete();
            $table->string('platform', 30); // meta | google
            $table->string('connection_mode', 30)->default('superadmin'); // superadmin | custom
            $table->string('name');
            $table->string('external_account_id', 120);
            $table->string('currency', 10)->default('USD');
            $table->string('timezone', 60)->default('UTC');
            $table->string('pixel_or_tag_id', 100)->nullable();
            $table->text('access_token_encrypted')->nullable();
            $table->text('refresh_token_encrypted')->nullable();
            $table->string('status', 30)->default('connected');
            $table->timestamp('last_synced_at')->nullable();
            $table->text('last_error')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['org_id', 'platform']);
        });

        Schema::create('ad_campaigns', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('ad_account_id')->nullable()->constrained('ad_accounts')->nullOnDelete();
            $table->foreignId('ad_website_id')->nullable()->constrained('ad_websites')->nullOnDelete();
            $table->string('platform', 30); // meta | google
            $table->string('external_campaign_id', 120)->nullable();
            $table->string('name');
            $table->string('objective', 40)->default('leads'); // leads | traffic | conversions | awareness | sales
            $table->string('status', 30)->default('draft'); // draft | active | paused | completed | archived
            $table->string('budget_type', 20)->default('daily'); // daily | lifetime
            $table->decimal('budget_amount', 12, 2)->default(0);
            $table->string('currency', 10)->default('USD');
            $table->string('target_url')->nullable();
            $table->string('utm_source', 120)->nullable();
            $table->string('utm_medium', 120)->nullable();
            $table->string('utm_campaign', 150)->nullable();
            $table->string('utm_content', 150)->nullable();
            $table->string('ad_headline')->nullable();
            $table->text('ad_primary_text')->nullable();
            $table->string('call_to_action', 60)->nullable();
            $table->json('targeting_summary')->nullable();
            $table->date('start_date')->nullable();
            $table->date('end_date')->nullable();
            $table->unsignedBigInteger('impressions')->default(0);
            $table->unsignedBigInteger('clicks')->default(0);
            $table->decimal('spend', 12, 2)->default(0);
            $table->unsignedInteger('conversions')->default(0);
            $table->unsignedInteger('leads_count')->default(0);
            $table->decimal('revenue_attributed', 12, 2)->default(0);
            $table->timestamp('last_synced_at')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['org_id', 'platform', 'status']);
            $table->index(['org_id', 'utm_campaign']);
        });

        Schema::create('ad_conversion_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('ad_website_id')->nullable()->constrained('ad_websites')->nullOnDelete();
            $table->foreignId('ad_campaign_id')->nullable()->constrained('ad_campaigns')->nullOnDelete();
            $table->foreignId('contact_id')->nullable()->constrained('contacts')->nullOnDelete();
            $table->foreignId('deal_id')->nullable()->constrained('deals')->nullOnDelete();
            $table->string('platform', 30)->default('website'); // meta | google | website
            $table->string('event_name', 80); // PageView | Lead | Purchase | ViewContent | CompleteRegistration | Custom
            $table->string('external_event_id', 120)->nullable();
            $table->string('utm_source', 120)->nullable();
            $table->string('utm_medium', 120)->nullable();
            $table->string('utm_campaign', 150)->nullable();
            $table->string('gclid', 180)->nullable();
            $table->string('fbclid', 180)->nullable();
            $table->string('page_url', 500)->nullable();
            $table->string('referrer_url', 500)->nullable();
            $table->decimal('conversion_value', 12, 2)->default(0);
            $table->string('currency', 10)->default('USD');
            $table->json('payload')->nullable();
            $table->boolean('capi_forwarded')->default(false);
            $table->boolean('google_ec_forwarded')->default(false);
            $table->timestamp('occurred_at')->nullable();
            $table->timestamps();

            $table->index(['org_id', 'event_name']);
            $table->index(['org_id', 'occurred_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ad_conversion_events');
        Schema::dropIfExists('ad_campaigns');
        Schema::dropIfExists('ad_accounts');
        Schema::dropIfExists('ad_websites');
    }
};

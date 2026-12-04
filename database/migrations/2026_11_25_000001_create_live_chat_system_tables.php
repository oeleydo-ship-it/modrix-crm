<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('chat_departments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->string('name', 120);
            $table->string('slug', 140);
            $table->text('description')->nullable();
            $table->string('routing_mode', 32)->default('round_robin'); // round_robin|least_busy|availability|manual
            $table->boolean('allow_offline_assignment')->default(false);
            $table->boolean('is_default')->default(false);
            $table->boolean('is_active')->default(true);
            $table->json('business_hours')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['org_id', 'is_active']);
            $table->index(['org_id', 'slug']);
        });

        Schema::create('chat_agent_departments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('department_id')->constrained('chat_departments')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('role', 24)->default('agent'); // agent|supervisor
            $table->timestamps();

            $table->unique(['department_id', 'user_id']);
            $table->index(['org_id', 'user_id']);
        });

        Schema::create('chat_agent_presence', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('status', 24)->default('online'); // online|away|offline
            $table->unsignedInteger('max_concurrent_chats')->default(5);
            $table->unsignedInteger('active_chats_count')->default(0);
            $table->boolean('auto_accept')->default(true);
            $table->json('working_hours')->nullable();
            $table->json('notification_prefs')->nullable();
            $table->json('permissions')->nullable();
            $table->timestamp('last_seen_at')->nullable();
            $table->timestamp('last_assigned_at')->nullable();
            $table->timestamps();

            $table->unique(['org_id', 'user_id']);
            $table->index(['org_id', 'status']);
        });

        Schema::create('chat_websites', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->string('name', 160);
            $table->string('url', 255);
            $table->string('domain', 190);
            $table->json('allowed_domains')->nullable();
            $table->text('description')->nullable();
            $table->string('widget_name', 160)->nullable();
            $table->string('public_key', 64)->unique();
            $table->string('verification_token', 80);
            $table->boolean('is_verified')->default(false);
            $table->timestamp('verified_at')->nullable();
            $table->string('installation_status', 32)->default('not_installed'); // not_installed|installed|active
            $table->timestamp('last_ping_at')->nullable();
            $table->string('status', 24)->default('active'); // active|disabled
            $table->foreignId('default_department_id')->nullable()->constrained('chat_departments')->nullOnDelete();
            $table->string('assigned_team', 120)->nullable();
            $table->string('default_language', 12)->default('en');
            $table->string('timezone', 64)->default('UTC');
            $table->text('welcome_message')->nullable();
            $table->text('offline_message')->nullable();
            $table->string('routing_mode', 32)->default('round_robin'); // round_robin|least_busy|department|manual
            $table->boolean('allow_offline_assignment')->default(false);
            $table->boolean('ai_enabled')->default(false);
            $table->string('ai_bot_name', 100)->default('Modrix AI Assistant');
            $table->text('ai_system_prompt')->nullable();
            $table->json('ai_handover_keywords')->nullable();
            $table->boolean('csat_enabled')->default(true);
            $table->boolean('require_consent')->default(false);
            $table->string('consent_text', 500)->nullable();
            $table->boolean('track_ip')->default(true);
            $table->boolean('track_page_views')->default(true);
            $table->unsignedInteger('retention_days')->default(365);
            $table->timestamps();
            $table->softDeletes();

            $table->index(['org_id', 'status']);
            $table->index(['org_id', 'domain']);
        });

        Schema::create('chat_widget_settings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('website_id')->unique()->constrained('chat_websites')->cascadeOnDelete();
            $table->string('primary_color', 24)->default('#008060');
            $table->string('secondary_color', 24)->default('#0F172A');
            $table->string('launcher_icon', 32)->default('chat'); // chat|message|support|sparkles
            $table->string('logo_url', 500)->nullable();
            $table->string('widget_title', 140)->default('Live Support');
            $table->string('welcome_message', 500)->default('Hello! Welcome to our website. How can we help you today?');
            $table->string('returning_message', 500)->default('Welcome back! Would you like assistance with anything?');
            $table->string('waiting_message', 500)->default('Thank you for contacting us. An available agent will be with you shortly.');
            $table->string('offline_greeting', 500)->default('Our team is currently offline. Leave us a message and we will get back to you.');
            $table->string('resolved_message', 500)->default('Thank you for contacting us. Is there anything else we can help you with?');
            $table->string('agent_avatar_url', 500)->nullable();
            $table->string('position', 24)->default('bottom_right'); // bottom_right|bottom_left
            $table->unsignedInteger('width')->default(380);
            $table->unsignedInteger('height')->default(580);
            $table->unsignedInteger('border_radius')->default(16);
            $table->string('font_family', 120)->default('Inter, system-ui, sans-serif');
            $table->unsignedInteger('launcher_size')->default(56);
            $table->boolean('show_on_desktop')->default(true);
            $table->boolean('show_on_mobile')->default(true);
            $table->boolean('prechat_enabled')->default(false);
            $table->json('prechat_fields')->nullable();
            $table->boolean('offline_form_enabled')->default(true);
            $table->boolean('sound_enabled')->default(true);
            $table->boolean('browser_notifications')->default(true);
            $table->json('allowed_file_types')->nullable();
            $table->unsignedInteger('max_file_size_kb')->default(5120);
            $table->unsignedInteger('rate_limit_per_minute')->default(30);
            $table->boolean('captcha_enabled')->default(false);
            $table->timestamps();

            $table->index('org_id');
        });

        Schema::create('chat_business_hours', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('website_id')->nullable()->constrained('chat_websites')->cascadeOnDelete();
            $table->foreignId('department_id')->nullable()->constrained('chat_departments')->cascadeOnDelete();
            $table->string('timezone', 64)->default('UTC');
            $table->boolean('is_enabled')->default(false);
            $table->json('schedule')->nullable();
            $table->json('holidays')->nullable();
            $table->json('special_hours')->nullable();
            $table->timestamps();

            $table->index(['org_id', 'website_id', 'department_id']);
        });

        Schema::create('chat_visitors', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('website_id')->constrained('chat_websites')->cascadeOnDelete();
            $table->string('visitor_token', 64);
            $table->string('external_user_id', 120)->nullable();
            $table->string('name', 160)->nullable();
            $table->string('email', 190)->nullable();
            $table->boolean('email_verified')->default(false);
            $table->string('phone', 50)->nullable();
            $table->string('company_name', 190)->nullable();
            $table->foreignId('contact_id')->nullable()->constrained('contacts')->nullOnDelete();
            $table->foreignId('company_id')->nullable()->constrained('companies')->nullOnDelete();
            $table->foreignId('assigned_agent_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('ip_address', 45)->nullable();
            $table->string('country', 80)->nullable();
            $table->string('city', 80)->nullable();
            $table->string('browser', 80)->nullable();
            $table->string('os', 80)->nullable();
            $table->string('device_type', 32)->default('desktop'); // desktop|mobile|tablet
            $table->string('current_url', 500)->nullable();
            $table->string('current_page_title', 255)->nullable();
            $table->string('landing_url', 500)->nullable();
            $table->string('referrer_url', 500)->nullable();
            $table->timestamp('first_seen_at')->nullable();
            $table->timestamp('last_seen_at')->nullable();
            $table->timestamp('last_activity_at')->nullable();
            $table->unsignedInteger('total_visits')->default(1);
            $table->boolean('is_online')->default(false);
            $table->boolean('consent_given')->default(false);
            $table->timestamp('consent_at')->nullable();
            $table->foreignId('merged_into_visitor_id')->nullable()->constrained('chat_visitors')->nullOnDelete();
            $table->json('custom_attributes')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['website_id', 'visitor_token']);
            $table->index(['org_id', 'website_id', 'is_online']);
            $table->index(['org_id', 'email']);
            $table->index(['org_id', 'contact_id']);
        });

        Schema::create('chat_visitor_sessions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('website_id')->constrained('chat_websites')->cascadeOnDelete();
            $table->foreignId('visitor_id')->constrained('chat_visitors')->cascadeOnDelete();
            $table->string('session_token', 64)->unique();
            $table->string('ip_address', 45)->nullable();
            $table->string('user_agent', 500)->nullable();
            $table->string('landing_url', 500)->nullable();
            $table->string('referrer_url', 500)->nullable();
            $table->unsignedInteger('page_views_count')->default(0);
            $table->timestamp('started_at')->nullable();
            $table->timestamp('last_ping_at')->nullable();
            $table->timestamp('ended_at')->nullable();
            $table->timestamps();

            $table->index(['org_id', 'visitor_id']);
            $table->index(['website_id', 'last_ping_at']);
        });

        Schema::create('chat_visitor_page_views', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('website_id')->constrained('chat_websites')->cascadeOnDelete();
            $table->foreignId('visitor_id')->constrained('chat_visitors')->cascadeOnDelete();
            $table->foreignId('session_id')->nullable()->constrained('chat_visitor_sessions')->nullOnDelete();
            $table->string('url', 500);
            $table->string('page_title', 255)->nullable();
            $table->string('referrer_url', 500)->nullable();
            $table->unsignedInteger('time_spent_seconds')->default(0);
            $table->timestamp('viewed_at')->nullable();
            $table->timestamps();

            $table->index(['visitor_id', 'id']);
            $table->index(['org_id', 'website_id']);
        });

        Schema::create('chat_conversations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('website_id')->constrained('chat_websites')->cascadeOnDelete();
            $table->foreignId('visitor_id')->constrained('chat_visitors')->cascadeOnDelete();
            $table->foreignId('contact_id')->nullable()->constrained('contacts')->nullOnDelete();
            $table->foreignId('company_id')->nullable()->constrained('companies')->nullOnDelete();
            $table->foreignId('deal_id')->nullable()->constrained('deals')->nullOnDelete();
            $table->foreignId('department_id')->nullable()->constrained('chat_departments')->nullOnDelete();
            $table->foreignId('assigned_agent_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('conversation_number', 32);
            $table->string('subject', 255)->nullable();
            $table->string('status', 24)->default('new'); // new|open|waiting|pending|snoozed|resolved|closed
            $table->string('priority', 24)->default('normal'); // low|normal|high|urgent
            $table->string('channel_source', 32)->default('widget'); // widget|offline_form
            $table->boolean('ai_active')->default(false);
            $table->boolean('ai_handover_requested')->default(false);
            $table->text('ai_summary')->nullable();
            $table->string('ai_intent', 100)->nullable();
            $table->string('current_page_url', 500)->nullable();
            $table->unsignedInteger('unread_for_agents')->default(0);
            $table->unsignedInteger('unread_for_visitor')->default(0);
            $table->timestamp('visitor_typing_at')->nullable();
            $table->timestamp('agent_typing_at')->nullable();
            $table->timestamp('snoozed_until')->nullable();
            $table->timestamp('first_message_at')->nullable();
            $table->timestamp('first_response_at')->nullable();
            $table->unsignedInteger('first_response_seconds')->nullable();
            $table->timestamp('resolved_at')->nullable();
            $table->unsignedInteger('resolution_seconds')->nullable();
            $table->timestamp('closed_at')->nullable();
            $table->timestamp('last_message_at')->nullable();
            $table->string('last_message_preview', 255)->nullable();
            $table->json('tags')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['org_id', 'status']);
            $table->index(['org_id', 'assigned_agent_id', 'status']);
            $table->index(['org_id', 'website_id', 'status']);
            $table->index(['org_id', 'visitor_id']);
            $table->index(['org_id', 'last_message_at']);
        });

        Schema::create('chat_conversation_participants', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('conversation_id')->constrained('chat_conversations')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('role', 24)->default('assignee'); // assignee|collaborator|observer
            $table->timestamp('joined_at')->nullable();
            $table->timestamp('last_read_at')->nullable();
            $table->timestamps();

            $table->unique(['conversation_id', 'user_id']);
            $table->index(['org_id', 'user_id']);
        });

        Schema::create('chat_conversation_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('conversation_id')->constrained('chat_conversations')->cascadeOnDelete();
            $table->string('sender_type', 24); // visitor|agent|bot|system|note
            $table->foreignId('sender_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('visitor_id')->nullable()->constrained('chat_visitors')->nullOnDelete();
            $table->foreignId('reply_to_id')->nullable()->constrained('chat_conversation_messages')->nullOnDelete();
            $table->string('client_msg_id', 64)->nullable();
            $table->text('body')->nullable();
            $table->boolean('is_internal_note')->default(false);
            $table->string('delivery_status', 24)->default('sent'); // sent|delivered|read
            $table->timestamp('read_at')->nullable();
            $table->json('metadata')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['conversation_id', 'id']);
            $table->index(['org_id', 'conversation_id']);
            $table->index(['conversation_id', 'client_msg_id']);
        });

        Schema::create('chat_message_attachments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('conversation_id')->constrained('chat_conversations')->cascadeOnDelete();
            $table->foreignId('message_id')->constrained('chat_conversation_messages')->cascadeOnDelete();
            $table->string('file_name', 255);
            $table->string('file_path', 500);
            $table->string('disk', 32)->default('public');
            $table->string('mime_type', 120)->nullable();
            $table->string('extension', 20)->nullable();
            $table->unsignedBigInteger('size_bytes')->default(0);
            $table->boolean('is_image')->default(false);
            $table->string('uploaded_by_type', 24)->default('visitor'); // visitor|agent
            $table->timestamps();

            $table->index(['conversation_id', 'message_id']);
        });

        Schema::create('chat_conversation_assignments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('conversation_id')->constrained('chat_conversations')->cascadeOnDelete();
            $table->foreignId('from_agent_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('to_agent_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('from_department_id')->nullable()->constrained('chat_departments')->nullOnDelete();
            $table->foreignId('to_department_id')->nullable()->constrained('chat_departments')->nullOnDelete();
            $table->foreignId('assigned_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('assignment_type', 32)->default('manual'); // manual|auto_round_robin|auto_workload|transfer|ai_handover|unassigned
            $table->string('note', 255)->nullable();
            $table->timestamps();

            $table->index(['org_id', 'conversation_id']);
        });

        Schema::create('chat_conversation_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('conversation_id')->constrained('chat_conversations')->cascadeOnDelete();
            $table->string('actor_type', 24)->default('system'); // agent|visitor|system|ai
            $table->foreignId('actor_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('event_type', 48);
            $table->string('description', 255);
            $table->json('meta')->nullable();
            $table->timestamps();

            $table->index(['conversation_id', 'id']);
        });

        Schema::create('chat_canned_responses', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('shortcut', 64);
            $table->string('title', 140);
            $table->string('category', 80)->default('General');
            $table->text('body');
            $table->boolean('is_shared')->default(true);
            $table->unsignedInteger('usage_count')->default(0);
            $table->timestamps();

            $table->index(['org_id', 'shortcut']);
            $table->index(['org_id', 'category']);
        });

        Schema::create('chat_kb_articles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('website_id')->nullable()->constrained('chat_websites')->nullOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('title', 200);
            $table->string('slug', 220);
            $table->string('category', 80)->default('General');
            $table->string('summary', 500)->nullable();
            $table->longText('content');
            $table->string('status', 24)->default('published'); // published|draft
            $table->boolean('is_public')->default(true);
            $table->unsignedInteger('views_count')->default(0);
            $table->unsignedInteger('helpful_count')->default(0);
            $table->timestamps();
            $table->softDeletes();

            $table->index(['org_id', 'status']);
            $table->index(['org_id', 'category']);
        });

        Schema::create('chat_automations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('website_id')->nullable()->constrained('chat_websites')->cascadeOnDelete();
            $table->foreignId('department_id')->nullable()->constrained('chat_departments')->nullOnDelete();
            $table->string('name', 160);
            $table->string('trigger_type', 48); // widget_opened|page_visit|time_on_page|returning_visitor|conversation_started|wait_timeout|after_hours|conversation_resolved
            $table->json('conditions')->nullable();
            $table->string('action_type', 48)->default('send_message'); // send_message|assign_department|set_priority|tag_conversation
            $table->text('message_body')->nullable();
            $table->unsignedInteger('cooldown_minutes')->default(60);
            $table->boolean('is_active')->default(true);
            $table->unsignedInteger('triggered_count')->default(0);
            $table->timestamps();

            $table->index(['org_id', 'website_id', 'is_active']);
        });

        Schema::create('chat_offline_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('website_id')->constrained('chat_websites')->cascadeOnDelete();
            $table->foreignId('visitor_id')->nullable()->constrained('chat_visitors')->nullOnDelete();
            $table->foreignId('conversation_id')->nullable()->constrained('chat_conversations')->nullOnDelete();
            $table->foreignId('department_id')->nullable()->constrained('chat_departments')->nullOnDelete();
            $table->string('name', 160);
            $table->string('email', 190);
            $table->string('phone', 50)->nullable();
            $table->text('message');
            $table->string('page_url', 500)->nullable();
            $table->string('status', 24)->default('new'); // new|replied|archived
            $table->foreignId('handled_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('handled_at')->nullable();
            $table->timestamps();

            $table->index(['org_id', 'status']);
        });

        Schema::create('chat_satisfaction_ratings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('website_id')->constrained('chat_websites')->cascadeOnDelete();
            $table->foreignId('conversation_id')->unique()->constrained('chat_conversations')->cascadeOnDelete();
            $table->foreignId('visitor_id')->nullable()->constrained('chat_visitors')->nullOnDelete();
            $table->foreignId('agent_id')->nullable()->constrained('users')->nullOnDelete();
            $table->unsignedTinyInteger('rating'); // 1..5
            $table->text('feedback')->nullable();
            $table->timestamps();

            $table->index(['org_id', 'agent_id']);
            $table->index(['org_id', 'website_id']);
        });

        Schema::create('chat_widget_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('website_id')->constrained('chat_websites')->cascadeOnDelete();
            $table->foreignId('visitor_id')->nullable()->constrained('chat_visitors')->nullOnDelete();
            $table->string('event_type', 48); // loaded|opened|closed|automation_fired|blocked_domain|ping
            $table->string('page_url', 500)->nullable();
            $table->string('origin_domain', 190)->nullable();
            $table->json('meta')->nullable();
            $table->timestamps();

            $table->index(['org_id', 'website_id', 'event_type']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('chat_widget_events');
        Schema::dropIfExists('chat_satisfaction_ratings');
        Schema::dropIfExists('chat_offline_messages');
        Schema::dropIfExists('chat_automations');
        Schema::dropIfExists('chat_kb_articles');
        Schema::dropIfExists('chat_canned_responses');
        Schema::dropIfExists('chat_conversation_events');
        Schema::dropIfExists('chat_conversation_assignments');
        Schema::dropIfExists('chat_message_attachments');
        Schema::dropIfExists('chat_conversation_messages');
        Schema::dropIfExists('chat_conversation_participants');
        Schema::dropIfExists('chat_conversations');
        Schema::dropIfExists('chat_visitor_page_views');
        Schema::dropIfExists('chat_visitor_sessions');
        Schema::dropIfExists('chat_visitors');
        Schema::dropIfExists('chat_business_hours');
        Schema::dropIfExists('chat_widget_settings');
        Schema::dropIfExists('chat_websites');
        Schema::dropIfExists('chat_agent_presence');
        Schema::dropIfExists('chat_agent_departments');
        Schema::dropIfExists('chat_departments');
    }
};

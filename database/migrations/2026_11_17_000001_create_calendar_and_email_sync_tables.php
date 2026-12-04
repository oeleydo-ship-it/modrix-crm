<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('calendar_connections', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('provider', 30); // outlook | google | icloud | ics | caldav
            $table->string('name', 120);
            $table->string('account_email', 190)->nullable();
            $table->string('external_calendar_id', 255)->nullable();
            $table->text('feed_url')->nullable();
            $table->string('sync_direction', 20)->default('pull'); // pull | push | bidirectional
            $table->string('default_event_type', 20)->default('meeting');
            $table->unsignedInteger('sync_interval_minutes')->default(15);
            $table->text('credentials')->nullable(); // encrypted JSON
            $table->string('status', 20)->default('pending'); // connected | pending | error | paused
            $table->boolean('is_active')->default(true);
            $table->timestamp('last_synced_at')->nullable();
            $table->unsignedInteger('last_sync_count')->default(0);
            $table->text('last_error')->nullable();
            $table->timestamps();

            $table->index(['org_id', 'provider']);
            $table->index(['org_id', 'is_active']);
        });

        Schema::table('events', function (Blueprint $table) {
            $table->foreignId('calendar_connection_id')
                ->nullable()
                ->after('project_id')
                ->constrained('calendar_connections')
                ->nullOnDelete();
            $table->string('external_uid', 255)->nullable()->after('calendar_connection_id');
            $table->string('external_etag', 255)->nullable()->after('external_uid');
            $table->string('sync_provider', 30)->nullable()->after('external_etag');

            $table->index(['org_id', 'calendar_connection_id', 'external_uid'], 'events_org_conn_uid_idx');
        });

        Schema::create('email_connections', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('provider', 30); // outlook | gmail | imap
            $table->string('name', 120);
            $table->string('email_address', 190);
            $table->string('auth_type', 20)->default('oauth'); // oauth | app_password | imap_password
            $table->string('imap_host', 190)->nullable();
            $table->unsignedInteger('imap_port')->default(993);
            $table->string('imap_encryption', 10)->default('ssl'); // ssl | tls | none
            $table->string('smtp_host', 190)->nullable();
            $table->unsignedInteger('smtp_port')->default(587);
            $table->string('smtp_encryption', 10)->default('tls'); // ssl | tls | none
            $table->string('folder', 80)->default('INBOX');
            $table->unsignedInteger('sync_interval_minutes')->default(10);
            $table->boolean('auto_log_to_contacts')->default(true);
            $table->boolean('auto_create_leads')->default(false);
            $table->text('credentials')->nullable(); // encrypted JSON
            $table->string('status', 20)->default('pending'); // connected | pending | error | paused
            $table->boolean('is_active')->default(true);
            $table->timestamp('last_synced_at')->nullable();
            $table->unsignedInteger('last_sync_count')->default(0);
            $table->text('last_error')->nullable();
            $table->timestamps();

            $table->index(['org_id', 'provider']);
            $table->index(['org_id', 'is_active']);
        });

        Schema::create('synced_emails', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('email_connection_id')->constrained('email_connections')->cascadeOnDelete();
            $table->foreignId('contact_id')->nullable()->constrained('contacts')->nullOnDelete();
            $table->foreignId('deal_id')->nullable()->constrained('deals')->nullOnDelete();
            $table->string('external_message_id', 255);
            $table->string('thread_id', 255)->nullable();
            $table->string('direction', 15)->default('inbound'); // inbound | outbound
            $table->string('from_email', 190);
            $table->string('from_name', 190)->nullable();
            $table->json('to_emails')->nullable();
            $table->json('cc_emails')->nullable();
            $table->string('subject', 500)->nullable();
            $table->text('snippet')->nullable();
            $table->longText('body_text')->nullable();
            $table->longText('body_html')->nullable();
            $table->boolean('is_read')->default(false);
            $table->timestamp('sent_at')->nullable();
            $table->timestamps();

            $table->unique(['org_id', 'email_connection_id', 'external_message_id'], 'synced_emails_unique_msg');
            $table->index(['org_id', 'contact_id']);
            $table->index(['org_id', 'sent_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('synced_emails');
        Schema::dropIfExists('email_connections');

        Schema::table('events', function (Blueprint $table) {
            $table->dropIndex('events_org_conn_uid_idx');
            $table->dropConstrainedForeignId('calendar_connection_id');
            $table->dropColumn(['external_uid', 'external_etag', 'sync_provider']);
        });

        Schema::dropIfExists('calendar_connections');
    }
};

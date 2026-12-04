<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('email_campaigns', function (Blueprint $table) {
            $table->string('from_email', 190)->nullable()->after('from_name');
            $table->foreignId('email_connection_id')
                ->nullable()
                ->after('reply_to')
                ->constrained('email_connections')
                ->nullOnDelete();
            $table->boolean('track_opens')->default(true)->after('audience_filter');
            $table->boolean('track_clicks')->default(true)->after('track_opens');
            $table->boolean('include_unsubscribe')->default(true)->after('track_clicks');
            $table->boolean('send_as_html')->default(false)->after('include_unsubscribe');
            $table->string('utm_source', 80)->nullable()->after('send_as_html');
            $table->string('utm_medium', 80)->nullable()->after('utm_source');
            $table->string('utm_campaign', 120)->nullable()->after('utm_medium');
            $table->string('ai_message_type', 60)->nullable()->after('utm_campaign');
            $table->string('ai_tone', 40)->nullable()->after('ai_message_type');
            $table->text('ai_prompt')->nullable()->after('ai_tone');
        });
    }

    public function down(): void
    {
        Schema::table('email_campaigns', function (Blueprint $table) {
            $table->dropConstrainedForeignId('email_connection_id');
            $table->dropColumn([
                'from_email',
                'track_opens',
                'track_clicks',
                'include_unsubscribe',
                'send_as_html',
                'utm_source',
                'utm_medium',
                'utm_campaign',
                'ai_message_type',
                'ai_tone',
                'ai_prompt',
            ]);
        });
    }
};

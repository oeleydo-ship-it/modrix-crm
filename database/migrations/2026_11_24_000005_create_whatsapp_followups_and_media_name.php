<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('whatsapp_messages') && ! Schema::hasColumn('whatsapp_messages', 'media_name')) {
            Schema::table('whatsapp_messages', function (Blueprint $table) {
                $table->string('media_name', 255)->nullable()->after('media_type');
            });
        }

        if (! Schema::hasTable('whatsapp_followups')) {
            Schema::create('whatsapp_followups', function (Blueprint $table) {
                $table->id();
                $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
                $table->foreignId('conversation_id')->constrained('whatsapp_conversations')->cascadeOnDelete();
                $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
                $table->text('message_body');
                $table->timestamp('send_at');
                $table->string('status', 24)->default('scheduled');
                $table->boolean('cancel_on_reply')->default(true);
                $table->timestamp('sent_at')->nullable();
                $table->text('error_message')->nullable();
                $table->timestamps();

                $table->index(['status', 'send_at']);
                $table->index(['conversation_id', 'status']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('whatsapp_followups');

        if (Schema::hasTable('whatsapp_messages') && Schema::hasColumn('whatsapp_messages', 'media_name')) {
            Schema::table('whatsapp_messages', function (Blueprint $table) {
                $table->dropColumn('media_name');
            });
        }
    }
};

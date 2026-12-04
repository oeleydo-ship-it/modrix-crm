<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tickets', function (Blueprint $table) {
            $table->string('channel', 32)->default('portal')->after('category');
            $table->unsignedTinyInteger('escalation_level')->default(0)->after('sla_due_at');
            $table->timestamp('escalated_at')->nullable()->after('escalation_level');
            $table->timestamp('sla_paused_at')->nullable()->after('escalated_at');
            $table->unsignedInteger('sla_paused_seconds')->default(0)->after('sla_paused_at');
            $table->unsignedTinyInteger('csat_score')->nullable()->after('resolved_by');
            $table->text('csat_comment')->nullable()->after('csat_score');
        });

        Schema::create('ticket_time_entries', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('ticket_id')->constrained('tickets')->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->unsignedInteger('seconds');
            $table->boolean('is_billable')->default(true);
            $table->string('note', 255)->nullable();
            $table->timestamp('logged_at')->useCurrent();
            $table->timestamps();

            $table->index(['org_id', 'ticket_id']);
        });

        Schema::create('ticket_watchers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('ticket_id')->constrained('tickets')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->timestamps();

            $table->unique(['ticket_id', 'user_id']);
            $table->index(['org_id', 'ticket_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ticket_watchers');
        Schema::dropIfExists('ticket_time_entries');

        Schema::table('tickets', function (Blueprint $table) {
            $table->dropColumn([
                'channel',
                'escalation_level',
                'escalated_at',
                'sla_paused_at',
                'sla_paused_seconds',
                'csat_score',
                'csat_comment',
            ]);
        });
    }
};

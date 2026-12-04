<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('meeting_integrations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('provider', 32); // zoom | google_meet | microsoft_teams
            $table->string('name', 120);
            $table->string('account_email', 190)->nullable();
            $table->string('auth_mode', 32)->default('oauth'); // oauth | server_to_server | personal_link
            $table->string('default_join_url', 500)->nullable();
            $table->text('credentials')->nullable(); // encrypted JSON
            $table->json('settings')->nullable();
            $table->string('status', 24)->default('ready'); // connected | ready | error | disabled
            $table->boolean('is_active')->default(true);
            $table->boolean('is_default')->default(false);
            $table->timestamp('last_tested_at')->nullable();
            $table->string('last_error', 500)->nullable();
            $table->timestamps();

            $table->index(['org_id', 'provider']);
            $table->index(['org_id', 'is_active']);
        });

        Schema::table('events', function (Blueprint $table) {
            $table->string('meeting_provider', 32)->nullable()->after('location'); // zoom | google_meet | microsoft_teams
            $table->string('meeting_url', 500)->nullable()->after('meeting_provider');
            $table->string('meeting_host_url', 500)->nullable()->after('meeting_url');
            $table->string('meeting_id', 120)->nullable()->after('meeting_host_url');
            $table->string('meeting_passcode', 64)->nullable()->after('meeting_id');
            $table->string('meeting_status', 24)->nullable()->after('meeting_passcode'); // instant | scheduled | completed | cancelled
            $table->json('meeting_meta')->nullable()->after('meeting_status');

            $table->index(['org_id', 'meeting_provider']);
        });
    }

    public function down(): void
    {
        Schema::table('events', function (Blueprint $table) {
            $table->dropIndex(['org_id', 'meeting_provider']);
            $table->dropColumn([
                'meeting_provider',
                'meeting_url',
                'meeting_host_url',
                'meeting_id',
                'meeting_passcode',
                'meeting_status',
                'meeting_meta',
            ]);
        });

        Schema::dropIfExists('meeting_integrations');
    }
};

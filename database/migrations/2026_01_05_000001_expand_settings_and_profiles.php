<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('organizations', function (Blueprint $table) {
            $table->json('settings')->nullable()->after('theme');
        });

        Schema::table('users', function (Blueprint $table) {
            $table->string('timezone', 64)->nullable()->after('title');
            $table->json('notification_prefs')->nullable()->after('timezone');
        });
    }

    public function down(): void
    {
        Schema::table('organizations', function (Blueprint $table) {
            $table->dropColumn('settings');
        });

        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['timezone', 'notification_prefs']);
        });
    }
};

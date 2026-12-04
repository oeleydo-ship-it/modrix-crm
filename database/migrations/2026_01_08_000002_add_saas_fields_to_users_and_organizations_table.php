<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->boolean('is_superadmin')->default(false)->after('notification_prefs');
            $table->string('status')->default('active')->after('is_superadmin');
            $table->timestamp('suspended_at')->nullable()->after('status');
            $table->timestamp('last_login_at')->nullable()->after('suspended_at');
        });

        Schema::table('organizations', function (Blueprint $table) {
            $table->string('status')->default('active')->after('settings');
            $table->string('subdomain')->nullable()->unique()->after('status');
            $table->string('custom_domain')->nullable()->unique()->after('subdomain');
            $table->string('logo_path')->nullable()->after('custom_domain');
            $table->timestamp('suspended_at')->nullable()->after('logo_path');
        });
    }

    public function down(): void
    {
        Schema::table('organizations', function (Blueprint $table) {
            $table->dropUnique(['subdomain']);
            $table->dropUnique(['custom_domain']);
            $table->dropColumn([
                'status',
                'subdomain',
                'custom_domain',
                'logo_path',
                'suspended_at',
            ]);
        });

        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn([
                'is_superadmin',
                'status',
                'suspended_at',
                'last_login_at',
            ]);
        });
    }
};

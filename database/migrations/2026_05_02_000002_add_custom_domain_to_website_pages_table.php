<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('website_pages', function (Blueprint $table) {
            $table->string('custom_domain', 253)->nullable()->unique()->after('slug');
            $table->string('domain_status', 30)->nullable()->after('custom_domain'); // pending_dns | active | failed
            $table->string('domain_cname_target', 253)->nullable()->after('domain_status');
            $table->string('domain_txt_token', 120)->nullable()->after('domain_cname_target');
            $table->timestamp('domain_verified_at')->nullable()->after('domain_txt_token');
            $table->timestamp('domain_last_checked_at')->nullable()->after('domain_verified_at');
        });
    }

    public function down(): void
    {
        Schema::table('website_pages', function (Blueprint $table) {
            $table->dropUnique(['custom_domain']);
            $table->dropColumn([
                'custom_domain',
                'domain_status',
                'domain_cname_target',
                'domain_txt_token',
                'domain_verified_at',
                'domain_last_checked_at',
            ]);
        });
    }
};

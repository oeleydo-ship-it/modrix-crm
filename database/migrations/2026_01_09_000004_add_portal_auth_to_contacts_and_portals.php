<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('contacts', function (Blueprint $table) {
            $table->boolean('portal_enabled')->default(false)->after('last_contacted_at');
            $table->string('portal_password')->nullable()->after('portal_enabled');
            $table->timestamp('portal_last_login_at')->nullable()->after('portal_password');
        });

        Schema::table('client_portals', function (Blueprint $table) {
            $table->boolean('require_password')->default(false)->after('allow_quote_acceptance');
        });
    }

    public function down(): void
    {
        Schema::table('contacts', function (Blueprint $table) {
            $table->dropColumn(['portal_enabled', 'portal_password', 'portal_last_login_at']);
        });

        Schema::table('client_portals', function (Blueprint $table) {
            $table->dropColumn('require_password');
        });
    }
};

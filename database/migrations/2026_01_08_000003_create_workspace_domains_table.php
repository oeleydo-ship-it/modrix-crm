<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('workspace_domains', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->string('type'); // subdomain|custom_domain
            $table->string('domain')->unique();
            $table->string('subdomain_label')->nullable();
            $table->string('status')->default('pending_dns'); // pending_dns|verifying|active|failed
            $table->string('ssl_status')->default('pending'); // pending|active|failed
            $table->string('cloudflare_record_id')->nullable();
            $table->string('cloudflare_hostname_id')->nullable();
            $table->string('cname_target')->nullable();
            $table->string('txt_name')->nullable();
            $table->string('txt_value')->nullable();
            $table->text('error_message')->nullable();
            $table->timestamp('last_checked_at')->nullable();
            $table->timestamp('verified_at')->nullable();
            $table->boolean('is_primary')->default(false);
            $table->timestamps();

            $table->index(['org_id', 'type']);
            $table->index('status');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('workspace_domains');
    }
};

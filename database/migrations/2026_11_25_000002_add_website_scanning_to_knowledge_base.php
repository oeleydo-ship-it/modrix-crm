<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('chat_kb_scans', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('website_id')->nullable()->constrained('chat_websites')->nullOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('target_url', 500);
            $table->string('scan_mode', 24)->default('crawl'); // crawl|sitemap|single_page
            $table->unsignedSmallInteger('max_pages')->default(10);
            $table->string('default_category', 80)->default('Auto');
            $table->boolean('auto_publish')->default(true);
            $table->boolean('is_public')->default(true);
            $table->boolean('ai_summarize')->default(false);
            $table->string('status', 24)->default('running'); // running|completed|failed
            $table->unsignedInteger('pages_discovered')->default(0);
            $table->unsignedInteger('pages_scanned')->default(0);
            $table->unsignedInteger('articles_created')->default(0);
            $table->unsignedInteger('articles_updated')->default(0);
            $table->unsignedInteger('articles_unchanged')->default(0);
            $table->unsignedInteger('pages_skipped')->default(0);
            $table->json('scan_log')->nullable();
            $table->string('error_message', 500)->nullable();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();

            $table->index(['org_id', 'id']);
            $table->index(['org_id', 'website_id']);
        });

        Schema::table('chat_kb_articles', function (Blueprint $table) {
            $table->string('source_type', 24)->default('manual')->after('created_by'); // manual|website_scan
            $table->string('source_url', 500)->nullable()->after('source_type');
            $table->string('content_hash', 64)->nullable()->after('content');
            $table->unsignedInteger('word_count')->default(0)->after('content_hash');
            $table->foreignId('scan_id')->nullable()->after('helpful_count')->constrained('chat_kb_scans')->nullOnDelete();
            $table->timestamp('last_scanned_at')->nullable()->after('scan_id');

            $table->index(['org_id', 'source_type']);
            $table->index(['org_id', 'source_url']);
        });
    }

    public function down(): void
    {
        Schema::table('chat_kb_articles', function (Blueprint $table) {
            $table->dropIndex(['org_id', 'source_type']);
            $table->dropIndex(['org_id', 'source_url']);
            $table->dropConstrainedForeignId('scan_id');
            $table->dropColumn([
                'source_type',
                'source_url',
                'content_hash',
                'word_count',
                'last_scanned_at',
            ]);
        });

        Schema::dropIfExists('chat_kb_scans');
    }
};

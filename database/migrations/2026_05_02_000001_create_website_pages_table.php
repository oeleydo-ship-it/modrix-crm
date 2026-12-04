<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('website_pages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->nullable()->constrained('organizations')->cascadeOnDelete();
            $table->boolean('is_platform_page')->default(false);
            $table->string('page_type', 30)->default('landing_page'); // landing_page | website_page
            $table->string('title', 160);
            $table->string('slug', 160)->unique();
            $table->string('status', 20)->default('draft'); // draft | published
            $table->string('template_key', 60)->nullable();
            $table->json('blocks');
            $table->json('theme')->nullable();
            $table->json('seo')->nullable();
            $table->foreignId('lead_form_id')->nullable()->constrained('lead_forms')->nullOnDelete();
            $table->foreignId('assign_to_id')->nullable()->constrained('users')->nullOnDelete();
            $table->boolean('create_deal_on_submit')->default(false);
            $table->unsignedInteger('views_count')->default(0);
            $table->unsignedInteger('conversions_count')->default(0);
            $table->timestamp('published_at')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['org_id', 'page_type', 'status']);
            $table->index(['is_platform_page', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('website_pages');
    }
};

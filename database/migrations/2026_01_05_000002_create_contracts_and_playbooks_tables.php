<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('contracts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->string('number');
            $table->string('title');
            $table->foreignId('company_id')->nullable()->constrained('companies')->nullOnDelete();
            $table->foreignId('contact_id')->nullable()->constrained('contacts')->nullOnDelete();
            $table->foreignId('deal_id')->nullable()->constrained('deals')->nullOnDelete();
            $table->foreignId('owner_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('status')->default('draft');
            $table->decimal('value', 14, 2)->default(0);
            $table->date('start_date')->nullable();
            $table->date('end_date')->nullable();
            $table->boolean('auto_renew')->default(false);
            $table->longText('terms');
            $table->timestamp('sent_at')->nullable();
            $table->timestamp('signed_at')->nullable();
            $table->string('signed_by_name')->nullable();
            $table->string('signed_ip')->nullable();
            $table->string('sign_token')->nullable()->unique();
            $table->timestamps();

            $table->unique(['org_id', 'number']);
            $table->index(['org_id', 'status']);
            $table->index(['org_id', 'end_date']);
        });

        Schema::create('playbooks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('author_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('title');
            $table->string('slug');
            $table->string('category')->default('sales');
            $table->text('summary')->nullable();
            $table->longText('content');
            $table->boolean('pinned')->default(false);
            $table->unsignedInteger('views_count')->default(0);
            $table->timestamps();

            $table->unique(['org_id', 'slug']);
            $table->index(['org_id', 'category', 'pinned']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('playbooks');
        Schema::dropIfExists('contracts');
    }
};

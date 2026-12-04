<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('client_portals', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('company_id')->constrained('companies')->cascadeOnDelete();
            $table->foreignId('contact_id')->nullable()->constrained('contacts')->nullOnDelete();
            $table->string('name');
            $table->string('token')->unique();
            $table->text('welcome_message')->nullable();
            $table->boolean('allow_ticket_creation')->default(true);
            $table->boolean('allow_quote_acceptance')->default(true);
            $table->boolean('active')->default(true);
            $table->unsignedInteger('views_count')->default(0);
            $table->timestamp('last_accessed_at')->nullable();
            $table->timestamps();

            $table->index(['org_id', 'active']);
            $table->index(['org_id', 'company_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('client_portals');
    }
};

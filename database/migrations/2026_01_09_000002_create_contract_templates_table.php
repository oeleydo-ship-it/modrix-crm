<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('contract_templates', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->string('name');
            $table->string('category', 60)->default('msa'); // msa|nda|sow|sla|dpa|retainer|custom
            $table->string('description', 500)->nullable();
            $table->longText('content');
            $table->boolean('is_system')->default(false);
            $table->timestamps();

            $table->index(['org_id', 'category']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('contract_templates');
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('lead_forms', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->string('name');
            $table->string('slug')->unique();
            $table->string('headline');
            $table->text('description')->nullable();
            $table->json('fields');
            $table->string('default_lead_status')->default('new');
            $table->boolean('create_deal')->default(false);
            $table->string('default_deal_stage')->default('lead');
            $table->foreignId('assign_to_id')->nullable()->constrained('users')->nullOnDelete();
            $table->boolean('active')->default(true);
            $table->unsignedInteger('submissions_count')->default(0);
            $table->timestamps();

            $table->index(['org_id', 'active']);
        });

        Schema::create('custom_field_definitions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->string('entity_type'); // contact|company|deal|project
            $table->string('name');
            $table->string('key');
            $table->string('field_type'); // text|number|select|date|boolean
            $table->json('options')->nullable();
            $table->boolean('required')->default(false);
            $table->integer('position')->default(0);
            $table->timestamps();

            $table->unique(['org_id', 'entity_type', 'key']);
            $table->index(['org_id', 'entity_type', 'position']);
        });

        Schema::create('custom_field_values', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('definition_id')->constrained('custom_field_definitions')->cascadeOnDelete();
            $table->string('entity_type');
            $table->unsignedBigInteger('entity_id');
            $table->text('value')->nullable();
            $table->timestamps();

            $table->unique(['definition_id', 'entity_type', 'entity_id']);
            $table->index(['org_id', 'entity_type', 'entity_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('custom_field_values');
        Schema::dropIfExists('custom_field_definitions');
        Schema::dropIfExists('lead_forms');
    }
};

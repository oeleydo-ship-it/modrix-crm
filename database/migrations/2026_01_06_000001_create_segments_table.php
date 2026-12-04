<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('segments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('name');
            $table->text('description')->nullable();
            $table->string('entity_type'); // contact|deal|company
            $table->string('match_mode')->default('all'); // all|any
            $table->json('rules');
            $table->unsignedInteger('cached_count')->default(0);
            $table->timestamp('last_evaluated_at')->nullable();
            $table->timestamps();

            $table->index(['org_id', 'entity_type']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('segments');
    }
};

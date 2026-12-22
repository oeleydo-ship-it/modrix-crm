<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** The records each person opened last, for "Recent Records" and "Recently Viewed". */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('recent_views', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('record_type', 32);
            $table->unsignedBigInteger('record_id');
            $table->timestamp('viewed_at')->useCurrent();

            $table->unique(['org_id', 'user_id', 'record_type', 'record_id'], 'recent_views_record_unique');
            $table->index(['org_id', 'user_id', 'viewed_at'], 'recent_views_latest_index');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('recent_views');
    }
};

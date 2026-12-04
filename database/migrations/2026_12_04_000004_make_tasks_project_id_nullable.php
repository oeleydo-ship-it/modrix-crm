<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Tasks can exist without a project (e.g. follow-ups logged from a contact),
 * so project_id must allow NULL. Deleting a project still deletes its tasks.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tasks', function (Blueprint $table) {
            $table->foreignId('project_id')->nullable()->change();
        });
    }

    public function down(): void
    {
        // Not reversible safely: tasks without a project would violate NOT NULL.
    }
};

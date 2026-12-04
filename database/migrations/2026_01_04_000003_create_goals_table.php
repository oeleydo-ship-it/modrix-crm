<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('goals', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('owner_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('title');
            $table->string('metric'); // revenue_won|deals_won|contacts_created|tasks_completed|invoices_paid
            $table->decimal('target_value', 14, 2);
            $table->date('period_start');
            $table->date('period_end');
            $table->string('status')->default('active'); // active|completed|missed
            $table->timestamps();

            $table->index(['org_id', 'status']);
            $table->index(['org_id', 'owner_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('goals');
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('expenses', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('project_id')->nullable()->constrained('projects')->nullOnDelete();
            $table->foreignId('company_id')->nullable()->constrained('companies')->nullOnDelete();
            $table->foreignId('submitted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('invoice_id')->nullable()->constrained('invoices')->nullOnDelete();
            $table->string('title');
            $table->string('vendor')->nullable();
            $table->string('category')->default('software'); // software|travel|contractor|hardware|marketing|other
            $table->decimal('amount', 14, 2);
            $table->string('currency', 3)->default('USD');
            $table->date('expense_date');
            $table->boolean('billable')->default(true);
            $table->string('status')->default('pending'); // pending|approved|rejected|reimbursed
            $table->text('notes')->nullable();
            $table->timestamp('approved_at')->nullable();
            $table->timestamps();

            $table->index(['org_id', 'status']);
            $table->index(['org_id', 'category']);
            $table->index(['org_id', 'project_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('expenses');
    }
};

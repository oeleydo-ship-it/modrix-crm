<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('subscriptions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('company_id')->constrained('companies')->cascadeOnDelete();
            $table->foreignId('product_id')->nullable()->constrained('products')->nullOnDelete();
            $table->string('plan_name');
            $table->string('billing_cycle')->default('monthly'); // monthly|annual
            $table->decimal('amount', 14, 2)->default(0);
            $table->unsignedInteger('seats')->default(1);
            $table->string('status')->default('active'); // trialing|active|past_due|canceled
            $table->date('started_at');
            $table->date('current_period_end');
            $table->timestamp('canceled_at')->nullable();
            $table->boolean('auto_renew')->default(true);
            $table->timestamps();

            $table->index(['org_id', 'status']);
            $table->index(['org_id', 'company_id']);
            $table->index(['org_id', 'current_period_end']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('subscriptions');
    }
};

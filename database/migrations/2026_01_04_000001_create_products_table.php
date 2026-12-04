<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('products', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->string('name');
            $table->string('sku');
            $table->string('category')->nullable();
            $table->text('description')->nullable();
            $table->decimal('unit_price', 14, 2)->default(0);
            $table->string('currency', 3)->default('USD');
            $table->string('billing_type')->default('one_time'); // one_time|monthly|annual
            $table->string('status')->default('active'); // active|draft|archived
            $table->boolean('taxable')->default(true);
            $table->integer('stock_qty')->nullable();
            $table->timestamps();

            $table->unique(['org_id', 'sku']);
            $table->index(['org_id', 'status']);
            $table->index(['org_id', 'billing_type']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('products');
    }
};

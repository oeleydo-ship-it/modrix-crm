<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('properties', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->string('code', 32);
            $table->string('name', 255);
            $table->string('property_type', 40)->default('residential');
            $table->string('listing_type', 32)->default('lease');
            $table->string('status', 32)->default('available');
            $table->string('address', 255)->nullable();
            $table->string('unit_number', 64)->nullable();
            $table->string('city', 120)->nullable();
            $table->string('state', 120)->nullable();
            $table->string('country', 120)->nullable();
            $table->string('postal_code', 32)->nullable();
            $table->unsignedTinyInteger('bedrooms')->nullable();
            $table->decimal('bathrooms', 3, 1)->nullable();
            $table->unsignedInteger('area_sqft')->nullable();
            $table->decimal('asking_price', 14, 2)->nullable();
            $table->decimal('monthly_rent', 14, 2)->nullable();
            $table->string('currency', 10)->default('USD');
            $table->foreignId('owner_company_id')->nullable()->constrained('companies')->nullOnDelete();
            $table->foreignId('owner_contact_id')->nullable()->constrained('contacts')->nullOnDelete();
            $table->foreignId('tenant_contact_id')->nullable()->constrained('contacts')->nullOnDelete();
            $table->date('lease_start_date')->nullable();
            $table->date('lease_end_date')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->unique(['org_id', 'code']);
            $table->index(['org_id', 'status']);
            $table->index(['org_id', 'owner_company_id']);
        });

        Schema::table('contacts', function (Blueprint $table) {
            $table->string('property_role', 40)->nullable()->after('role_title');
        });

        Schema::table('companies', function (Blueprint $table) {
            $table->string('company_type', 50)->nullable()->after('industry');
        });

        Schema::table('deals', function (Blueprint $table) {
            $table->foreignId('property_id')->nullable()->after('contact_id')->constrained('properties')->nullOnDelete();
            $table->string('deal_type', 40)->nullable()->after('title');
        });
    }

    public function down(): void
    {
        Schema::table('deals', function (Blueprint $table) {
            $table->dropConstrainedForeignId('property_id');
            $table->dropColumn('deal_type');
        });

        Schema::table('companies', function (Blueprint $table) {
            $table->dropColumn('company_type');
        });

        Schema::table('contacts', function (Blueprint $table) {
            $table->dropColumn('property_role');
        });

        Schema::dropIfExists('properties');
    }
};

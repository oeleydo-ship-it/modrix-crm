<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('properties', function (Blueprint $table) {
            $table->boolean('is_for_sale')->default(false)->after('listing_type');
            $table->boolean('is_for_rent')->default(true)->after('is_for_sale');
            $table->string('sale_status', 32)->nullable()->after('status');
            $table->decimal('commission_rate', 5, 2)->nullable()->after('asking_price');
            $table->decimal('sold_price', 14, 2)->nullable()->after('commission_rate');
            $table->date('listed_at')->nullable()->after('sold_price');
            $table->date('sold_at')->nullable()->after('listed_at');
            $table->decimal('security_deposit', 14, 2)->nullable()->after('monthly_rent');
            $table->decimal('service_charge_annual', 14, 2)->nullable()->after('security_deposit');
            $table->unsignedSmallInteger('year_built')->nullable()->after('area_sqft');
            $table->unsignedTinyInteger('parking_spaces')->nullable()->after('year_built');
            $table->string('furnished_status', 32)->nullable()->after('parking_spaces');
            $table->string('permit_number', 100)->nullable()->after('furnished_status');
            $table->json('amenities')->nullable()->after('permit_number');
            $table->foreignId('buyer_contact_id')->nullable()->after('tenant_contact_id')->constrained('contacts')->nullOnDelete();
            $table->foreignId('agent_user_id')->nullable()->after('buyer_contact_id')->constrained('users')->nullOnDelete();
        });

        Schema::create('property_activities', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('property_id')->constrained('properties')->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('contact_id')->nullable()->constrained('contacts')->nullOnDelete();
            $table->string('activity_type', 32)->default('viewing');
            $table->string('status', 32)->default('scheduled');
            $table->string('title', 255);
            $table->timestamp('scheduled_at')->nullable();
            $table->decimal('cost', 12, 2)->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->index(['org_id', 'property_id']);
            $table->index(['property_id', 'activity_type']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('property_activities');

        Schema::table('properties', function (Blueprint $table) {
            $table->dropConstrainedForeignId('buyer_contact_id');
            $table->dropConstrainedForeignId('agent_user_id');
            $table->dropColumn([
                'is_for_sale',
                'is_for_rent',
                'sale_status',
                'commission_rate',
                'sold_price',
                'listed_at',
                'sold_at',
                'security_deposit',
                'service_charge_annual',
                'year_built',
                'parking_spaces',
                'furnished_status',
                'permit_number',
                'amenities',
            ]);
        });
    }
};

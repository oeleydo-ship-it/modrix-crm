<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('properties', function (Blueprint $table) {
            if (! Schema::hasColumn('properties', 'building_name')) {
                $table->string('building_name', 160)->nullable()->after('address');
            }
            if (! Schema::hasColumn('properties', 'floor_number')) {
                $table->string('floor_number', 32)->nullable()->after('building_name');
            }
            if (! Schema::hasColumn('properties', 'area_community')) {
                $table->string('area_community', 160)->nullable()->after('unit_number');
            }
            if (! Schema::hasColumn('properties', 'street')) {
                $table->string('street', 160)->nullable()->after('area_community');
            }
            if (! Schema::hasColumn('properties', 'google_maps_url')) {
                $table->string('google_maps_url', 500)->nullable()->after('postal_code');
            }
            if (! Schema::hasColumn('properties', 'property_condition')) {
                $table->string('property_condition', 40)->nullable()->after('furnished_status');
            }
            if (! Schema::hasColumn('properties', 'floor_plan_path')) {
                $table->string('floor_plan_path', 255)->nullable()->after('photos');
            }
            if (! Schema::hasColumn('properties', 'is_for_lease')) {
                $table->boolean('is_for_lease')->default(false)->after('is_for_rent');
            }
            if (! Schema::hasColumn('properties', 'rental_frequency')) {
                $table->string('rental_frequency', 32)->default('monthly')->after('monthly_rent');
            }
            if (! Schema::hasColumn('properties', 'lease_amount')) {
                $table->decimal('lease_amount', 14, 2)->nullable()->after('rental_frequency');
            }
            if (! Schema::hasColumn('properties', 'lease_frequency')) {
                $table->string('lease_frequency', 32)->default('yearly')->after('lease_amount');
            }
            if (! Schema::hasColumn('properties', 'lease_duration_months')) {
                $table->unsignedSmallInteger('lease_duration_months')->nullable()->after('lease_frequency');
            }
            if (! Schema::hasColumn('properties', 'minimum_rental_period')) {
                $table->string('minimum_rental_period', 64)->nullable()->after('lease_duration_months');
            }
            if (! Schema::hasColumn('properties', 'available_from')) {
                $table->date('available_from')->nullable()->after('minimum_rental_period');
            }
            if (! Schema::hasColumn('properties', 'listing_expiry_date')) {
                $table->date('listing_expiry_date')->nullable()->after('available_from');
            }
            if (! Schema::hasColumn('properties', 'renewal_options')) {
                $table->text('renewal_options')->nullable()->after('listing_expiry_date');
            }
            if (! Schema::hasColumn('properties', 'current_agreement_id')) {
                $table->unsignedBigInteger('current_agreement_id')->nullable()->after('agent_user_id');
            }
            if (! Schema::hasColumn('properties', 'rented_at')) {
                $table->date('rented_at')->nullable()->after('lease_start_date');
            }
            if (! Schema::hasColumn('properties', 'next_renewal_date')) {
                $table->date('next_renewal_date')->nullable()->after('lease_end_date');
            }
            if (! Schema::hasColumn('properties', 'archived_at')) {
                $table->timestamp('archived_at')->nullable()->after('notes');
            }
        });

        Schema::create('property_owners', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('property_id')->constrained('properties')->cascadeOnDelete();
            $table->foreignId('company_id')->nullable()->constrained('companies')->nullOnDelete();
            $table->foreignId('contact_id')->nullable()->constrained('contacts')->nullOnDelete();
            $table->string('ownership_type', 40)->default('sole_owner');
            $table->decimal('ownership_percentage', 5, 2)->default(100.00);
            $table->date('start_date')->nullable();
            $table->date('end_date')->nullable();
            $table->boolean('is_primary')->default(true);
            $table->boolean('is_current')->default(true);
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->index(['org_id', 'property_id']);
            $table->index(['property_id', 'is_current']);
        });

        Schema::create('property_agreements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('property_id')->constrained('properties')->cascadeOnDelete();
            $table->string('agreement_number', 40);
            $table->foreignId('parent_agreement_id')->nullable()->constrained('property_agreements')->nullOnDelete();
            $table->unsignedSmallInteger('version')->default(1);
            $table->foreignId('landlord_company_id')->nullable()->constrained('companies')->nullOnDelete();
            $table->foreignId('landlord_contact_id')->nullable()->constrained('contacts')->nullOnDelete();
            $table->foreignId('tenant_company_id')->nullable()->constrained('companies')->nullOnDelete();
            $table->foreignId('tenant_contact_id')->nullable()->constrained('contacts')->nullOnDelete();
            $table->string('rental_type', 24)->default('rent');
            $table->decimal('rental_amount', 14, 2)->default(0);
            $table->string('currency', 10)->default('USD');
            $table->string('payment_frequency', 24)->default('monthly');
            $table->decimal('security_deposit', 14, 2)->nullable();
            $table->date('start_date');
            $table->date('end_date');
            $table->unsignedSmallInteger('duration_months')->default(12);
            $table->unsignedTinyInteger('payment_due_day')->default(1);
            $table->date('next_renewal_date')->nullable();
            $table->string('status', 32)->default('draft');
            $table->text('renewal_terms')->nullable();
            $table->text('additional_conditions')->nullable();
            $table->text('notes')->nullable();
            $table->timestamp('terminated_at')->nullable();
            $table->date('vacated_at')->nullable();
            $table->text('termination_reason')->nullable();
            $table->timestamps();

            $table->index(['org_id', 'property_id']);
            $table->index(['property_id', 'status']);
            $table->index(['org_id', 'tenant_contact_id']);
        });

        Schema::create('property_payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('property_id')->constrained('properties')->cascadeOnDelete();
            $table->foreignId('agreement_id')->nullable()->constrained('property_agreements')->nullOnDelete();
            $table->foreignId('tenant_contact_id')->nullable()->constrained('contacts')->nullOnDelete();
            $table->foreignId('invoice_id')->nullable()->constrained('invoices')->nullOnDelete();
            $table->decimal('amount_due', 14, 2)->default(0);
            $table->decimal('amount_paid', 14, 2)->default(0);
            $table->string('currency', 10)->default('USD');
            $table->date('due_date');
            $table->date('paid_date')->nullable();
            $table->string('payment_method', 40)->nullable();
            $table->string('reference', 120)->nullable();
            $table->string('status', 32)->default('pending');
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->index(['org_id', 'property_id']);
            $table->index(['property_id', 'status']);
            $table->index(['agreement_id', 'due_date']);
        });

        Schema::create('property_maintenances', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('property_id')->constrained('properties')->cascadeOnDelete();
            $table->string('category', 50)->default('general');
            $table->string('title', 255);
            $table->text('description')->nullable();
            $table->string('priority', 24)->default('medium');
            $table->foreignId('assigned_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('vendor_name', 160)->nullable();
            $table->date('reported_date')->nullable();
            $table->date('scheduled_date')->nullable();
            $table->date('completion_date')->nullable();
            $table->decimal('estimated_cost', 12, 2)->nullable();
            $table->decimal('actual_cost', 12, 2)->nullable();
            $table->string('currency', 10)->default('USD');
            $table->string('status', 32)->default('open');
            $table->timestamps();

            $table->index(['org_id', 'property_id']);
            $table->index(['property_id', 'status']);
        });

        Schema::create('property_offers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('property_id')->constrained('properties')->cascadeOnDelete();
            $table->foreignId('buyer_company_id')->nullable()->constrained('companies')->nullOnDelete();
            $table->foreignId('buyer_contact_id')->nullable()->constrained('contacts')->nullOnDelete();
            $table->foreignId('deal_id')->nullable()->constrained('deals')->nullOnDelete();
            $table->foreignId('agent_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->decimal('offer_amount', 14, 2);
            $table->decimal('negotiated_amount', 14, 2)->nullable();
            $table->decimal('deposit_amount', 14, 2)->nullable();
            $table->string('currency', 10)->default('USD');
            $table->string('status', 32)->default('submitted');
            $table->date('offered_at')->nullable();
            $table->date('completed_at')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->index(['org_id', 'property_id']);
            $table->index(['property_id', 'status']);
        });

        Schema::create('property_documents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('property_id')->constrained('properties')->cascadeOnDelete();
            $table->foreignId('agreement_id')->nullable()->constrained('property_agreements')->nullOnDelete();
            $table->foreignId('owner_id')->nullable()->constrained('property_owners')->nullOnDelete();
            $table->string('category', 50)->default('other');
            $table->string('title', 255);
            $table->string('file_path', 255);
            $table->string('file_name', 255)->nullable();
            $table->unsignedBigInteger('file_size')->nullable();
            $table->foreignId('uploaded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['org_id', 'property_id']);
            $table->index(['property_id', 'category']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('property_documents');
        Schema::dropIfExists('property_offers');
        Schema::dropIfExists('property_maintenances');
        Schema::dropIfExists('property_payments');
        Schema::dropIfExists('property_agreements');
        Schema::dropIfExists('property_owners');

        Schema::table('properties', function (Blueprint $table) {
            $columns = [
                'building_name',
                'floor_number',
                'area_community',
                'street',
                'google_maps_url',
                'property_condition',
                'floor_plan_path',
                'is_for_lease',
                'rental_frequency',
                'lease_amount',
                'lease_frequency',
                'lease_duration_months',
                'minimum_rental_period',
                'available_from',
                'listing_expiry_date',
                'renewal_options',
                'current_agreement_id',
                'rented_at',
                'next_renewal_date',
                'archived_at',
            ];
            $existing = array_filter($columns, fn (string $col) => Schema::hasColumn('properties', $col));
            if ($existing !== []) {
                $table->dropColumn(array_values($existing));
            }
        });
    }
};

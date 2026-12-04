<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('booking_pages')) {
            Schema::create('booking_pages', function (Blueprint $table) {
                $table->id();
                $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
                $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
                $table->string('title');
                $table->string('slug')->unique();
                $table->text('description')->nullable();
                $table->unsignedSmallInteger('duration_minutes')->default(30);
                $table->unsignedSmallInteger('buffer_minutes')->default(10);
                $table->string('meeting_provider', 40)->default('google_meet');
                $table->string('location_details')->nullable();
                $table->string('timezone', 80)->default('UTC');
                $table->json('availability')->nullable();
                $table->boolean('is_active')->default(true);
                $table->unsignedInteger('bookings_count')->default(0);
                $table->timestamps();

                $table->index(['org_id', 'is_active']);
            });
        }

        if (! Schema::hasTable('bookings')) {
            Schema::create('bookings', function (Blueprint $table) {
                $table->id();
                $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
                $table->foreignId('booking_page_id')->constrained('booking_pages')->cascadeOnDelete();
                $table->foreignId('contact_id')->nullable()->constrained('contacts')->nullOnDelete();
                $table->foreignId('event_id')->nullable()->constrained('events')->nullOnDelete();
                $table->string('guest_name');
                $table->string('guest_email');
                $table->string('guest_phone', 60)->nullable();
                $table->text('guest_notes')->nullable();
                $table->string('guest_timezone', 80)->default('UTC');
                $table->dateTime('starts_at');
                $table->dateTime('ends_at');
                $table->string('meeting_url', 500)->nullable();
                $table->string('status', 30)->default('confirmed');
                $table->string('cancel_token', 64)->unique();
                $table->timestamps();

                $table->index(['booking_page_id', 'starts_at', 'status']);
                $table->index(['org_id', 'starts_at']);
            });
        }

        Schema::table('quotes', function (Blueprint $table) {
            if (! Schema::hasColumn('quotes', 'sign_token')) {
                $table->string('sign_token', 64)->nullable()->unique()->after('reference');
            }
            if (! Schema::hasColumn('quotes', 'signed_at')) {
                $table->timestamp('signed_at')->nullable()->after('sign_token');
            }
            if (! Schema::hasColumn('quotes', 'signed_by_name')) {
                $table->string('signed_by_name')->nullable()->after('signed_at');
            }
            if (! Schema::hasColumn('quotes', 'signed_by_email')) {
                $table->string('signed_by_email')->nullable()->after('signed_by_name');
            }
            if (! Schema::hasColumn('quotes', 'signed_ip')) {
                $table->string('signed_ip', 64)->nullable()->after('signed_by_email');
            }
            if (! Schema::hasColumn('quotes', 'signature_data')) {
                $table->longText('signature_data')->nullable()->after('signed_ip');
            }
        });

        Schema::table('webhooks', function (Blueprint $table) {
            if (! Schema::hasColumn('webhooks', 'last_triggered_at')) {
                $table->timestamp('last_triggered_at')->nullable()->after('secret_prefix');
            }
            if (! Schema::hasColumn('webhooks', 'last_status_code')) {
                $table->unsignedSmallInteger('last_status_code')->nullable()->after('last_triggered_at');
            }
            if (! Schema::hasColumn('webhooks', 'last_error')) {
                $table->string('last_error', 500)->nullable()->after('last_status_code');
            }
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('bookings');
        Schema::dropIfExists('booking_pages');

        Schema::table('quotes', function (Blueprint $table) {
            foreach (['sign_token', 'signed_at', 'signed_by_name', 'signed_by_email', 'signed_ip', 'signature_data'] as $col) {
                if (Schema::hasColumn('quotes', $col)) {
                    $table->dropColumn($col);
                }
            }
        });

        Schema::table('webhooks', function (Blueprint $table) {
            foreach (['last_triggered_at', 'last_status_code', 'last_error'] as $col) {
                if (Schema::hasColumn('webhooks', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('custom_field_definitions', function (Blueprint $table) {
            $table->string('section', 80)->nullable()->after('entity_type');
            $table->string('description', 255)->nullable()->after('key');
            $table->string('placeholder', 160)->nullable()->after('description');
            $table->text('default_value')->nullable()->after('options');
            $table->boolean('is_active')->default(true)->after('required');
            $table->boolean('show_in_table')->default(false)->after('is_active');
            $table->boolean('show_in_portal')->default(false)->after('show_in_table');
            $table->json('validation_rules')->nullable()->after('show_in_portal');
        });
    }

    public function down(): void
    {
        Schema::table('custom_field_definitions', function (Blueprint $table) {
            $table->dropColumn([
                'section',
                'description',
                'placeholder',
                'default_value',
                'is_active',
                'show_in_table',
                'show_in_portal',
                'validation_rules',
            ]);
        });
    }
};

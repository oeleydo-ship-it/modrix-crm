<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('roles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('org_id')->constrained('organizations')->cascadeOnDelete();
            $table->string('name');
            $table->string('slug');
            $table->text('description')->nullable();
            $table->string('base_role')->default('member'); // viewer|member|admin|owner
            $table->json('permissions');
            $table->boolean('is_system')->default(false);
            $table->string('color')->default('#6366f1');
            $table->timestamps();

            $table->unique(['org_id', 'slug']);
            $table->index('org_id');
        });

        Schema::table('organization_user', function (Blueprint $table) {
            $table->foreignId('custom_role_id')
                ->nullable()
                ->after('role')
                ->constrained('roles')
                ->nullOnDelete();
            $table->json('custom_permissions')->nullable()->after('custom_role_id');
        });
    }

    public function down(): void
    {
        Schema::table('organization_user', function (Blueprint $table) {
            $table->dropConstrainedForeignId('custom_role_id');
            $table->dropColumn('custom_permissions');
        });

        Schema::dropIfExists('roles');
    }
};

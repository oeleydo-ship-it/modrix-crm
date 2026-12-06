<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Version history: one row each time ModrixCRM is installed or updated.
 * The newest row is the version the database schema is on.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('app_versions', function (Blueprint $table) {
            $table->id();
            $table->string('version', 32);
            $table->string('previous_version', 32)->nullable();
            $table->string('type', 16)->default('update'); // install | update | baseline
            $table->unsignedInteger('migrations_run')->default(0);
            $table->foreignId('applied_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('source', 16)->default('web'); // web | cli | installer
            $table->text('notes')->nullable();
            $table->timestamp('applied_at')->useCurrent();
            $table->timestamps();

            $table->index('applied_at');
        });

        // Record the version that created this table. On a fresh install this is
        // the installed version; on an existing site it is the starting baseline.
        $manifest = json_decode((string) @file_get_contents(base_path('version.json')), true);
        $version = is_array($manifest) && is_string($manifest['version'] ?? null) ? $manifest['version'] : '1.0.0';
        $hasUsers = Schema::hasTable('users') && DB::table('users')->exists();

        DB::table('app_versions')->insert([
            'version' => $version,
            'type' => $hasUsers ? 'baseline' : 'install',
            'source' => app()->runningInConsole() ? 'cli' : ($hasUsers ? 'web' : 'installer'),
            'notes' => $hasUsers ? 'Version tracking started on an existing installation.' : null,
            'applied_at' => now(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('app_versions');
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('file_attachments', function (Blueprint $table) {
            $table->string('category', 40)->default('document')->after('mime_type'); // photo|pdf|video|receipt|document|other
            $table->string('folder', 100)->nullable()->after('category');
            $table->index(['org_id', 'category']);
        });
    }

    public function down(): void
    {
        Schema::table('file_attachments', function (Blueprint $table) {
            $table->dropIndex(['org_id', 'category']);
            $table->dropColumn(['category', 'folder']);
        });
    }
};

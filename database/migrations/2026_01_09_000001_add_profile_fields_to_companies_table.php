<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('companies', function (Blueprint $table) {
            $table->string('website')->nullable()->after('domain');
            $table->string('phone', 100)->nullable()->after('website');
            $table->string('email')->nullable()->after('phone');
            $table->text('address')->nullable()->after('location');
            $table->string('city', 150)->nullable()->after('address');
            $table->string('state', 150)->nullable()->after('city');
            $table->string('postal_code', 50)->nullable()->after('state');
            $table->string('country', 150)->nullable()->after('postal_code');
            $table->string('tax_id', 100)->nullable()->after('country');
            $table->string('linkedin_url')->nullable()->after('tax_id');
            $table->unsignedSmallInteger('founded_year')->nullable()->after('linkedin_url');
            $table->text('description')->nullable()->after('founded_year');
        });
    }

    public function down(): void
    {
        Schema::table('companies', function (Blueprint $table) {
            $table->dropColumn([
                'website',
                'phone',
                'email',
                'address',
                'city',
                'state',
                'postal_code',
                'country',
                'tax_id',
                'linkedin_url',
                'founded_year',
                'description',
            ]);
        });
    }
};

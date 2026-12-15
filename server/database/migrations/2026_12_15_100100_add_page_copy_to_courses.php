<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Per-course overrides of the course details page text (Admin → Courses → Edit → Page text). */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('courses', 'page_copy')) {
            Schema::table('courses', function (Blueprint $table) {
                $table->json('page_copy')->nullable();
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('courses', 'page_copy')) {
            Schema::table('courses', function (Blueprint $table) {
                $table->dropColumn('page_copy');
            });
        }
    }
};

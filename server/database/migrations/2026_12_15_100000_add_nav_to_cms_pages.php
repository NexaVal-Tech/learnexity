<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Where a page-builder page appears in the website navbar:
 *   { placement: none|top|group, group: "Learn More", order: 0, label: "" }
 * NULL = the default (inside the "Learn More" dropdown) — see CmsPage::navSettings().
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('cms_pages') && ! Schema::hasColumn('cms_pages', 'nav')) {
            Schema::table('cms_pages', function (Blueprint $table) {
                $table->json('nav')->nullable()->after('sections');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('cms_pages', 'nav')) {
            Schema::table('cms_pages', function (Blueprint $table) {
                $table->dropColumn('nav');
            });
        }
    }
};

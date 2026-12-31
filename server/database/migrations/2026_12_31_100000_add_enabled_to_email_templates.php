<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** On/off switch per email (Website CMS → Emails). Off = that email is not sent. */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('email_templates') && ! Schema::hasColumn('email_templates', 'enabled')) {
            Schema::table('email_templates', function (Blueprint $table) {
                $table->boolean('enabled')->default(true)->after('key');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('email_templates', 'enabled')) {
            Schema::table('email_templates', function (Blueprint $table) {
                $table->dropColumn('enabled');
            });
        }
    }
};

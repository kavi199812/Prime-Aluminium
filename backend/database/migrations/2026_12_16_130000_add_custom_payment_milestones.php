<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Supports custom per-project milestone schedules (any number of stages & percentages
 * summing to 100%) and preserves the exact stage label on every issued payment receipt.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('projects', function (Blueprint $table) {
            $table->json('payment_milestones')->nullable()->after('scope_summary');
        });

        Schema::table('payments', function (Blueprint $table) {
            $table->string('milestone_label', 120)->nullable()->after('milestone_type');
        });
    }

    public function down(): void
    {
        Schema::table('payments', function (Blueprint $table) {
            $table->dropColumn('milestone_label');
        });
        Schema::table('projects', function (Blueprint $table) {
            $table->dropColumn('payment_milestones');
        });
    }
};

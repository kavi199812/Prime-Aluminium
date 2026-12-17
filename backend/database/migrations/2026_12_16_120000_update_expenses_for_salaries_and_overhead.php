<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Allows company-wide expenses (Employee Salaries, Utilities, Rent, Overhead)
 * without forcing a project_id, while keeping full project-level costing intact.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() === 'mysql' || DB::getDriverName() === 'mariadb') {
            DB::statement('ALTER TABLE expenses MODIFY project_id BIGINT UNSIGNED NULL');
            DB::statement("ALTER TABLE expenses MODIFY category VARCHAR(30) NOT NULL DEFAULT 'other'");
        } else {
            Schema::table('expenses', function (Blueprint $table) {
                $table->unsignedBigInteger('project_id')->nullable()->change();
                $table->string('category', 30)->default('other')->change();
            });
        }
    }

    public function down(): void
    {
        if (DB::getDriverName() === 'mysql' || DB::getDriverName() === 'mariadb') {
            DB::statement("ALTER TABLE expenses MODIFY category ENUM('material','labor','transport','other') NOT NULL");
        }
    }
};

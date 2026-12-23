<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Adds Variation Order support to quotations so additional work on an ongoing
 * project creates a linked Variation Quotation -> Variation Invoice without
 * ever altering previously issued invoices or overwriting original project scope.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('quotations', function (Blueprint $table) {
            $table->boolean('is_variation')->default(false)->after('is_external_word');
            $table->string('variation_title')->nullable()->after('is_variation');
            $table->text('scope_summary')->nullable()->after('variation_title');
        });
    }

    public function down(): void
    {
        Schema::table('quotations', function (Blueprint $table) {
            $table->dropColumn(['is_variation', 'variation_title', 'scope_summary']);
        });
    }
};

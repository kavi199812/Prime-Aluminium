<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * All currency columns are DECIMAL(15,2) (LKR). Financial tables (invoices,
 * payments, expenses) use soft deletes + void_reason; FKs are RESTRICT so
 * nothing financial can be removed by cascade.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sequences', function (Blueprint $table) {
            $table->id();
            $table->string('name')->unique(); // e.g. quotation:2026, receipt:2026, project:2026
            $table->unsignedBigInteger('last_value')->default(0);
            $table->timestamps();
        });

        Schema::create('customers', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('phone', 30)->nullable();
            $table->string('email')->nullable();
            $table->text('address')->nullable();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('projects', function (Blueprint $table) {
            $table->id();
            $table->string('project_code', 30)->unique(); // PA-2026-001
            $table->foreignId('customer_id')->constrained()->restrictOnDelete();
            $table->string('title');
            $table->text('scope_summary')->nullable();
            $table->decimal('total_value', 15, 2)->default(0);
            $table->enum('status', ['quoted', 'confirmed', 'in_progress', 'completed', 'cancelled'])->default('quoted');
            $table->date('start_date')->nullable();
            $table->date('end_date')->nullable();
            $table->timestamps();
            $table->softDeletes();
            $table->index('status');
        });

        Schema::create('quotations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained()->restrictOnDelete();
            $table->string('quote_number', 30)->unique(); // QT-2026-001
            $table->unsignedInteger('sequence_no');
            $table->date('issue_date');
            $table->date('valid_until')->nullable();
            $table->boolean('is_external_word')->default(false);
            $table->decimal('total_amount', 15, 2)->default(0);
            $table->text('terms_conditions')->nullable();
            $table->enum('status', ['draft', 'sent', 'approved', 'rejected'])->default('draft');
            $table->timestamps();
            $table->softDeletes();
            $table->index('sequence_no');
        });

        Schema::create('quotation_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('quotation_id')->constrained()->cascadeOnDelete(); // line items of a quote only
            $table->unsignedInteger('item_no');
            $table->string('dwg_no', 50)->nullable();
            $table->string('area')->nullable();
            $table->text('description');
            $table->string('unit', 20)->nullable();
            $table->decimal('qty', 10, 2);
            $table->decimal('rate', 15, 2);
            $table->decimal('amount', 15, 2);
            $table->timestamps();
            $table->unique(['quotation_id', 'item_no']);
        });

        Schema::create('invoices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained()->restrictOnDelete();
            // unique: one quotation converts to exactly one invoice (number reuse is 1:1)
            $table->foreignId('quotation_id')->unique()->constrained()->restrictOnDelete();
            $table->string('invoice_number', 30)->unique(); // INV-2026-001 (same sequence_no as quotation)
            $table->unsignedInteger('sequence_no');
            $table->date('issue_date');
            $table->date('due_date')->nullable();
            $table->decimal('total_amount', 15, 2);
            $table->decimal('paid_amount', 15, 2)->default(0);
            $table->enum('status', ['unpaid', 'partial', 'paid', 'void'])->default('unpaid');
            $table->text('void_reason')->nullable();
            $table->timestamps();
            $table->softDeletes();
            $table->index('status');
        });

        Schema::create('payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained()->restrictOnDelete();
            $table->foreignId('invoice_id')->nullable()->constrained()->restrictOnDelete(); // advance may precede invoice
            $table->string('receipt_number', 30)->unique(); // REC-2026-001
            $table->enum('milestone_type', ['advance_50', 'progress_30', 'final_20', 'custom']);
            $table->decimal('amount', 15, 2); // locked once issued
            $table->date('payment_date');
            $table->enum('payment_method', ['bank_transfer', 'cheque', 'cash']);
            $table->string('reference_no')->nullable();
            $table->enum('status', ['valid', 'void'])->default('valid');
            $table->text('void_reason')->nullable();
            $table->timestamps();
            $table->softDeletes();
            $table->index('status');
        });

        Schema::create('expenses', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained()->restrictOnDelete();
            $table->enum('category', ['material', 'labor', 'transport', 'other']);
            $table->string('vendor_or_worker')->nullable();
            $table->text('description')->nullable();
            $table->string('bill_no')->nullable();
            $table->decimal('amount', 15, 2);
            $table->date('expense_date');
            $table->enum('status', ['valid', 'void'])->default('valid');
            $table->text('void_reason')->nullable();
            $table->timestamps();
            $table->softDeletes();
            $table->index(['project_id', 'category']);
        });

        Schema::create('audit_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained()->restrictOnDelete();
            $table->string('action', 40);
            $table->string('model_type');
            $table->unsignedBigInteger('model_id');
            $table->json('old_values')->nullable();
            $table->json('new_values')->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->timestamp('created_at')->useCurrent();
            $table->index(['model_type', 'model_id']);
        });
    }

    public function down(): void
    {
        foreach (['audit_logs', 'expenses', 'payments', 'invoices', 'quotation_items', 'quotations', 'projects', 'customers', 'sequences'] as $t) {
            Schema::dropIfExists($t);
        }
    }
};

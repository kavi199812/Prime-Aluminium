<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('expense_attachments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('expense_id')->constrained('expenses')->cascadeOnDelete();
            $table->string('path');
            $table->string('original_name');
            $table->string('mime_type', 100)->nullable();
            $table->unsignedBigInteger('size_bytes')->default(0);
            $table->timestamps();

            $table->index('expense_id');
        });

        // Migrate any existing single-attachment rows into the new multi-attachment table.
        if (Schema::hasColumn('expenses', 'attachment_path')) {
            $existing = DB::table('expenses')->whereNotNull('attachment_path')->get();
            foreach ($existing as $row) {
                DB::table('expense_attachments')->insert([
                    'expense_id' => $row->id,
                    'path' => $row->attachment_path,
                    'original_name' => $row->attachment_name ?: basename($row->attachment_path),
                    'mime_type' => $row->attachment_mime,
                    'size_bytes' => 0,
                    'created_at' => $row->updated_at ?? now(),
                    'updated_at' => $row->updated_at ?? now(),
                ]);
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('expense_attachments');
    }
};

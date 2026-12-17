<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\FinancialRecord;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A Payment row is the issued Receipt. `amount` is locked on creation. */
class Payment extends Model
{
    use FinancialRecord, HasFactory;

    public const MILESTONES = ['advance_50', 'progress_30', 'final_20', 'custom'];
    public const METHODS = ['bank_transfer', 'cheque', 'cash'];

    protected $fillable = ['project_id', 'invoice_id', 'milestone_type', 'milestone_label', 'amount', 'payment_date', 'payment_method', 'reference_no'];

    protected function casts(): array
    {
        return ['amount' => 'decimal:2', 'payment_date' => 'date'];
    }

    public function lockedWhenIssued(): array
    {
        return ['amount', 'receipt_number', 'project_id', 'invoice_id', 'milestone_label'];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class);
    }
}

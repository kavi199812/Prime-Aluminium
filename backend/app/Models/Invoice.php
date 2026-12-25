<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\FinancialRecord;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Invoice extends Model
{
    use FinancialRecord, HasFactory;

    public const STATUSES = ['unpaid', 'partial', 'paid', 'void'];

    // Numbers, totals, paid_amount and status are set only by services — never from request input.
    protected $fillable = ['project_id', 'quotation_id', 'issue_date', 'due_date'];

    protected function casts(): array
    {
        return [
            'issue_date' => 'date',
            'due_date' => 'date',
            'total_amount' => 'decimal:2',
            'discount_amount' => 'decimal:2',
            'paid_amount' => 'decimal:2',
            'sequence_no' => 'integer',
        ];
    }

    public function lockedWhenIssued(): array
    {
        return ['project_id', 'quotation_id', 'invoice_number', 'sequence_no', 'total_amount'];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function quotation(): BelongsTo
    {
        return $this->belongsTo(Quotation::class);
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class);
    }
}

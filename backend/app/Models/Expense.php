<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\FinancialRecord;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Expense extends Model
{
    use FinancialRecord, HasFactory;

    public const CATEGORIES = ['material', 'labor', 'transport', 'salary', 'utilities', 'rent', 'other'];

    protected $fillable = ['project_id', 'category', 'vendor_or_worker', 'description', 'bill_no', 'amount', 'expense_date'];

    protected function casts(): array
    {
        return ['amount' => 'decimal:2', 'expense_date' => 'date'];
    }

    public function lockedWhenIssued(): array
    {
        return ['amount'];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function attachments(): HasMany
    {
        return $this->hasMany(ExpenseAttachment::class)->orderBy('id');
    }
}

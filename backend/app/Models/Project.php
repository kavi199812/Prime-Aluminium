<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Project extends Model
{
    use HasFactory, SoftDeletes;

    public const STATUSES = ['quoted', 'confirmed', 'in_progress', 'completed', 'cancelled'];

    // project_code is system-generated (NumberingService), never mass-assigned from input.
    protected $fillable = ['customer_id', 'title', 'scope_summary', 'payment_milestones', 'total_value', 'status', 'start_date', 'end_date'];

    protected function casts(): array
    {
        return [
            'total_value' => 'decimal:2',
            'start_date' => 'date',
            'end_date' => 'date',
            'payment_milestones' => 'array',
        ];
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function quotations(): HasMany
    {
        return $this->hasMany(Quotation::class);
    }

    public function invoices(): HasMany
    {
        return $this->hasMany(Invoice::class);
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class);
    }

    public function expenses(): HasMany
    {
        return $this->hasMany(Expense::class);
    }
}

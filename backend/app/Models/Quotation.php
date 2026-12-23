<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class Quotation extends Model
{
    use HasFactory, SoftDeletes;

    public const STATUSES = ['draft', 'sent', 'approved', 'rejected'];

    // quote_number / sequence_no / total_amount are system-generated.
    protected $fillable = [
        'project_id', 'issue_date', 'valid_until', 'is_external_word',
        'is_variation', 'variation_title', 'scope_summary', 'terms_conditions', 'status',
    ];

    protected function casts(): array
    {
        return [
            'issue_date' => 'date',
            'valid_until' => 'date',
            'is_external_word' => 'boolean',
            'is_variation' => 'boolean',
            'total_amount' => 'decimal:2',
            'sequence_no' => 'integer',
        ];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function items(): HasMany
    {
        return $this->hasMany(QuotationItem::class)->orderBy('item_no');
    }

    public function invoice(): HasOne
    {
        return $this->hasOne(Invoice::class);
    }
}

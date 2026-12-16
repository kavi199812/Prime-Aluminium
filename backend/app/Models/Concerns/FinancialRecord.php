<?php

declare(strict_types=1);

namespace App\Models\Concerns;

use App\Observers\AuditObserver;
use Illuminate\Database\Eloquent\SoftDeletes;
use InvalidArgumentException;
use LogicException;

/**
 * MUST be used by every financial model (Invoice, Payment, Receipt, Expense).
 *  - Audited via AuditObserver
 *  - Soft deletes only; forceDelete is blocked
 *  - Voiding requires a non-empty void_reason (model needs `status` + `void_reason` columns)
 *  - Fields returned by lockedWhenIssued() cannot change after the record is issued
 *    (override lockedWhenIssued(), e.g. Payment => ['amount']).
 */
trait FinancialRecord
{
    use SoftDeletes;

    /** Override per model: fields frozen once the record leaves 'draft'. */
    public function lockedWhenIssued(): array
    {
        return [];
    }

    public static function bootFinancialRecord(): void
    {
        static::observe(AuditObserver::class);

        static::forceDeleting(fn () => throw new LogicException('Financial records can never be hard-deleted.'));

        static::saving(function ($model) {
            if ($model->status === 'void' && blank($model->void_reason)) {
                throw new InvalidArgumentException('void_reason is mandatory when voiding a financial record.');
            }
        });

        static::updating(function ($model) {
            if ($model->getOriginal('status') === 'void') {
                throw new LogicException('Voided records are read-only.');
            }
            foreach ($model->lockedWhenIssued() as $field) {
                if ($model->isDirty($field) && $model->getOriginal('status') !== 'draft') {
                    throw new LogicException("{$field} is locked once issued.");
                }
            }
        });

        static::deleting(function ($model) {
            if (! $model->isForceDeleting() && blank($model->void_reason)) {
                throw new InvalidArgumentException('void_reason is mandatory before deleting a financial record.');
            }
        });
    }
}

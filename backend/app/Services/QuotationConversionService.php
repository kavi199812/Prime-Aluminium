<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Invoice;
use App\Models\Quotation;
use App\Support\Money;
use DomainException;
use Illuminate\Support\Facades\DB;

class QuotationConversionService
{
    public function __construct(private readonly NumberingService $numbering) {}

    /**
     * One atomic unit: lock quotation -> approve -> create invoice (same sequence_no)
     * -> recalculate project total_value as the sum of ALL non-void invoices on the project
     * (so Variation Orders accumulate cleanly instead of overwriting the original contract).
     */
    public function approveAndConvert(Quotation $quotation, array $data = []): Invoice
    {
        return DB::transaction(function () use ($quotation, $data): Invoice {
            $q = Quotation::query()->whereKey($quotation->id)->lockForUpdate()->firstOrFail();

            if (! in_array($q->status, ['draft', 'sent', 'approved'], true)) {
                throw new DomainException("A {$q->status} quotation cannot be converted.");
            }

            $project = $q->project()->lockForUpdate()->firstOrFail();
            if ($project->status === 'cancelled') {
                throw new DomainException('Cannot convert a quotation of a cancelled project.');
            }

            if ($q->status !== 'approved') {
                $q->status = 'approved';
                $q->save();
            }

            $invoice = $this->numbering->convertToInvoice($q, $data);

            // Sum all active (non-void) invoices on this project so original + variations accumulate accurately
            $combinedTotal = Money::norm(
                Invoice::query()
                    ->where('project_id', $project->id)
                    ->where('status', '!=', 'void')
                    ->sum('total_amount')
            );

            $project->total_value = $combinedTotal;
            if ($project->status === 'quoted') {
                $project->status = 'confirmed';
            } elseif ($project->status === 'completed' && $q->is_variation) {
                $project->status = 'in_progress';
            }
            $project->save();

            return $invoice;
        });
    }
}

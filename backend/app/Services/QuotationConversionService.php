<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Invoice;
use App\Models\Quotation;
use DomainException;
use Illuminate\Support\Facades\DB;

class QuotationConversionService
{
    public function __construct(private readonly NumberingService $numbering) {}

    /**
     * One atomic unit: lock quotation -> approve -> create invoice (same sequence_no)
     * -> set project value and move it to `confirmed`. Any failure rolls back everything,
     * including the quotation approval.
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

            $project->total_value = $q->total_amount;
            if ($project->status === 'quoted') {
                $project->status = 'confirmed';
            }
            $project->save();

            return $invoice;
        });
    }
}

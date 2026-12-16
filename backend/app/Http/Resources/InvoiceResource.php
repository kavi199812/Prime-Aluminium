<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Support\Money;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class InvoiceResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'project_id' => $this->project_id,
            'quotation_id' => $this->quotation_id,
            'invoice_number' => $this->invoice_number,
            'sequence_no' => $this->sequence_no,
            'issue_date' => $this->issue_date?->toDateString(),
            'due_date' => $this->due_date?->toDateString(),
            'total_amount' => Money::norm($this->total_amount),
            'paid_amount' => Money::norm($this->paid_amount),
            'outstanding' => bcsub(Money::norm($this->total_amount), Money::norm($this->paid_amount), 2),
            'status' => $this->status,
            'void_reason' => $this->void_reason,
            'project' => ProjectResource::make($this->whenLoaded('project')),
            'quotation' => QuotationResource::make($this->whenLoaded('quotation')),
            'payments' => PaymentResource::collection($this->whenLoaded('payments')),
        ];
    }
}

<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Support\Money;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PaymentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'receipt_number' => $this->receipt_number,
            'project_id' => $this->project_id,
            'invoice_id' => $this->invoice_id,
            'milestone_type' => $this->milestone_type,
            'milestone_label' => $this->milestone_label,
            'amount' => Money::norm($this->amount),
            'payment_date' => $this->payment_date?->toDateString(),
            'payment_method' => $this->payment_method,
            'reference_no' => $this->reference_no,
            'status' => $this->status,
            'void_reason' => $this->void_reason,
            'project' => ProjectResource::make($this->whenLoaded('project')),
            'invoice' => InvoiceResource::make($this->whenLoaded('invoice')),
        ];
    }
}

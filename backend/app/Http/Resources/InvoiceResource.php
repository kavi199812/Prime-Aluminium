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
        $total = Money::norm($this->total_amount);
        $discount = Money::norm($this->discount_amount ?? '0');
        $net = bcsub($total, $discount, 2);
        $paid = Money::norm($this->paid_amount);
        $outstanding = bcsub($net, $paid, 2);

        return [
            'id' => $this->id,
            'project_id' => $this->project_id,
            'quotation_id' => $this->quotation_id,
            'invoice_number' => $this->invoice_number,
            'sequence_no' => $this->sequence_no,
            'issue_date' => $this->issue_date?->toDateString(),
            'due_date' => $this->due_date?->toDateString(),
            'total_amount' => $total,
            'discount_amount' => $discount,
            'discount_reason' => $this->discount_reason,
            'net_amount' => $net,
            'paid_amount' => $paid,
            'outstanding' => bccomp($outstanding, '0', 2) < 0 ? '0.00' : $outstanding,
            'status' => $this->status,
            'void_reason' => $this->void_reason,
            'project' => ProjectResource::make($this->whenLoaded('project')),
            'quotation' => QuotationResource::make($this->whenLoaded('quotation')),
            'payments' => PaymentResource::collection($this->whenLoaded('payments')),
        ];
    }
}

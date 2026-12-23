<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Support\Money;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class QuotationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'project_id' => $this->project_id,
            'quote_number' => $this->quote_number,
            'sequence_no' => $this->sequence_no,
            'issue_date' => $this->issue_date?->toDateString(),
            'valid_until' => $this->valid_until?->toDateString(),
            'is_external_word' => $this->is_external_word,
            'is_variation' => (bool) $this->is_variation,
            'variation_title' => $this->variation_title,
            'scope_summary' => $this->scope_summary,
            'total_amount' => Money::norm($this->total_amount),
            'terms_conditions' => $this->terms_conditions,
            'status' => $this->status,
            'items' => $this->whenLoaded('items', fn () => $this->items->map(fn ($i) => [
                'item_no' => $i->item_no, 'dwg_no' => $i->dwg_no, 'area' => $i->area, 'description' => $i->description,
                'unit' => $i->unit, 'qty' => Money::norm($i->qty), 'rate' => Money::norm($i->rate), 'amount' => Money::norm($i->amount),
            ])),
            'project' => ProjectResource::make($this->whenLoaded('project')),
            'invoice' => InvoiceResource::make($this->whenLoaded('invoice')),
        ];
    }
}

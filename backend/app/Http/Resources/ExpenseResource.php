<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Support\Money;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ExpenseResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'project_id' => $this->project_id,
            'category' => $this->category,
            'vendor_or_worker' => $this->vendor_or_worker,
            'description' => $this->description,
            'bill_no' => $this->bill_no,
            'has_attachment' => ! empty($this->attachment_path),
            'attachment_name' => $this->attachment_name,
            'attachment_mime' => $this->attachment_mime,
            'amount' => Money::norm($this->amount),
            'expense_date' => $this->expense_date?->toDateString(),
            'status' => $this->status,
            'void_reason' => $this->void_reason,
            'project' => ProjectResource::make($this->whenLoaded('project')),
        ];
    }
}

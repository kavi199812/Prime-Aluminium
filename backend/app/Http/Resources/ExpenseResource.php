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
        $attachments = $this->relationLoaded('attachments')
            ? $this->attachments->map(fn ($att) => [
                'id' => $att->id,
                'name' => $att->original_name,
                'mime_type' => $att->mime_type,
                'size_bytes' => $att->size_bytes,
                'created_at' => $att->created_at?->toIso8601String(),
            ])->values()->all()
            : [];

        $hasAttachment = count($attachments) > 0 || ! empty($this->attachment_path);

        return [
            'id' => $this->id,
            'project_id' => $this->project_id,
            'category' => $this->category,
            'vendor_or_worker' => $this->vendor_or_worker,
            'description' => $this->description,
            'bill_no' => $this->bill_no,
            'has_attachment' => $hasAttachment,
            'attachments_count' => count($attachments),
            'attachments' => $attachments,
            'attachment_name' => $attachments[0]['name'] ?? $this->attachment_name,
            'attachment_mime' => $attachments[0]['mime_type'] ?? $this->attachment_mime,
            'amount' => Money::norm($this->amount),
            'expense_date' => $this->expense_date?->toDateString(),
            'status' => $this->status,
            'void_reason' => $this->void_reason,
            'project' => ProjectResource::make($this->whenLoaded('project')),
        ];
    }
}

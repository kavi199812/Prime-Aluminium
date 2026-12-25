<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Support\Money;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProjectResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $data = [
            'id' => $this->id,
            'project_code' => $this->project_code,
            'title' => $this->title,
            'scope_summary' => $this->scope_summary,
            'payment_milestones' => $this->payment_milestones,
            'status' => $this->status,
            'total_value' => Money::norm($this->total_value),
            'start_date' => $this->start_date?->toDateString(),
            'end_date' => $this->end_date?->toDateString(),
            'customer' => CustomerResource::make($this->whenLoaded('customer')),
        ];

        // Policy-gated: estimators never receive these keys at all (not even null).
        if ($request->user()->can('viewFinancials', $this->resource)
            && array_key_exists('total_expenses', $this->resource->getAttributes())) {
            $value = Money::norm($this->total_value);
            $discount = Money::norm($this->total_discount ?? '0');
            $netValue = bcsub($value, $discount, 2);
            $expenses = Money::norm($this->total_expenses);
            $paid = Money::norm($this->paid_amount);
            $pending = bcsub($netValue, $paid, 2);

            $data += [
                'discount_amount' => $discount,
                'net_value' => $netValue,
                'total_expenses' => $expenses,
                'paid_amount' => $paid,
                'pending_receivable' => bccomp($pending, '0', 2) < 0 ? '0.00' : $pending,
                'net_profit' => bcsub($netValue, $expenses, 2),
            ];
        }

        return $data;
    }
}

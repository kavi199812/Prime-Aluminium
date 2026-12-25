<?php

declare(strict_types=1);

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ApplyInvoiceDiscountRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('applyDiscount', $this->route('invoice'));
    }

    public function rules(): array
    {
        return [
            'amount' => ['required', 'numeric', 'decimal:0,2', 'min:0.01', 'max:9999999999999.99'],
            'discount_reason' => ['required', 'string', 'min:5', 'max:1000'],
        ];
    }
}

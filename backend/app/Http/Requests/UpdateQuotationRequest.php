<?php

declare(strict_types=1);

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Header-only edits. Amounts/items/numbers are immutable after creation; approval happens only via convert-to-invoice. */
class UpdateQuotationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('update', $this->route('quotation'));
    }

    public function rules(): array
    {
        return [
            'valid_until' => ['sometimes', 'nullable', 'date'],
            'terms_conditions' => ['sometimes', 'nullable', 'string', 'max:10000'],
            'status' => ['sometimes', Rule::in(['draft', 'sent', 'approved', 'rejected'])],
        ];
    }
}

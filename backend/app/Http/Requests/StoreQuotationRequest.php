<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Models\Quotation;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Two modes:
 *  - External Word Mode  (is_external_word = true):  lump-sum total_amount + scope_summary, no items
 *  - Itemized Builder    (is_external_word = false): items[] required; total computed server-side
 */
class StoreQuotationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('create', Quotation::class);
    }

    private function wordMode(): bool
    {
        return $this->boolean('is_external_word');
    }

    public function rules(): array
    {
        $word = $this->wordMode();

        return [
            'project_id' => ['required', 'integer', Rule::exists('projects', 'id')->whereNull('deleted_at')],
            'issue_date' => ['required', 'date'],
            'valid_until' => ['nullable', 'date', 'after_or_equal:issue_date'],
            'is_external_word' => ['required', 'boolean'],
            'is_variation' => ['sometimes', 'boolean'],
            'variation_title' => ['nullable', 'string', 'max:255'],
            'terms_conditions' => ['nullable', 'string', 'max:10000'],
            'status' => ['sometimes', Rule::in(['draft', 'sent'])],

            // Word mode
            'total_amount' => [Rule::requiredIf($word), Rule::prohibitedIf(! $word), 'numeric', 'decimal:0,2', 'min:0.01', 'max:9999999999999.99'],
            'scope_summary' => [Rule::requiredIf($word), Rule::prohibitedIf(! $word), 'string', 'max:5000'],

            // Itemized mode (supports both Qty × Rate rows and Fixed/Unit lump-sum rows)
            'items' => [Rule::requiredIf(! $word), Rule::prohibitedIf($word), 'array', 'min:1', 'max:500'],
            'items.*.dwg_no' => ['nullable', 'string', 'max:50'],
            'items.*.area' => ['nullable', 'string', 'max:255'],
            'items.*.description' => ['required', 'string', 'max:4000'],
            'items.*.unit' => ['nullable', 'string', 'max:30'],
            'items.*.qty' => ['nullable', 'numeric', 'decimal:0,2', 'min:0', 'max:99999999.99'],
            'items.*.rate' => ['nullable', 'numeric', 'decimal:0,2', 'min:0', 'max:9999999999999.99'],
            'items.*.amount' => ['nullable', 'numeric', 'decimal:0,2', 'min:0.01', 'max:9999999999999.99'],
        ];
    }

    public function after(): array
    {
        return [
            function (\Illuminate\Validation\Validator $validator): void {
                if ($this->wordMode()) {
                    return;
                }
                foreach ((array) $this->input('items', []) as $idx => $item) {
                    $qty = is_numeric($item['qty'] ?? null) ? (string) $item['qty'] : '0';
                    $rate = is_numeric($item['rate'] ?? null) ? (string) $item['rate'] : '0';
                    $amount = is_numeric($item['amount'] ?? null) ? (string) $item['amount'] : '0';

                    $hasQtyRate = bccomp($qty, '0', 2) > 0 && bccomp($rate, '0', 2) > 0;
                    $hasFixedAmount = bccomp($amount, '0', 2) > 0;

                    if (! $hasQtyRate && ! $hasFixedAmount) {
                        $validator->errors()->add(
                            "items.{$idx}.rate",
                            'Each item must have either Qty & Rate (> 0) or a fixed Total Value (> 0).'
                        );
                    }
                }
            },
        ];
    }
}

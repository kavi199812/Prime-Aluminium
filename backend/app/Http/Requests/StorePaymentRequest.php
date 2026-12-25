<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Models\Payment;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StorePaymentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('create', Payment::class);
    }

    public function rules(): array
    {
        return [
            'project_id' => ['required', 'integer', Rule::exists('projects', 'id')->whereNull('deleted_at')],
            'invoice_id' => ['nullable', 'integer', Rule::exists('invoices', 'id')->whereNull('deleted_at')],
            'milestone_type' => ['required', Rule::in(Payment::MILESTONES)],
            'milestone_label' => ['nullable', 'string', 'max:120'],
            'amount' => ['required', 'numeric', 'decimal:0,2', 'min:0.01', 'max:9999999999999.99'],
            'payment_date' => ['required', 'date', 'before_or_equal:today'],
            'payment_method' => ['required', Rule::in(Payment::METHODS)],
            'reference_no' => [Rule::requiredIf(fn () => $this->input('payment_method') !== 'cash'), 'nullable', 'string', 'max:255'],
            'waive_remaining' => ['sometimes', 'boolean'],
            'discount_reason' => [Rule::requiredIf(fn () => (bool) $this->input('waive_remaining')), 'nullable', 'string', 'min:5', 'max:1000'],
        ];
    }
}

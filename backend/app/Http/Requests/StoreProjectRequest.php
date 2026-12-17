<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Models\Project;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreProjectRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('create', Project::class);
    }

    /** total_value is intentionally not accepted: it is set when a quotation is converted. */
    public function rules(): array
    {
        return [
            'customer_id' => ['required', 'integer', Rule::exists('customers', 'id')->whereNull('deleted_at')],
            'title' => ['required', 'string', 'max:255'],
            'scope_summary' => ['nullable', 'string', 'max:5000'],
            'payment_milestones' => ['nullable', 'array', 'min:1', 'max:12'],
            'payment_milestones.*.label' => ['required_with:payment_milestones', 'string', 'max:100'],
            'payment_milestones.*.percentage' => ['required_with:payment_milestones', 'numeric', 'min:0.01', 'max:100'],
            'payment_milestones.*.description' => ['nullable', 'string', 'max:255'],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date', 'after_or_equal:start_date'],
        ];
    }
}

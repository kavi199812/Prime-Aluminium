<?php

declare(strict_types=1);

namespace App\Http\Requests;

class UpdateCustomerRequest extends StoreCustomerRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('update', $this->route('customer'));
    }

    public function rules(): array
    {
        return array_map(fn ($r) => ['sometimes', ...$r], parent::rules());
    }
}

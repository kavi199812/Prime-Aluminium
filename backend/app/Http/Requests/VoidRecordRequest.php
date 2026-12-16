<?php

declare(strict_types=1);

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

/** Shared by payments/{payment}/void and expenses/{expense}/void. */
class VoidRecordRequest extends FormRequest
{
    public function authorize(): bool
    {
        $record = $this->route('payment') ?? $this->route('expense');

        return $record !== null && $this->user()->can('void', $record);
    }

    public function rules(): array
    {
        return ['void_reason' => ['required', 'string', 'min:5', 'max:1000']];
    }
}

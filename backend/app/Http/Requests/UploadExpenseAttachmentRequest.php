<?php

declare(strict_types=1);

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UploadExpenseAttachmentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('uploadAttachment', $this->route('expense'));
    }

    public function rules(): array
    {
        return [
            'attachment' => ['required_without:attachments', 'file', 'mimes:pdf,jpg,jpeg,png,webp', 'max:5120'],
            'attachments' => ['required_without:attachment', 'array', 'min:1', 'max:10'],
            'attachments.*' => ['file', 'mimes:pdf,jpg,jpeg,png,webp', 'max:5120'],
        ];
    }
}

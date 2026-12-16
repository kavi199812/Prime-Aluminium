<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Models\Project;
use Illuminate\Validation\Rule;

class UpdateProjectRequest extends StoreProjectRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('update', $this->route('project'));
    }

    public function rules(): array
    {
        return [
            ...array_map(fn ($r) => ['sometimes', ...$r], parent::rules()),
            'status' => ['sometimes', 'required', Rule::in(Project::STATUSES)],
        ];
    }
}

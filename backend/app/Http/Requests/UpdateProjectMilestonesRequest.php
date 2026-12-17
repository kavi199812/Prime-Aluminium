<?php

declare(strict_types=1);

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class UpdateProjectMilestonesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('updateMilestones', $this->route('project'));
    }

    public function rules(): array
    {
        return [
            'payment_milestones' => ['required', 'array', 'min:1', 'max:12'],
            'payment_milestones.*.label' => ['required', 'string', 'max:100'],
            'payment_milestones.*.percentage' => ['required', 'numeric', 'min:0.01', 'max:100'],
            'payment_milestones.*.description' => ['nullable', 'string', 'max:255'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $v) {
            $stages = $this->input('payment_milestones');
            if (! is_array($stages) || $stages === []) {
                return;
            }
            $sum = '0.00';
            foreach ($stages as $stage) {
                $pct = $stage['percentage'] ?? null;
                if (is_numeric($pct)) {
                    $sum = bcadd($sum, (string) $pct, 2);
                }
            }
            if (bccomp($sum, '100.00', 2) !== 0) {
                $v->errors()->add('payment_milestones', "Milestone stage percentages must total 100% (currently {$sum}%).");
            }
        });
    }
}

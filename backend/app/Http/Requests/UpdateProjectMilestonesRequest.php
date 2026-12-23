<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Models\Project;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class UpdateProjectMilestonesRequest extends FormRequest
{
    private const DEFAULT_STAGES = [
        ['label' => 'Advance Payment', 'percentage' => 50],
        ['label' => 'Progress Payment', 'percentage' => 30],
        ['label' => 'Final Payment', 'percentage' => 20],
    ];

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

            // 1. Total must equal 100.00%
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

            // 2. Paid stages are immutable (locked) unless their receipt is voided
            /** @var Project|null $project */
            $project = $this->route('project');
            if (! $project) {
                return;
            }

            $existing = is_array($project->payment_milestones) && count($project->payment_milestones) > 0
                ? $project->payment_milestones
                : self::DEFAULT_STAGES;

            $validPayments = $project->payments()->where('status', 'valid')->get(['milestone_type', 'milestone_label']);
            if ($validPayments->isEmpty()) {
                return;
            }

            foreach ($existing as $idx => $oldStage) {
                $oldLabel = (string) ($oldStage['label'] ?? '');
                $oldPct = (float) ($oldStage['percentage'] ?? 0);
                $expectedFormatted = "{$oldLabel} ({$oldPct}%)";

                $isPaid = $validPayments->contains(function ($p) use ($idx, $expectedFormatted, $oldLabel) {
                    if ($p->milestone_label !== null) {
                        return $p->milestone_label === $expectedFormatted || str_starts_with($p->milestone_label, $oldLabel.' (');
                    }

                    return ($idx === 0 && $p->milestone_type === 'advance_50')
                        || ($idx === 1 && $p->milestone_type === 'progress_30')
                        || ($idx === 2 && $p->milestone_type === 'final_20');
                });

                if (! $isPaid) {
                    continue;
                }

                $submitted = $stages[$idx] ?? null;
                $sameLabel = is_array($submitted) && trim((string) ($submitted['label'] ?? '')) === trim($oldLabel);
                $samePct = is_array($submitted)
                    && is_numeric($submitted['percentage'] ?? null)
                    && bccomp((string) $submitted['percentage'], (string) $oldPct, 2) === 0;

                if (! $sameLabel || ! $samePct) {
                    $stageNo = $idx + 1;
                    $v->errors()->add(
                        'payment_milestones',
                        "Stage #{$stageNo} ({$oldLabel} - {$oldPct}%) is already paid and locked."
                    );
                }
            }
        });
    }
}

<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreProjectRequest;
use App\Http\Requests\UpdateProjectMilestonesRequest;
use App\Http\Requests\UpdateProjectRequest;
use App\Http\Requests\UpdateProjectStatusRequest;
use App\Http\Resources\ProjectResource;
use App\Models\Project;
use App\Services\NumberingService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;

class ProjectController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', Project::class);

        $query = Project::query()->with('customer')
            ->when($request->query('status'), fn ($q, $s) => $q->where('status', $s))
            ->when($request->query('customer_id'), fn ($q, $c) => $q->where('customer_id', $c))
            ->when($request->query('search'), function ($q, $s) {
                $like = '%'.addcslashes((string) $s, '%_\\').'%';
                $q->where(fn ($w) => $w->where('title', 'like', $like)->orWhere('project_code', 'like', $like));
            })
            ->latest('id');

        // Aggregates are only computed for roles allowed to see them (estimator: never queried, never sent).
        if (Gate::allows('viewFinancials', Project::class)) {
            $this->withFinancials($query);
        }

        return ProjectResource::collection($query->paginate(25));
    }

    public function store(StoreProjectRequest $request, NumberingService $numbering): JsonResponse
    {
        $project = $numbering->createProject($request->validated());

        return ProjectResource::make($project->load('customer'))->response()->setStatusCode(201);
    }

    public function show(Project $project): ProjectResource
    {
        $this->authorize('view', $project);

        $query = Project::query()->with('customer')->whereKey($project->id);
        if (Gate::allows('viewFinancials', Project::class)) {
            $this->withFinancials($query);
        }

        return ProjectResource::make($query->firstOrFail());
    }

    public function update(UpdateProjectRequest $request, Project $project): ProjectResource
    {
        $project->update($request->validated());

        return ProjectResource::make($project->load('customer'));
    }

    public function updateStatus(UpdateProjectStatusRequest $request, Project $project): ProjectResource
    {
        $project->update(['status' => $request->validated('status')]);

        $query = Project::query()->with('customer')->whereKey($project->id);
        if (Gate::allows('viewFinancials', Project::class)) {
            $this->withFinancials($query);
        }

        return ProjectResource::make($query->firstOrFail());
    }

    public function updateMilestones(UpdateProjectMilestonesRequest $request, Project $project): ProjectResource
    {
        $project->update(['payment_milestones' => $request->validated('payment_milestones')]);

        return ProjectResource::make($project->load('customer'));
    }

    /** Only VALID (non-void) payments/expenses/invoice discounts count; soft-deleted rows are excluded by the relation scopes. */
    private function withFinancials(Builder $query): void
    {
        $query->withSum(['expenses as total_expenses' => fn ($q) => $q->where('status', 'valid')], 'amount')
            ->withSum(['payments as paid_amount' => fn ($q) => $q->where('status', 'valid')], 'amount')
            ->withSum(['invoices as total_discount' => fn ($q) => $q->where('status', '!=', 'void')], 'discount_amount');
    }
}

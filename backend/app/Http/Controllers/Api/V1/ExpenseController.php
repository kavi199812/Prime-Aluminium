<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreExpenseRequest;
use App\Http\Requests\VoidRecordRequest;
use App\Http\Resources\ExpenseResource;
use App\Models\Expense;
use DomainException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;

class ExpenseController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', Expense::class);

        return ExpenseResource::collection(
            Expense::query()
                ->with('project.customer')
                ->when($request->query('project_id'), fn ($q, $p) => $q->where('project_id', $p))
                ->when($request->query('category'), fn ($q, $c) => $q->where('category', $c))
                ->when($request->query('status'), fn ($q, $s) => $q->where('status', $s))
                ->latest('id')->paginate(25)
        );
    }

    public function store(StoreExpenseRequest $request): JsonResponse
    {
        $expense = Expense::create([...$request->validated(), 'status' => 'valid']);

        return ExpenseResource::make($expense)->response()->setStatusCode(201);
    }

    public function show(Expense $expense): ExpenseResource
    {
        $this->authorize('view', $expense);

        return ExpenseResource::make($expense);
    }

    public function void(VoidRecordRequest $request, Expense $expense): ExpenseResource
    {
        $voided = DB::transaction(function () use ($request, $expense): Expense {
            $e = Expense::query()->whereKey($expense->id)->lockForUpdate()->firstOrFail();
            if ($e->status === 'void') {
                throw new DomainException('Expense is already void.');
            }
            $e->status = 'void';
            $e->void_reason = $request->validated('void_reason');
            $e->save();

            return $e;
        });

        return ExpenseResource::make($voided);
    }
}

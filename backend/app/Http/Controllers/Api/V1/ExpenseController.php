<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreExpenseRequest;
use App\Http\Requests\UploadExpenseAttachmentRequest;
use App\Http\Requests\VoidRecordRequest;
use App\Http\Resources\ExpenseResource;
use App\Models\Expense;
use App\Support\Money;
use DomainException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ExpenseController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', Expense::class);

        $from = $request->query('from');
        $to = $request->query('to');

        $query = Expense::query()
            ->with('project.customer')
            ->when($request->query('project_id'), fn ($q, $p) => $q->where('project_id', $p))
            ->when($request->query('scope') === 'general', fn ($q) => $q->whereNull('project_id'))
            ->when($request->query('scope') === 'project', fn ($q) => $q->whereNotNull('project_id'))
            ->when($request->query('category'), fn ($q, $c) => $q->where('category', $c))
            ->when($request->query('status'), fn ($q, $s) => $q->where('status', $s))
            ->when($from, fn ($q) => $q->whereDate('expense_date', '>=', $from))
            ->when($to, fn ($q) => $q->whereDate('expense_date', '<=', $to))
            ->latest('expense_date')
            ->latest('id');

        $monthStart = now()->startOfMonth()->toDateString();
        $monthEnd = now()->endOfMonth()->toDateString();

        $expBase = fn () => DB::table('expenses')
            ->whereNull('deleted_at')
            ->where('status', 'valid')
            ->when($from, fn ($q) => $q->whereDate('expense_date', '>=', $from))
            ->when($to, fn ($q) => $q->whereDate('expense_date', '<=', $to));

        $summary = [
            'total_valid' => Money::norm($expBase()->sum('amount')),
            'salaries_this_month' => Money::norm(
                DB::table('expenses')
                    ->whereNull('deleted_at')
                    ->where('status', 'valid')
                    ->where('category', 'salary')
                    ->whereBetween('expense_date', [$monthStart, $monthEnd])
                    ->sum('amount')
            ),
            'salaries_total' => Money::norm($expBase()->where('category', 'salary')->sum('amount')),
            'project_costs' => Money::norm($expBase()->whereNotNull('project_id')->sum('amount')),
            'company_overhead' => Money::norm($expBase()->whereNull('project_id')->where('category', '!=', 'salary')->sum('amount')),
        ];

        return ExpenseResource::collection($query->paginate(50))->additional(['summary' => $summary]);
    }

    public function store(StoreExpenseRequest $request): JsonResponse
    {
        $data = array_diff_key($request->validated(), ['attachment' => true]);
        $expense = new Expense($data);
        $expense->status = 'valid';

        if ($request->hasFile('attachment')) {
            $this->attachFile($expense, $request->file('attachment'));
        }

        $expense->save();

        return ExpenseResource::make($expense->load('project.customer'))->response()->setStatusCode(201);
    }

    public function show(Expense $expense): ExpenseResource
    {
        $this->authorize('view', $expense);

        return ExpenseResource::make($expense->load('project.customer'));
    }

    public function uploadAttachment(UploadExpenseAttachmentRequest $request, Expense $expense): ExpenseResource
    {
        $updated = DB::transaction(function () use ($request, $expense): Expense {
            $e = Expense::query()->whereKey($expense->id)->lockForUpdate()->firstOrFail();
            if ($e->status === 'void') {
                throw new DomainException('Cannot attach a bill to a voided expense.');
            }

            $oldPath = $e->attachment_path;
            $this->attachFile($e, $request->file('attachment'));
            $e->save();

            if ($oldPath && $oldPath !== $e->attachment_path) {
                Storage::disk('local')->delete($oldPath);
            }

            return $e;
        });

        return ExpenseResource::make($updated->load('project.customer'));
    }

    public function attachment(Expense $expense): StreamedResponse
    {
        $this->authorize('view', $expense);

        if (empty($expense->attachment_path) || ! Storage::disk('local')->exists($expense->attachment_path)) {
            abort(404, 'No bill attachment found for this expense.');
        }

        $safeName = $expense->attachment_name ?: basename($expense->attachment_path);

        return Storage::disk('local')->response($expense->attachment_path, $safeName, [
            'Content-Type' => $expense->attachment_mime ?: 'application/octet-stream',
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, max-age=3600',
        ]);
    }

    private function attachFile(Expense $expense, UploadedFile $file): void
    {
        $path = $file->store('expense-bills/'.now()->format('Y/m'), 'local');
        $cleanName = preg_replace('/[^\w.\-\s()]+/u', '_', (string) $file->getClientOriginalName()) ?: 'supplier-bill';

        $expense->attachment_path = $path;
        $expense->attachment_name = mb_substr($cleanName, 0, 200);
        $expense->attachment_mime = $file->getMimeType() ?: $file->getClientMimeType();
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

        return ExpenseResource::make($voided->load('project.customer'));
    }
}

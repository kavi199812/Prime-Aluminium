<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreExpenseRequest;
use App\Http\Requests\UploadExpenseAttachmentRequest;
use App\Http\Requests\VoidRecordRequest;
use App\Http\Resources\ExpenseResource;
use App\Models\AuditLog;
use App\Models\Expense;
use App\Models\ExpenseAttachment;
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
    private const MAX_ATTACHMENTS_PER_EXPENSE = 10;

    public function index(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', Expense::class);

        $from = $request->query('from');
        $to = $request->query('to');

        $query = Expense::query()
            ->with(['project.customer', 'attachments'])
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
        $files = $this->collectUploadedFiles($request);

        $expense = DB::transaction(function () use ($request, $files): Expense {
            $data = array_diff_key($request->validated(), ['attachment' => true, 'attachments' => true]);
            $expense = new Expense($data);
            $expense->status = 'valid';
            $expense->save();

            foreach ($files as $file) {
                $this->storeAttachmentRow($expense, $file);
            }

            return $expense;
        });

        return ExpenseResource::make($expense->load(['project.customer', 'attachments']))->response()->setStatusCode(201);
    }

    public function show(Expense $expense): ExpenseResource
    {
        $this->authorize('view', $expense);

        return ExpenseResource::make($expense->load(['project.customer', 'attachments']));
    }

    public function uploadAttachment(UploadExpenseAttachmentRequest $request, Expense $expense): ExpenseResource
    {
        $files = $this->collectUploadedFiles($request);

        $updated = DB::transaction(function () use ($request, $expense, $files): Expense {
            $e = Expense::query()->whereKey($expense->id)->lockForUpdate()->firstOrFail();
            if ($e->status === 'void') {
                throw new DomainException('Cannot attach bills to a voided expense.');
            }

            $existingCount = $e->attachments()->count();
            if ($existingCount + count($files) > self::MAX_ATTACHMENTS_PER_EXPENSE) {
                throw new DomainException('An expense can have at most '.self::MAX_ATTACHMENTS_PER_EXPENSE.' bill attachments.');
            }

            $addedNames = [];
            foreach ($files as $file) {
                $att = $this->storeAttachmentRow($e, $file);
                $addedNames[] = $att->original_name;
            }

            AuditLog::create([
                'user_id' => $request->user()?->id,
                'action' => 'updated',
                'model_type' => Expense::class,
                'model_id' => $e->id,
                'old_values' => ['attachments_count' => $existingCount],
                'new_values' => ['attachments_added' => $addedNames, 'attachments_count' => $existingCount + count($addedNames)],
                'ip_address' => $request->ip(),
            ]);

            return $e;
        });

        return ExpenseResource::make($updated->load(['project.customer', 'attachments']));
    }

    /** Legacy single-attachment URL — serves the first attachment cleanly. */
    public function attachment(Expense $expense): StreamedResponse
    {
        $this->authorize('view', $expense);

        $first = $expense->attachments()->first();
        if ($first) {
            return $this->streamAttachment($first->path, $first->original_name, $first->mime_type);
        }

        if (! empty($expense->attachment_path)) {
            return $this->streamAttachment($expense->attachment_path, $expense->attachment_name, $expense->attachment_mime);
        }

        abort(404, 'No bill attachment found for this expense.');
    }

    public function showAttachment(Expense $expense, ExpenseAttachment $attachment): StreamedResponse
    {
        $this->authorize('view', $expense);

        if ((int) $attachment->expense_id !== (int) $expense->id) {
            abort(404, 'Attachment does not belong to this expense.');
        }

        return $this->streamAttachment($attachment->path, $attachment->original_name, $attachment->mime_type);
    }

    public function destroyAttachment(Request $request, Expense $expense, ExpenseAttachment $attachment): ExpenseResource
    {
        $this->authorize('uploadAttachment', $expense);

        if ((int) $attachment->expense_id !== (int) $expense->id) {
            abort(404, 'Attachment does not belong to this expense.');
        }

        $updated = DB::transaction(function () use ($request, $expense, $attachment): Expense {
            $e = Expense::query()->whereKey($expense->id)->lockForUpdate()->firstOrFail();
            if ($e->status === 'void') {
                throw new DomainException('Cannot modify attachments on a voided expense.');
            }

            $path = $attachment->path;
            $name = $attachment->original_name;
            $attachment->delete();

            if ($path) {
                Storage::disk('local')->delete($path);
            }

            AuditLog::create([
                'user_id' => $request->user()?->id,
                'action' => 'updated',
                'model_type' => Expense::class,
                'model_id' => $e->id,
                'old_values' => ['attachment_removed' => $name],
                'new_values' => ['attachments_count' => $e->attachments()->count()],
                'ip_address' => $request->ip(),
            ]);

            return $e;
        });

        return ExpenseResource::make($updated->load(['project.customer', 'attachments']));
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

        return ExpenseResource::make($voided->load(['project.customer', 'attachments']));
    }

    /** @return array<int, UploadedFile> */
    private function collectUploadedFiles(Request $request): array
    {
        $files = [];
        if ($request->hasFile('attachments')) {
            foreach ((array) $request->file('attachments') as $f) {
                if ($f instanceof UploadedFile) {
                    $files[] = $f;
                }
            }
        }
        if ($request->hasFile('attachment')) {
            $single = $request->file('attachment');
            if ($single instanceof UploadedFile) {
                $files[] = $single;
            }
        }

        return $files;
    }

    private function storeAttachmentRow(Expense $expense, UploadedFile $file): ExpenseAttachment
    {
        $path = $file->store('expense-bills/'.now()->format('Y/m'), 'local');
        $cleanName = preg_replace('/[^\w.\-\s()]+/u', '_', (string) $file->getClientOriginalName()) ?: 'supplier-bill';

        return $expense->attachments()->create([
            'path' => $path,
            'original_name' => mb_substr($cleanName, 0, 200),
            'mime_type' => $file->getMimeType() ?: $file->getClientMimeType(),
            'size_bytes' => (int) ($file->getSize() ?: 0),
        ]);
    }

    private function streamAttachment(string $path, ?string $name, ?string $mime): StreamedResponse
    {
        if (! Storage::disk('local')->exists($path)) {
            abort(404, 'Bill file could not be found on storage.');
        }

        return Storage::disk('local')->response($path, $name ?: basename($path), [
            'Content-Type' => $mime ?: 'application/octet-stream',
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, max-age=3600',
        ]);
    }
}

<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\ConvertToInvoiceRequest;
use App\Http\Requests\StoreQuotationRequest;
use App\Http\Requests\UpdateQuotationRequest;
use App\Http\Resources\InvoiceResource;
use App\Http\Resources\QuotationResource;
use App\Models\Project;
use App\Models\Quotation;
use App\Services\DocumentPdfService;
use App\Services\NumberingService;
use App\Services\QuotationConversionService;
use DomainException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;

class QuotationController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', Quotation::class);

        $q = Quotation::query()
            ->with(['project.customer', 'invoice'])
            ->when($request->query('project_id'), fn ($q, $p) => $q->where('project_id', $p))
            ->when($request->query('status'), fn ($q, $s) => $q->where('status', $s))
            ->latest('id');

        return QuotationResource::collection($q->paginate(25));
    }

    public function store(StoreQuotationRequest $request, NumberingService $numbering): JsonResponse
    {
        $data = $request->validated();
        $project = Project::findOrFail($data['project_id']);

        $quotation = DB::transaction(function () use ($numbering, $project, $data) {
            // Only update the main project scope_summary for non-variation Word quotations so variations never overwrite original scope.
            if (isset($data['scope_summary']) && empty($data['is_variation']) && blank($project->scope_summary)) {
                $project->update(['scope_summary' => $data['scope_summary']]);
            }

            return $numbering->createQuotation($project, $data, $data['items'] ?? []);
        });

        return QuotationResource::make($quotation->load('items'))->response()->setStatusCode(201);
    }

    public function show(Quotation $quotation): QuotationResource
    {
        $this->authorize('view', $quotation);

        return QuotationResource::make($quotation->load(['items', 'project.customer', 'invoice']));
    }

    public function pdf(Quotation $quotation, DocumentPdfService $pdfService): Response
    {
        $this->authorize('view', $quotation);

        $pdf = $pdfService->quotationPdf($quotation);

        return response($pdf->output(), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'inline; filename="'.$quotation->quote_number.'.pdf"',
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, max-age=0, must-revalidate',
        ]);
    }

    public function update(UpdateQuotationRequest $request, Quotation $quotation): QuotationResource
    {
        if (! in_array($quotation->status, ['draft', 'sent'], true)) {
            throw new DomainException("A {$quotation->status} quotation can no longer be edited.");
        }
        $quotation->update($request->validated());

        return QuotationResource::make($quotation);
    }

    /** Approves the quotation, issues INV-YYYY-XXX with the same sequence_no, and confirms the project. */
    public function convertToInvoice(ConvertToInvoiceRequest $request, Quotation $quotation, QuotationConversionService $svc): JsonResponse
    {
        $invoice = $svc->approveAndConvert($quotation, $request->validated());

        return InvoiceResource::make($invoice)->response()->setStatusCode(201);
    }
}

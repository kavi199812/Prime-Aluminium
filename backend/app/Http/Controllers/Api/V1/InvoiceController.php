<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\ApplyInvoiceDiscountRequest;
use App\Http\Resources\InvoiceResource;
use App\Models\Invoice;
use App\Services\DocumentPdfService;
use App\Services\NumberingService;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/** Read-only. Invoices change only through conversion, payments and (later) a void service. */
class InvoiceController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', Invoice::class);

        return InvoiceResource::collection(
            Invoice::query()
                ->with(['project.customer', 'quotation'])
                ->when($request->query('project_id'), fn ($q, $p) => $q->where('project_id', $p))
                ->when($request->query('status'), fn ($q, $s) => $q->where('status', $s))
                ->when($request->query('from'), fn ($q, $d) => $q->whereDate('issue_date', '>=', $d))
                ->when($request->query('to'), fn ($q, $d) => $q->whereDate('issue_date', '<=', $d))
                ->latest('issue_date')->latest('id')->paginate(50)
        );
    }

    public function show(Invoice $invoice): InvoiceResource
    {
        $this->authorize('view', $invoice);

        return InvoiceResource::make($invoice->load(['payments', 'project.customer', 'quotation.items']));
    }

    public function pdf(Invoice $invoice, DocumentPdfService $pdfService): Response
    {
        $this->authorize('view', $invoice);

        $pdf = $pdfService->invoicePdf($invoice);

        return response($pdf->output(), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'inline; filename="'.$invoice->invoice_number.'.pdf"',
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, max-age=0, must-revalidate',
        ]);
    }

    public function applyDiscount(
        ApplyInvoiceDiscountRequest $request,
        Invoice $invoice,
        NumberingService $numbering,
    ): InvoiceResource {
        $updated = $numbering->applyInvoiceDiscount(
            $invoice,
            (string) $request->validated('amount'),
            (string) $request->validated('discount_reason'),
        );

        return InvoiceResource::make($updated->load(['payments', 'project.customer', 'quotation']));
    }
}

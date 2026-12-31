<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\StorePaymentRequest;
use App\Http\Requests\VoidRecordRequest;
use App\Http\Resources\PaymentResource;
use App\Models\Payment;
use App\Services\DocumentPdfService;
use App\Services\NumberingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/** No update and no destroy routes exist: receipts are immutable and never hard-deleted. */
class PaymentController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', Payment::class);

        return PaymentResource::collection(
            Payment::query()
                ->with(['invoice', 'project.customer'])
                ->when($request->query('project_id'), fn ($q, $p) => $q->where('project_id', $p))
                ->when($request->query('invoice_id'), fn ($q, $i) => $q->where('invoice_id', $i))
                ->when($request->query('status'), fn ($q, $s) => $q->where('status', $s))
                ->when($request->query('from'), fn ($q, $d) => $q->whereDate('payment_date', '>=', $d))
                ->when($request->query('to'), fn ($q, $d) => $q->whereDate('payment_date', '<=', $d))
                ->latest('payment_date')->latest('id')->paginate(50)
        );
    }

    public function store(StorePaymentRequest $request, NumberingService $numbering): JsonResponse
    {
        $payment = $numbering->recordPayment($request->validated());

        return PaymentResource::make($payment->load('invoice'))->response()->setStatusCode(201);
    }

    public function show(Payment $payment): PaymentResource
    {
        $this->authorize('view', $payment);

        return PaymentResource::make($payment->load([
            'invoice.quotation',
            'invoice.payments' => fn ($q) => $q->where('status', 'valid')->orderBy('payment_date')->orderBy('id'),
            'project.customer',
        ]));
    }

    public function pdf(Payment $payment, DocumentPdfService $pdfService): Response
    {
        $this->authorize('view', $payment);

        $pdf = $pdfService->receiptPdf($payment);

        return response($pdf->output(), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'inline; filename="'.$payment->receipt_number.'.pdf"',
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, max-age=0, must-revalidate',
        ]);
    }

    public function void(VoidRecordRequest $request, Payment $payment, NumberingService $numbering): PaymentResource
    {
        $payment = $numbering->voidPayment($payment, $request->validated('void_reason'));

        return PaymentResource::make($payment->load(['invoice', 'project.customer']));
    }
}

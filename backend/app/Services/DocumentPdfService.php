<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Invoice;
use App\Models\Payment;
use App\Models\Quotation;
use App\Support\Money;
use Barryvdh\DomPDF\Facade\Pdf;
use Barryvdh\DomPDF\PDF as DomPdfInstance;
use Carbon\CarbonInterface;

class DocumentPdfService
{
    public const DEFAULT_MILESTONES = [
        [
            'label' => 'Advance Payment',
            'percentage' => 50,
            'description' => 'Payable upon confirmation to procure profiles, glass & commence fabrication',
        ],
        [
            'label' => 'Progress Payment',
            'percentage' => 30,
            'description' => 'Payable upon delivery of fabricated frames & installation progress on site',
        ],
        [
            'label' => 'Final Payment',
            'percentage' => 20,
            'description' => 'Payable immediately upon completion & handover of works',
        ],
    ];

    public const GENERAL_TERMS = [
        ['title' => 'Validity', 'body' => 'Quotation is valid for 30 days from the date of issue.'],
        ['title' => 'Variations', 'body' => 'Any changes in design, material, or scope after confirmation will be charged additionally.'],
        ['title' => 'Damages & Delays', 'body' => 'The Company is not responsible for damages or delays caused by third-party contractors or incomplete site preparation.'],
        ['title' => 'Storage & Safety', 'body' => 'Safe storage space for materials and tools to be arranged at site by the client.'],
        ['title' => 'Power & Water Supply', 'body' => 'To be provided by the client at no additional cost.'],
        ['title' => 'Delivery Period', 'body' => 'Supply and installation will be scheduled within the agreed timeline, subject to material availability and site readiness.'],
    ];

    public function quotationPdf(Quotation $quotation): DomPdfInstance
    {
        $quotation->loadMissing(['items', 'project.customer']);
        $project = $quotation->project;
        $customer = $project?->customer;
        $totalAmount = Money::norm($quotation->total_amount);

        $stages = $this->resolveStages($project?->payment_milestones);
        $stageAmounts = $this->computeStageAmounts($totalAmount, $stages);

        $items = $quotation->items->map(fn ($item) => [
            'item_no' => str_pad((string) $item->item_no, 2, '0', STR_PAD_LEFT),
            'dwg_no' => $item->dwg_no ?: '-',
            'area' => $item->area ?: '-',
            'description' => $item->description,
            'qty_display' => $this->formatQtyDisplay((string) $item->qty, (string) $item->rate, $item->unit),
            'rate_display' => bccomp(Money::norm($item->rate), '0', 2) > 0 ? self::plainMoney($item->rate) : '-',
            'amount_display' => self::plainMoney($item->amount),
        ])->all();

        return $this->renderPdf('pdf.document', [
            'logoDataUri' => $this->logoDataUri(),
            'isInvoice' => false,
            'isVoid' => false,
            'voidReason' => null,
            'isVariation' => (bool) $quotation->is_variation,
            'variationTitle' => $quotation->variation_title,
            'isExternalWord' => (bool) $quotation->is_external_word,
            'documentNumber' => $quotation->quote_number,
            'referenceQuoteNumber' => null,
            'issueDate' => $this->formatDateDash($quotation->issue_date),
            'secondaryDateLabel' => 'Valid Until',
            'secondaryDate' => $this->formatDateDash($quotation->valid_until),
            'customer' => $customer,
            'project' => $project,
            'scopeSummary' => $quotation->scope_summary ?: $project?->scope_summary,
            'items' => $items,
            'totalAmountFormatted' => self::plainMoney($totalAmount),
            'totalAmountLkr' => self::formatLkr($totalAmount),
            'hasDiscount' => false,
            'discountAmountLkr' => null,
            'discountReason' => null,
            'paidAmountLkr' => null,
            'outstandingAmountLkr' => null,
            'generalTerms' => self::GENERAL_TERMS,
            'stages' => $this->mergeStagesWithAmounts($stages, $stageAmounts),
            'termsConditions' => $quotation->terms_conditions,
        ]);
    }

    public function invoicePdf(Invoice $invoice): DomPdfInstance
    {
        $invoice->loadMissing(['project.customer', 'quotation.items']);
        $project = $invoice->project;
        $customer = $project?->customer;
        $quotation = $invoice->quotation;

        $totalAmount = Money::norm($invoice->total_amount);
        $discountAmount = Money::norm($invoice->discount_amount ?? '0');
        $netAmount = bcsub($totalAmount, $discountAmount, 2);
        $paidAmount = Money::norm($invoice->paid_amount);
        $outstanding = bcsub($netAmount, $paidAmount, 2);
        if (bccomp($outstanding, '0', 2) < 0) {
            $outstanding = '0.00';
        }

        $stages = $this->resolveStages($project?->payment_milestones);
        $stageAmounts = $this->computeStageAmounts($totalAmount, $stages);

        $items = ($quotation?->items ?? collect())->map(fn ($item) => [
            'item_no' => str_pad((string) $item->item_no, 2, '0', STR_PAD_LEFT),
            'dwg_no' => $item->dwg_no ?: '-',
            'area' => $item->area ?: '-',
            'description' => $item->description,
            'qty_display' => $this->formatQtyDisplay((string) $item->qty, (string) $item->rate, $item->unit),
            'rate_display' => bccomp(Money::norm($item->rate), '0', 2) > 0 ? self::plainMoney($item->rate) : '-',
            'amount_display' => self::plainMoney($item->amount),
        ])->all();

        return $this->renderPdf('pdf.document', [
            'logoDataUri' => $this->logoDataUri(),
            'isInvoice' => true,
            'isVoid' => $invoice->status === 'void',
            'voidReason' => $invoice->void_reason,
            'isVariation' => (bool) ($quotation?->is_variation ?? false),
            'variationTitle' => $quotation?->variation_title,
            'isExternalWord' => (bool) ($quotation?->is_external_word ?? false),
            'documentNumber' => $invoice->invoice_number,
            'referenceQuoteNumber' => $quotation?->quote_number,
            'issueDate' => $this->formatDateDash($invoice->issue_date),
            'secondaryDateLabel' => 'Due Date',
            'secondaryDate' => $this->formatDateDash($invoice->due_date),
            'customer' => $customer,
            'project' => $project,
            'scopeSummary' => $quotation?->scope_summary ?: $project?->scope_summary,
            'items' => $items,
            'totalAmountFormatted' => self::plainMoney($totalAmount),
            'totalAmountLkr' => self::formatLkr($totalAmount),
            'hasDiscount' => bccomp($discountAmount, '0', 2) > 0,
            'discountAmountLkr' => self::formatLkr($discountAmount),
            'discountReason' => $invoice->discount_reason,
            'paidAmountLkr' => self::formatLkr($paidAmount),
            'outstandingAmountLkr' => self::formatLkr($outstanding),
            'generalTerms' => self::GENERAL_TERMS,
            'stages' => $this->mergeStagesWithAmounts($stages, $stageAmounts),
            'termsConditions' => $quotation?->terms_conditions,
        ]);
    }

    public function receiptPdf(Payment $payment): DomPdfInstance
    {
        $payment->loadMissing([
            'invoice.quotation',
            'invoice.payments' => fn ($q) => $q->where('status', 'valid')->orderBy('payment_date')->orderBy('id'),
            'project.customer',
        ]);

        $invoice = $payment->invoice;
        $project = $payment->project;
        $customer = $project?->customer;

        $contractTotal = Money::norm($invoice?->total_amount ?? $project?->total_value ?? $payment->amount);
        $allValid = $invoice
            ? $invoice->payments->where('status', 'valid')->values()
            : collect();

        $paymentDateStr = $payment->payment_date?->toDateString() ?? '';
        $relevant = ($payment->status === 'valid' && $allValid->isNotEmpty())
            ? $allValid->filter(function (Payment $p) use ($payment, $paymentDateStr): bool {
                $d = $p->payment_date?->toDateString() ?? '';
                if ($p->id === $payment->id) {
                    return true;
                }
                if ($d < $paymentDateStr) {
                    return true;
                }

                return $d === $paymentDateStr && $p->id < $payment->id;
            })->values()
            : collect([$payment]);

        $paidTotal = '0.00';
        $ledgerRows = [];
        foreach ($relevant as $idx => $p) {
            if ($p->status === 'valid') {
                $paidTotal = bcadd($paidTotal, Money::norm($p->amount), 2);
            }
            $ord = $this->ordinal($idx + 1);
            $ledgerRows[] = [
                'num' => $ord['num'],
                'sup' => $ord['sup'],
                'stage' => strtoupper($p->milestone_label ?: $this->milestoneLabel($p->milestone_type)),
                'date' => $this->formatDateSlash($p->payment_date),
                'is_current' => $p->id === $payment->id,
                'is_void' => $p->status === 'void',
                'amount_plain' => self::plainMoney($p->amount),
            ];
        }

        $isLatestOnInvoice = $allValid->isEmpty() || $allValid->last()->id === $payment->id;
        $discountAmount = ($invoice && $isLatestOnInvoice) ? Money::norm($invoice->discount_amount ?? '0') : '0.00';

        $balance = bcsub(bcsub($contractTotal, $paidTotal, 2), $discountAmount, 2);
        if (bccomp($balance, '0', 2) < 0) {
            $balance = '0.00';
        }

        $refDocNo = $invoice?->quotation?->quote_number ?? $invoice?->invoice_number ?? $project?->project_code;

        return $this->renderPdf('pdf.receipt', [
            'logoDataUri' => $this->logoDataUri(),
            'payment' => $payment,
            'isVoid' => $payment->status === 'void',
            'customer' => $customer,
            'project' => $project,
            'invoice' => $invoice,
            'refDocNo' => $refDocNo,
            'paymentDateDots' => $this->formatDateDots($payment->payment_date),
            'methodLabel' => $this->methodLabel($payment->payment_method),
            'currentStageLabel' => $payment->milestone_label ?: $this->milestoneLabel($payment->milestone_type),
            'thisReceiptLkr' => self::formatLkr($payment->amount),
            'amountWords' => self::amountToWordsLkr(Money::norm($payment->amount)),
            'contractTotalPlain' => self::plainMoney($contractTotal),
            'ledgerRows' => $ledgerRows,
            'hasDiscount' => bccomp($discountAmount, '0', 2) > 0,
            'discountPlain' => self::plainMoney($discountAmount),
            'discountReason' => $invoice?->discount_reason,
            'totalReceivedPlain' => self::plainMoney($paidTotal),
            'balancePlain' => self::plainMoney($balance),
        ]);
    }

    private function renderPdf(string $view, array $data): DomPdfInstance
    {
        return Pdf::loadView($view, $data)
            ->setPaper('a4', 'portrait')
            ->setOptions([
                'defaultFont' => 'DejaVu Sans',
                'isHtml5ParserEnabled' => true,
                'isRemoteEnabled' => false,
                'dpi' => 96,
            ]);
    }

    private function logoDataUri(): ?string
    {
        $path = base_path('resources/logo.png');
        if (! is_file($path)) {
            return null;
        }
        $raw = file_get_contents($path);

        return $raw !== false ? 'data:image/png;base64,'.base64_encode($raw) : null;
    }

    /** @return array<int, array{label:string, percentage:float|int, description:?string}> */
    private function resolveStages(?array $milestones): array
    {
        if (is_array($milestones) && count($milestones) > 0) {
            return array_values($milestones);
        }

        return self::DEFAULT_MILESTONES;
    }

    /**
     * Exact bcmath milestone split — final stage takes the exact remainder when sum == 100%.
     *
     * @param  array<int, array{label:string, percentage:float|int, description?:?string}>  $stages
     * @return array<int, string>
     */
    private function computeStageAmounts(string $total, array $stages): array
    {
        $pctSum = '0.00';
        foreach ($stages as $s) {
            $pctSum = bcadd($pctSum, (string) ($s['percentage'] ?? 0), 2);
        }
        $isFull100 = bccomp($pctSum, '100.00', 2) === 0;

        $amounts = [];
        $allocated = '0.00';
        $lastIdx = count($stages) - 1;

        foreach ($stages as $idx => $s) {
            if ($isFull100 && $idx === $lastIdx) {
                $amounts[] = bcsub($total, $allocated, 2);
            } else {
                $part = bcdiv(bcmul($total, (string) ($s['percentage'] ?? 0), 4), '100', 2);
                $amounts[] = $part;
                $allocated = bcadd($allocated, $part, 2);
            }
        }

        return $amounts;
    }

    private function mergeStagesWithAmounts(array $stages, array $amounts): array
    {
        $out = [];
        foreach ($stages as $idx => $s) {
            $out[] = [
                'label' => (string) ($s['label'] ?? 'Stage '.($idx + 1)),
                'percentage' => $s['percentage'] ?? 0,
                'description' => $s['description'] ?? null,
                'amount_lkr' => self::formatLkr($amounts[$idx] ?? '0.00'),
            ];
        }

        return $out;
    }

    private function formatQtyDisplay(string $qty, string $rate, ?string $unit): string
    {
        $qNorm = Money::norm($qty);
        $rNorm = Money::norm($rate);
        if (bccomp($qNorm, '0', 2) <= 0) {
            return '-';
        }

        $unitClean = trim((string) $unit);
        $unitLower = strtolower($unitClean);
        $isWhole = str_ends_with($qNorm, '.00');
        $wholeStr = $isWhole ? substr($qNorm, 0, -3) : $qNorm;

        if (bccomp($rNorm, '0', 2) <= 0) {
            if ($unitClean === '' || $unitClean === '-') {
                return '-';
            }

            return $wholeStr.' '.strtoupper($unitClean);
        }

        if ($unitClean === '' || in_array($unitLower, ['sqft', 'sq.ft', 'sq ft'], true)) {
            return $qNorm;
        }

        return $wholeStr.' '.strtoupper($unitClean);
    }

    private function formatDateDash(?CarbonInterface $date): ?string
    {
        return $date?->format('d-m-Y');
    }

    private function formatDateDots(?CarbonInterface $date): string
    {
        return $date?->format('d.m.Y') ?? '-';
    }

    private function formatDateSlash(?CarbonInterface $date): string
    {
        return $date?->format('d/m/Y') ?? '-';
    }

    private function milestoneLabel(string $type): string
    {
        return match ($type) {
            'advance_50' => 'Advance Payment (50%)',
            'progress_30' => 'Progress Payment (30%)',
            'final_20' => 'Final Payment (20%)',
            default => 'Payment',
        };
    }

    private function methodLabel(string $method): string
    {
        return match ($method) {
            'bank_transfer' => 'Bank Transfer',
            'cheque' => 'Cheque',
            'cash' => 'Cash',
            default => ucfirst($method),
        };
    }

    /** @return array{num:string, sup:string} */
    private function ordinal(int $n): array
    {
        $mod100 = $n % 100;
        if ($mod100 >= 11 && $mod100 <= 13) {
            return ['num' => (string) $n, 'sup' => 'TH'];
        }

        return match ($n % 10) {
            1 => ['num' => (string) $n, 'sup' => 'ST'],
            2 => ['num' => (string) $n, 'sup' => 'ND'],
            3 => ['num' => (string) $n, 'sup' => 'RD'],
            default => ['num' => (string) $n, 'sup' => 'TH'],
        };
    }

    public static function plainMoney(string|int|float|null $raw): string
    {
        $norm = Money::norm($raw);
        $neg = str_starts_with($norm, '-');
        $abs = $neg ? substr($norm, 1) : $norm;
        [$intPart, $decPart] = explode('.', $abs);
        $grouped = preg_replace('/\B(?=(\d{3})+(?!\d))/', ',', $intPart) ?? $intPart;

        return ($neg ? '-' : '').$grouped.'.'.$decPart;
    }

    public static function formatLkr(string|int|float|null $raw): string
    {
        $plain = self::plainMoney($raw);
        if (str_starts_with($plain, '-')) {
            return '-Rs. '.substr($plain, 1);
        }

        return 'Rs. '.$plain;
    }

    public static function amountToWordsLkr(string $norm): string
    {
        if (bccomp($norm, '0', 2) <= 0) {
            return 'Zero Rupees Only';
        }
        [$intStr, $centStr] = explode('.', $norm);
        $cents = (int) $centStr;

        $scales = ['', 'Thousand', 'Million', 'Billion', 'Trillion'];
        $groups = [];
        $rem = ltrim($intStr, '0') ?: '0';
        $scaleIdx = 0;

        while ($rem !== '0' && $scaleIdx < count($scales)) {
            $len = strlen($rem);
            $chunkStr = $len > 3 ? substr($rem, -3) : $rem;
            $rem = $len > 3 ? substr($rem, 0, -3) : '0';
            $chunk = (int) $chunkStr;
            if ($chunk > 0) {
                $words = self::chunkToWords($chunk);
                $label = $scales[$scaleIdx];
                array_unshift($groups, $label !== '' ? "$words $label" : $words);
            }
            $scaleIdx++;
        }

        $rupeeWords = count($groups) > 0 ? implode(' ', $groups) : 'Zero';
        if ($cents > 0) {
            return "Sri Lankan Rupees {$rupeeWords} and ".self::chunkToWords($cents).' Cents Only';
        }

        return "Sri Lankan Rupees {$rupeeWords} Only";
    }

    private static function chunkToWords(int $n): string
    {
        $ones = [
            '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
            'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen',
        ];
        $tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

        $parts = [];
        if ($n >= 100) {
            $parts[] = $ones[intdiv($n, 100)].' Hundred';
            $n %= 100;
        }
        if ($n >= 20) {
            $parts[] = $tens[intdiv($n, 10)].($n % 10 ? ' '.$ones[$n % 10] : '');
        } elseif ($n > 0) {
            $parts[] = $ones[$n];
        }

        return implode(' ', $parts);
    }
}

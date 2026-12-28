<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Invoice;
use App\Models\Payment;
use App\Models\Project;
use App\Models\Quotation;
use Carbon\CarbonInterface;
use DomainException;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Single place for document numbering and balance updates.
 * Every counter read and every balance change happens inside DB::transaction
 * with lockForUpdate(), so concurrent requests can never duplicate a number
 * or lose a balance update. Nested calls join the caller's transaction, so a
 * number is rolled back together with the document it was issued for.
 */
class NumberingService
{
    /* ---------- low-level counter ---------- */

    /** Next gapless value for a named per-year sequence, e.g. "quotation:2026". */
    public function next(string $name): int
    {
        return DB::transaction(function () use ($name): int {
            $row = DB::table('sequences')->where('name', $name)->lockForUpdate()->first();

            if ($row === null) {
                // insertOrIgnore covers two first-ever callers racing; then re-read under lock.
                DB::table('sequences')->insertOrIgnore([
                    'name' => $name, 'last_value' => 0, 'created_at' => now(), 'updated_at' => now(),
                ]);
                $row = DB::table('sequences')->where('name', $name)->lockForUpdate()->first();
            }

            $next = (int) $row->last_value + 1;
            DB::table('sequences')->where('id', $row->id)->update(['last_value' => $next, 'updated_at' => now()]);

            return $next;
        });
    }

    public function format(string $prefix, int $year, int $sequenceNo): string
    {
        return sprintf('%s-%d-%03d', $prefix, $year, $sequenceNo);
    }

    /* ---------- documents ---------- */

    /** PA-YYYY-XXX */
    public function nextProjectCode(?CarbonInterface $date = null): string
    {
        $year = ($date ?? now())->year;

        return DB::transaction(fn () => $this->format('PA', $year, $this->next("project:$year")));
    }

    /** Creates a project with its generated code. */
    public function createProject(array $data): Project
    {
        return DB::transaction(function () use ($data): Project {
            $project = new Project($data);
            $project->project_code = $this->nextProjectCode();
            $project->save();

            return $project;
        });
    }

    /**
     * Creates a quotation (+ items) and assigns sequence_no and QT-YYYY-XXX.
     * Item amounts and the quotation total are computed server-side with bcmath.
     *
     * @param  array<int, array{dwg_no?:?string,area?:?string,description:string,unit?:?string,qty:string|int|float,rate:string|int|float}>  $items
     */
    public function createQuotation(Project $project, array $data, array $items): Quotation
    {
        return DB::transaction(function () use ($project, $data, $items): Quotation {
            $issue = Carbon::parse($data['issue_date'] ?? now());
            $seq = $this->next("quotation:{$issue->year}");

            $quotation = new Quotation([...$data, 'project_id' => $project->id, 'issue_date' => $issue]);
            $quotation->sequence_no = $seq;
            $quotation->quote_number = $this->format('QT', $issue->year, $seq);
            $quotation->total_amount = '0.00';
            $quotation->save();

            $total = '0.00';
            foreach (array_values($items) as $i => $item) {
                $qty = isset($item['qty']) && is_numeric($item['qty']) ? bcadd((string) $item['qty'], '0', 2) : '0.00';
                $rate = isset($item['rate']) && is_numeric($item['rate']) ? bcadd((string) $item['rate'], '0', 2) : '0.00';
                if (bccomp($qty, '0', 2) > 0 && bccomp($rate, '0', 2) > 0) {
                    $amount = bcmul($qty, $rate, 2);
                } else {
                    $amount = bcadd((string) ($item['amount'] ?? '0'), '0', 2);
                }
                $quotation->items()->create([
                    ...$item,
                    'item_no' => $item['item_no'] ?? $i + 1,
                    'qty' => $qty,
                    'rate' => $rate,
                    'amount' => $amount,
                ]);
                $total = bcadd($total, $amount, 2);
            }
            $quotation->total_amount = $items === [] && isset($data['total_amount'])
                ? bcadd((string) $data['total_amount'], '0', 2) // External Word Mode: lump sum
                : $total;
            $quotation->save();

            return $quotation->refresh();
        });
    }

    /**
     * Converts an approved quotation into an invoice, REUSING its exact sequence_no:
     * QT-2026-007 -> INV-2026-007. One invoice per quotation.
     */
    public function convertToInvoice(Quotation $quotation, array $data = []): Invoice
    {
        return DB::transaction(function () use ($quotation, $data): Invoice {
            $q = Quotation::query()->whereKey($quotation->id)->lockForUpdate()->firstOrFail();

            if ($q->status !== 'approved') {
                throw new DomainException('Only an approved quotation can be converted to an invoice.');
            }
            if (Invoice::withTrashed()->where('quotation_id', $q->id)->lockForUpdate()->exists()) {
                throw new DomainException('This quotation has already been converted to an invoice.');
            }

            $year = (int) explode('-', $q->quote_number)[1]; // year the number was issued in

            $invoice = new Invoice([
                'project_id' => $q->project_id,
                'quotation_id' => $q->id,
                'issue_date' => $data['issue_date'] ?? now(),
                'due_date' => $data['due_date'] ?? null,
            ]);
            $invoice->sequence_no = $q->sequence_no;
            $invoice->invoice_number = $this->format('INV', $year, $q->sequence_no);
            $invoice->total_amount = $q->total_amount;
            $invoice->discount_amount = '0.00';
            $invoice->paid_amount = '0.00';
            $invoice->status = 'unpaid';
            $invoice->save();

            return $invoice;
        });
    }

    /**
     * Records a payment: assigns REC-YYYY-XXX and, if tied to an invoice, updates
     * the invoice balance/status under a row lock. Rejects void invoices and overpayment.
     */
    public function recordPayment(array $data): Payment
    {
        return DB::transaction(function () use ($data): Payment {
            $amount = (string) ($data['amount'] ?? '0');
            if (! is_numeric($amount) || bccomp($amount, '0', 2) <= 0) {
                throw new DomainException('Payment amount must be greater than zero.');
            }
            $amount = bcadd($amount, '0', 2);

            $invoice = null;
            $outstanding = null;
            $waiveRemaining = ! empty($data['waive_remaining']);
            $discountReason = isset($data['discount_reason']) ? trim((string) $data['discount_reason']) : '';

            if (! empty($data['invoice_id'])) {
                $invoice = Invoice::query()->whereKey($data['invoice_id'])->lockForUpdate()->firstOrFail();

                if ($invoice->status === 'void') {
                    throw new DomainException('Cannot record a payment against a void invoice.');
                }
                if ((int) $invoice->project_id !== (int) $data['project_id']) {
                    throw new DomainException('Invoice does not belong to the given project.');
                }
                $netTotal = bcsub((string) $invoice->total_amount, (string) ($invoice->discount_amount ?? '0'), 2);
                $outstanding = bcsub($netTotal, (string) $invoice->paid_amount, 2);
                if (bccomp($amount, $outstanding, 2) > 0) {
                    throw new DomainException("Payment exceeds outstanding balance ($outstanding).");
                }
            }

            $paymentAttrs = array_diff_key($data, array_flip(['waive_remaining', 'discount_reason']));
            $year = now()->year;
            $payment = new Payment([...$paymentAttrs, 'amount' => $amount]);
            $payment->receipt_number = $this->format('REC', $year, $this->next("receipt:$year"));
            $payment->status = 'valid';
            $payment->save();

            if ($invoice) {
                if ($waiveRemaining && $outstanding !== null) {
                    $remainingAfterPay = bcsub($outstanding, $amount, 2);
                    if (bccomp($remainingAfterPay, '0', 2) > 0) {
                        if ($discountReason === '') {
                            throw new DomainException('A discount reason is required when waiving the remaining balance.');
                        }
                        $invoice->discount_amount = bcadd((string) ($invoice->discount_amount ?? '0'), $remainingAfterPay, 2);
                        $invoice->discount_reason = $invoice->discount_reason
                            ? $invoice->discount_reason.' | '.$discountReason
                            : $discountReason;
                    }
                }
                $this->applyToInvoice($invoice, $amount);
            }

            return $payment;
        });
    }

    /**
     * Applies a settlement discount / balance waive-off to an open invoice under a row lock.
     * Original invoice total_amount stays immutable; cash collected (paid_amount) is never inflated.
     */
    public function applyInvoiceDiscount(Invoice $invoice, string $amount, string $reason): Invoice
    {
        return DB::transaction(function () use ($invoice, $amount, $reason): Invoice {
            $trimmedReason = trim($reason);
            if ($trimmedReason === '') {
                throw new DomainException('discount_reason is mandatory.');
            }
            if (! is_numeric($amount) || bccomp($amount, '0', 2) <= 0) {
                throw new DomainException('Discount amount must be greater than zero.');
            }
            $amount = bcadd($amount, '0', 2);

            $inv = Invoice::query()->whereKey($invoice->id)->lockForUpdate()->firstOrFail();

            if ($inv->status === 'void') {
                throw new DomainException('Cannot apply a discount to a void invoice.');
            }
            if ($inv->status === 'paid') {
                throw new DomainException('Invoice is already fully settled.');
            }

            $currentDiscount = (string) ($inv->discount_amount ?? '0.00');
            $netTotal = bcsub((string) $inv->total_amount, $currentDiscount, 2);
            $outstanding = bcsub($netTotal, (string) $inv->paid_amount, 2);

            if (bccomp($amount, $outstanding, 2) > 0) {
                throw new DomainException("Discount exceeds outstanding balance ($outstanding).");
            }

            $inv->discount_amount = bcadd($currentDiscount, $amount, 2);
            $inv->discount_reason = $inv->discount_reason
                ? $inv->discount_reason.' | '.$trimmedReason
                : $trimmedReason;

            $this->applyToInvoice($inv, '0.00');

            return $inv->refresh();
        });
    }

    /** Voids a payment (mandatory reason) and reverses its effect on the invoice balance. */
    public function voidPayment(Payment $payment, string $reason): Payment
    {
        return DB::transaction(function () use ($payment, $reason): Payment {
            if (trim($reason) === '') {
                throw new DomainException('void_reason is mandatory.');
            }
            $p = Payment::query()->whereKey($payment->id)->lockForUpdate()->firstOrFail();
            if ($p->status === 'void') {
                throw new DomainException('Payment is already void.');
            }

            if ($p->invoice_id) {
                $invoice = Invoice::query()->whereKey($p->invoice_id)->lockForUpdate()->firstOrFail();
                $this->applyToInvoice($invoice, '-'.$p->amount);
            }

            $p->status = 'void';
            $p->void_reason = $reason;
            $p->save();

            return $p;
        });
    }

    /** Caller MUST hold a lock on $invoice inside a transaction. */
    private function applyToInvoice(Invoice $invoice, string $delta): void
    {
        $paid = bcadd((string) $invoice->paid_amount, $delta, 2);
        $netTotal = bcsub((string) $invoice->total_amount, (string) ($invoice->discount_amount ?? '0.00'), 2);
        $invoice->paid_amount = $paid;
        $invoice->status = bccomp($paid, $netTotal, 2) >= 0
            ? 'paid'
            : (bccomp($paid, '0', 2) === 0 ? 'unpaid' : 'partial');
        $invoice->save();
    }
}

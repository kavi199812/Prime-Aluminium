"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Loader2, Printer } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { api, getErrorMessage } from "@/lib/api";
import { formatLKR } from "@/lib/formatters";
import { amountToWordsLKR, fromCents, toCents } from "@/lib/money";
import type { MilestoneType, Payment, PaymentMethod } from "@/types/models";

const MILESTONE_LABEL: Record<MilestoneType, string> = {
  advance_50: "ADVANCE PAYMENT (50%)",
  progress_30: "PROGRESS PAYMENT (30%)",
  final_20: "FINAL PAYMENT (20%)",
  custom: "PAYMENT",
};

const METHOD_LABEL: Record<PaymentMethod, string> = {
  bank_transfer: "Bank Transfer",
  cheque: "Cheque",
  cash: "Cash",
};

function formatDateDots(iso?: string | null): string {
  if (!iso) return "-";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!m) return iso;
  return `${m[3]}.${m[2]}.${m[1]}`;
}

function formatDateSlash(iso?: string | null): string {
  if (!iso) return "-";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!m) return iso;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

function plainMoney(raw: string | number | null | undefined): string {
  return formatLKR(raw).replace(/^Rs\.\s*/, "");
}

function ordinalLabel(n: number): { num: string; sup: string } {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return { num: String(n), sup: "TH" };
  switch (n % 10) {
    case 1:
      return { num: String(n), sup: "ST" };
    case 2:
      return { num: String(n), sup: "ND" };
    case 3:
      return { num: String(n), sup: "RD" };
    default:
      return { num: String(n), sup: "TH" };
  }
}

function BrandAccentBar() {
  return (
    <div className="flex h-[7px] w-full overflow-hidden">
      <div className="w-1/2 bg-[#231F20]" />
      <div className="w-1/2 bg-[#F2C900]" />
    </div>
  );
}

function ContactFooter() {
  return (
    <>
      <p className="mb-2 text-center text-[11px] text-[#222222]">
        Tel: +94 (77) 476 1805 &nbsp;|&nbsp; Email:{" "}
        <a href="mailto:info.primealuminium@gmail.com" className="text-[#1a56db] underline">
          info.primealuminium@gmail.com
        </a>
      </p>
      <BrandAccentBar />
    </>
  );
}

function PaymentReceiptPrintInner() {
  const searchParams = useSearchParams();
  const id = searchParams.get("id");
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [payment, setPayment] = useState<Payment | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login");
    }
  }, [authLoading, user, router]);

  useEffect(() => {
    if (authLoading || !user) return;
    if (!id) {
      setLoading(false);
      setError("Missing receipt ID.");
      return;
    }
    let active = true;
    setLoading(true);
    api
      .get<{ data: Payment }>(`/payments/${id}`)
      .then((res) => {
        if (active) setPayment(res.data.data);
      })
      .catch((e) => {
        if (active) setError(getErrorMessage(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authLoading, user, id]);

  useEffect(() => {
    if (payment) {
      document.title = `${payment.receipt_number} | Prime Aluminium`;
    }
  }, [payment]);

  // Build cumulative payment statement up to and including this receipt (exact BigInt arithmetic)
  const ledger = useMemo(() => {
    if (!payment) return null;

    const invoice = payment.invoice;
    const contractTotalStr = invoice?.total_amount ?? payment.project?.total_value ?? payment.amount;
    const contractTotalCents = toCents(contractTotalStr) ?? BigInt(0);

    const allValid = (invoice?.payments ?? []).filter((p) => p.status === "valid");
    // Include all valid payments up to this receipt in chronological order (or just this receipt if unlinked/void)
    const relevant: Payment[] =
      payment.status === "valid" && allValid.length > 0
        ? allValid.filter((p) => {
            if (p.id === payment.id) return true;
            if (p.payment_date < payment.payment_date) return true;
            if (p.payment_date === payment.payment_date && p.id < payment.id) return true;
            return false;
          })
        : [payment];

    let paidTotalCents = BigInt(0);
    for (const p of relevant) {
      if (p.status === "valid") {
        paidTotalCents += toCents(p.amount) ?? BigInt(0);
      }
    }

    const discountCents = invoice ? (toCents(invoice.discount_amount) ?? BigInt(0)) : BigInt(0);
    // Show invoice settlement discount on the statement when it applies (latest receipt or settled invoice)
    const isLatestOnInvoice =
      allValid.length === 0 || allValid[allValid.length - 1]?.id === payment.id;
    const appliedDiscountCents = isLatestOnInvoice ? discountCents : BigInt(0);

    const rawBalanceCents = contractTotalCents - paidTotalCents - appliedDiscountCents;
    const balanceCents = rawBalanceCents < BigInt(0) ? BigInt(0) : rawBalanceCents;

    return {
      contractTotal: fromCents(contractTotalCents),
      payments: relevant,
      totalReceived: fromCents(paidTotalCents),
      discountAmount: fromCents(appliedDiscountCents),
      discountReason: invoice?.discount_reason ?? null,
      balanceAmount: fromCents(balanceCents),
    };
  }, [payment]);

  if (authLoading || loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 text-slate-600">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden />
        Loading official receipt…
      </div>
    );
  }

  if (error || !payment || !ledger) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-100 p-6 text-center">
        <p className="text-sm text-red-700">{error ?? "Receipt not found."}</p>
        <Link href="/projects">
          <Button variant="outline">Back to Projects</Button>
        </Link>
      </div>
    );
  }

  const isVoid = payment.status === "void";
  const customer = payment.project?.customer;
  const refDocNo = payment.invoice?.quotation?.quote_number ?? payment.invoice?.invoice_number ?? payment.project?.project_code;
  const hasDiscount = (toCents(ledger.discountAmount) ?? BigInt(0)) > BigInt(0);

  return (
    <div className="min-h-screen bg-slate-200 pb-12 print:min-h-0 print:bg-white print:pb-0">
      {/* Screen-only toolbar */}
      <div className="no-print sticky top-0 z-30 border-b border-slate-300 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[210mm] items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <Link href={`/projects/view?id=${payment.project_id}&tab=payments`}>
              <Button variant="outline" size="sm">
                <ArrowLeft className="mr-1.5 h-4 w-4" aria-hidden />
                Back to Project Hub
              </Button>
            </Link>
            <span className="font-mono text-sm font-semibold text-slate-800">{payment.receipt_number}</span>
          </div>
          <Button size="sm" onClick={() => window.print()} className="bg-[#231F20] text-white hover:bg-black">
            <Printer className="mr-2 h-4 w-4 text-[#F2C900]" aria-hidden />
            Print / Download Receipt
          </Button>
        </div>
      </div>

      {/* Print-only fixed repeating top bar & pinned bottom footer on EVERY printed A4 page */}
      <div className="pointer-events-none fixed top-0 right-0 left-0 z-50 hidden bg-white print:block">
        <BrandAccentBar />
      </div>
      <div className="pointer-events-none fixed right-0 bottom-0 left-0 z-50 hidden bg-white pt-1.5 print:block">
        <ContactFooter />
      </div>

      {/* Unified Official Prime Aluminium A4 Receipt */}
      <article className="a4-sheet relative mx-auto my-6 flex min-h-[275mm] w-full max-w-[210mm] flex-col bg-white px-9 py-6 text-[#1a1a1a] shadow-lg ring-1 ring-slate-300 print:my-0 print:block print:min-h-0 print:px-0 print:py-0 print:shadow-none print:ring-0">
        {isVoid && (
          <div
            aria-label="Void receipt watermark"
            className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center overflow-hidden"
          >
            <span className="-rotate-30 select-none border-8 border-red-500/30 px-10 py-3 text-7xl font-black tracking-[0.25em] text-red-500/20">
              VOID
            </span>
          </div>
        )}

        {/* Screen-only Top Signature 2-Tone Charcoal / Gold Bar */}
        <div className="print:hidden">
          <BrandAccentBar />
        </div>

        <table className="a4-print-frame w-full flex-1 border-collapse">
          <thead className="hidden print:table-header-group">
            <tr>
              <td className="p-0">
                <div className="h-[18px]" />
              </td>
            </tr>
          </thead>
          <tfoot className="hidden print:table-footer-group">
            <tr>
              <td className="p-0">
                <div className="h-[46px]" />
              </td>
            </tr>
          </tfoot>
          <tbody>
            <tr>
              <td className="p-0 align-top">
                <div className="pt-5 print:pt-1">
          {/* Top Header: RECEIPT & Company Info (Left) + 3D Logo, Date & Receipt No (Right) */}
          <header className="flex items-start justify-between gap-6">
            <div className="min-w-0 flex-1">
              <div className="inline-flex items-center gap-2.5">
                <span className="inline-block rounded bg-[#231F20] px-3.5 py-1 text-sm font-bold tracking-[0.22em] text-[#F2C900] uppercase">
                  RECEIPT
                </span>
                {isVoid && (
                  <span className="rounded bg-red-100 px-2.5 py-1 text-xs font-bold tracking-wider text-red-700 uppercase">
                    VOIDED
                  </span>
                )}
              </div>

              <h1 className="mt-3.5 text-[25px] font-bold leading-tight tracking-tight text-[#111111]">
                Prime Aluminium (Pvt) Ltd.
              </h1>
              <p className="mt-0.5 text-[9.5px] font-medium tracking-[0.16em] text-[#444444] uppercase">
                FABRICATION BEYOND YOUR IMAGINATION.
              </p>

              <div className="mt-2.5 space-y-0.5 text-[11.5px] text-[#333333]">
                <p>+94 (77) 476 1805</p>
                <p>info.primealuminium@gmail.com</p>
              </div>
            </div>

            <div className="flex w-44 shrink-0 flex-col items-end text-right">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo.png"
                alt="Prime Aluminium (Pvt) Ltd."
                className="h-20 w-auto object-contain"
              />
              <div className="mt-2.5 w-full border-b border-slate-300 pb-1.5 text-[11.5px] leading-relaxed">
                <p className="font-bold text-[#111111]">{formatDateDots(payment.payment_date)}</p>
                <p className="font-semibold text-[#222222]">No: {payment.receipt_number}</p>
              </div>
            </div>
          </header>

          {isVoid && payment.void_reason && (
            <div className="mt-3 rounded border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800">
              <strong>VOIDED RECEIPT:</strong> {payment.void_reason}
            </div>
          )}

          {/* BILL TO (Left) & PAYMENT DETAILS (Right) */}
          <section className="mt-5 grid grid-cols-1 gap-8 sm:grid-cols-2">
            <div>
              <p className="border-b-2 border-[#231F20] pb-1 text-[11px] font-bold tracking-[0.14em] text-[#111111] uppercase">
                BILL TO
              </p>
              <div className="mt-2.5 space-y-0.5 text-[12.5px] leading-relaxed text-[#222222]">
                <p className="font-bold text-[#111111]">{customer?.name ?? "—"}</p>
                {customer?.address && <p className="whitespace-pre-line">{customer.address}</p>}
                {customer?.phone && <p>{customer.phone}</p>}
                {customer?.email && <p className="text-[11.5px] text-slate-600">{customer.email}</p>}
              </div>
            </div>

            <div>
              <p className="border-b-2 border-[#F2C900] pb-1 text-[11px] font-bold tracking-[0.14em] text-[#111111] uppercase">
                PAYMENT DETAILS
              </p>
              <dl className="mt-2.5 space-y-1 text-[11.5px]">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Payment Mode:</dt>
                  <dd className="font-semibold text-[#111111]">{METHOD_LABEL[payment.payment_method]}</dd>
                </div>
                {payment.reference_no && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Reference No.:</dt>
                    <dd className="font-mono font-semibold text-[#111111]">{payment.reference_no}</dd>
                  </div>
                )}
                {payment.invoice && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Invoice Ref.:</dt>
                    <dd className="font-mono font-semibold text-[#111111]">{payment.invoice.invoice_number}</dd>
                  </div>
                )}
                {payment.invoice?.quotation && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Quotation Ref.:</dt>
                    <dd className="font-mono font-medium text-[#222222]">{payment.invoice.quotation.quote_number}</dd>
                  </div>
                )}
                <div className="flex justify-between gap-2 pt-0.5">
                  <dt className="text-slate-500">This Receipt:</dt>
                  <dd className={`font-bold tabular-nums text-[#111111] ${isVoid ? "line-through text-red-600" : ""}`}>
                    {formatLKR(payment.amount)}
                  </dd>
                </div>
              </dl>
            </div>
          </section>

          {/* Signature Black & Gold Description Table (Clean 2-Column: Description + Total) */}
          <section className="mt-6">
            <table className="a4-table w-full border-collapse border border-[#231F20] text-[12px]">
              <thead>
                <tr>
                  <th className="border border-[#231F20] bg-[#F2C900] px-3.5 py-2.5 text-left text-[11px] font-bold tracking-wider text-[#111111] uppercase">
                    DESCRIPTION
                  </th>
                  <th className="w-[155px] border border-[#231F20] bg-[#231F20] px-3.5 py-2.5 text-right text-[11px] font-semibold tracking-wider text-white uppercase">
                    TOTAL (LKR)
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-[#231F20] px-3.5 py-3 align-top">
                    <div className="font-semibold text-[#111111]">
                      {refDocNo ? `${refDocNo}` : payment.project?.title ?? "Contract Payment"}
                      {payment.project?.title && refDocNo ? ` — ${payment.project.title}` : ""}
                    </div>
                    {payment.invoice?.quotation?.is_variation && payment.invoice.quotation.variation_title && (
                      <div className="mt-0.5 text-[11px] text-slate-600">
                        Variation: {payment.invoice.quotation.variation_title}
                      </div>
                    )}
                    <div className="mt-1 text-[11px] text-slate-500">
                      Current Payment: {payment.milestone_label || MILESTONE_LABEL[payment.milestone_type]}
                    </div>
                  </td>
                  <td className="border border-[#231F20] px-3.5 py-3 text-right align-middle font-semibold tabular-nums text-[#111111]">
                    {plainMoney(ledger.contractTotal)}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Cumulative Payment Statement Ledger (Exact Client Receipt Style) */}
            <div className="avoid-break mt-3.5 ml-auto w-full max-w-[440px]">
              {/* Contract Total */}
              <div className="flex items-center justify-between border-b border-slate-300 px-3 py-2 text-[12px]">
                <span className="font-bold tracking-wide text-[#222222] uppercase">TOTAL</span>
                <span className="font-semibold tabular-nums text-[#111111]">{plainMoney(ledger.contractTotal)}</span>
              </div>

              {/* Chronological Installment Breakdown (1ST, 2ND, 3RD...) */}
              <div className="space-y-1.5 border-b border-slate-300 px-3 py-3 text-[11.5px]">
                {ledger.payments.map((p, idx) => {
                  const ord = ordinalLabel(idx + 1);
                  const isCurrent = p.id === payment.id;
                  const stageName = (p.milestone_label || MILESTONE_LABEL[p.milestone_type]).toUpperCase();
                  return (
                    <div
                      key={p.id}
                      className={`flex items-baseline justify-between gap-3 rounded px-1.5 py-0.5 ${
                        isCurrent ? "bg-[#F2C900]/20 font-semibold text-[#111111]" : "text-[#333333]"
                      }`}
                    >
                      <span className="text-[10.5px] leading-snug tracking-wide">
                        <span className="font-bold">
                          {ord.num}
                          <sup className="text-[8px]">{ord.sup}</sup>
                        </span>{" "}
                        {stageName}{" "}
                        <span className="text-slate-500">{formatDateSlash(p.payment_date)}</span>
                        {isCurrent && (
                          <span className="ml-1.5 inline-block rounded bg-[#231F20] px-1.5 py-0.2 text-[8.5px] font-bold tracking-wider text-[#F2C900] uppercase">
                            THIS RECEIPT
                          </span>
                        )}
                      </span>
                      <span
                        className={`shrink-0 font-semibold tabular-nums ${
                          p.status === "void" ? "line-through text-red-600" : "text-[#111111]"
                        }`}
                      >
                        ({plainMoney(p.amount)})
                      </span>
                    </div>
                  );
                })}

                {hasDiscount && (
                  <div className="flex items-baseline justify-between gap-3 px-1.5 py-0.5 text-[10.5px] text-amber-800">
                    <span>
                      <strong className="uppercase">SETTLEMENT DISCOUNT / WAIVED</strong>
                      {ledger.discountReason ? ` — ${ledger.discountReason}` : ""}
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums">({plainMoney(ledger.discountAmount)})</span>
                  </div>
                )}
              </div>

              {/* Total Payment Received */}
              <div className="flex items-center justify-between border-b border-slate-300 px-3 py-2.5 text-[12px]">
                <span className="font-bold tracking-wide text-[#111111] uppercase">TOTAL PAYMENT RECEIVED</span>
                <span className="text-[14px] font-bold tabular-nums text-[#111111]">
                  {plainMoney(ledger.totalReceived)}
                </span>
              </div>

              {/* Balance Amount Highlight Bar (Charcoal + Gold matching Quotation) */}
              <div className="mt-1 flex items-center justify-between bg-[#231F20] px-3.5 py-2.5 text-white">
                <span className="text-[11.5px] font-bold tracking-wider uppercase">BALANCE AMOUNT</span>
                <span className="text-[15px] font-bold tabular-nums text-[#F2C900]">
                  Rs. {plainMoney(ledger.balanceAmount)}
                </span>
              </div>
            </div>
          </section>

          {/* Amount Received This Receipt in Words + Realization Note */}
          <section className="avoid-break mt-5 rounded border border-slate-200 bg-[#FAFBFD] px-4 py-2.5 text-[11px] leading-relaxed text-[#333333]">
            <p>
              <strong className="text-[#111111]">Amount Received (This Receipt):</strong>{" "}
              <span className="font-semibold text-[#111111]">{formatLKR(payment.amount)}</span>{" "}
              <span className="italic text-slate-600">({amountToWordsLKR(payment.amount)})</span>
            </p>
            <p className="mt-1 text-[10px] text-slate-500">
              Note: All cheque payments are accepted subject to realization. This is an official computer-generated
              receipt issued by Prime Aluminium (Pvt) Ltd.
            </p>
          </section>

          {/* Closing & Dotted Signature Lines (matching Quotation) */}
          <section className="avoid-break mt-7 pt-1">
            <p className="text-[11.5px] font-semibold tracking-wide text-[#222222] uppercase">
              THANK YOU FOR YOUR EARLY ATTENTION
            </p>

            <div className="mt-10 flex items-end justify-between gap-12 text-[11px]">
              <div className="w-48 text-center">
                <div className="border-t border-dotted border-[#231F20] pt-1.5 font-medium text-[#111111]">
                  Authorised Signature
                </div>
                <p className="text-[10px] text-slate-500">Prime Aluminium (Pvt) Ltd.</p>
              </div>

              <div className="w-44 text-center">
                <div className="border-t border-dotted border-[#231F20] pt-1.5 font-medium text-[#111111]">
                  Customer
                </div>
                {customer?.name && <p className="text-[10px] text-slate-500">{customer.name}</p>}
              </div>
            </div>
          </section>
                </div>
              </td>
            </tr>
          </tbody>
        </table>

        {/* Screen-only Prime Aluminium Footer + Signature 2-Tone Bottom Bar */}
        <footer className="mt-auto pt-6 print:hidden">
          <ContactFooter />
        </footer>
      </article>
    </div>
  );
}

export default function PaymentReceiptPrintPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-100 text-slate-600">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden />
          Loading official receipt…
        </div>
      }
    >
      <PaymentReceiptPrintInner />
    </Suspense>
  );
}

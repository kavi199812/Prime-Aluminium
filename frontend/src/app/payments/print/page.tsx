"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Loader2, Printer } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { BrandLogo } from "@/components/brand-logo";
import { Button } from "@/components/ui/button";
import { api, getErrorMessage } from "@/lib/api";
import { formatDate, formatLKR } from "@/lib/formatters";
import { amountToWordsLKR } from "@/lib/money";
import type { MilestoneType, Payment, PaymentMethod } from "@/types/models";

const MILESTONE_LABEL: Record<MilestoneType, string> = {
  advance_50: "Advance Payment (50%)",
  progress_30: "Progress Payment (30%)",
  final_20: "Final Payment (20%)",
  custom: "Custom / Part Payment",
};

const METHOD_LABEL: Record<PaymentMethod, string> = {
  bank_transfer: "Bank Transfer",
  cheque: "Cheque",
  cash: "Cash",
};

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

  if (authLoading || loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 text-slate-600">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden />
        Loading official receipt…
      </div>
    );
  }

  if (error || !payment) {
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
          <Button size="sm" onClick={() => window.print()}>
            <Printer className="mr-2 h-4 w-4" aria-hidden />
            Print / Download Receipt
          </Button>
        </div>
      </div>

      {/* A4 Official Payment Receipt */}
      <article className="a4-sheet relative mx-auto my-6 w-full max-w-[210mm] bg-white px-8 py-8 text-slate-900 shadow-lg ring-1 ring-slate-300 print:my-0 print:px-0 print:py-0 print:shadow-none print:ring-0">
        {isVoid && (
          <div
            aria-label="Void receipt watermark"
            className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
          >
            <span className="-rotate-30 select-none border-8 border-red-500/30 px-10 py-3 text-7xl font-black tracking-[0.25em] text-red-500/20">
              VOID
            </span>
          </div>
        )}

        {/* Branded Header */}
        <header className="border-b-2 border-slate-900 pb-4">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="flex items-center gap-3.5">
              <BrandLogo size="md" className="rounded-md bg-slate-900 shadow-none" />
              <div>
                <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
                  Prime Aluminium (Pvt) Ltd.
                </h1>
                <p className="text-[10px] font-bold tracking-[0.22em] text-sky-800 uppercase">
                  FABRICATION BEYOND YOUR IMAGINATION
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  +94 (77) 476 1805 &nbsp;|&nbsp; info.primealuminium@gmail.com
                </p>
              </div>
            </div>

            <div className="text-left sm:text-right">
              <span className="inline-block rounded bg-slate-900 px-3.5 py-1 text-sm font-bold tracking-[0.16em] text-white uppercase">
                OFFICIAL PAYMENT RECEIPT
              </span>
              <p className="mt-1.5 font-mono text-base font-bold text-slate-900">{payment.receipt_number}</p>
            </div>
          </div>
        </header>

        {isVoid && payment.void_reason && (
          <div className="mt-4 rounded border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800">
            <strong>VOIDED RECEIPT:</strong> {payment.void_reason}
          </div>
        )}

        {/* Received From & Receipt Metadata */}
        <section className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-12">
          <div className="rounded border border-slate-300 bg-slate-50/60 p-4 sm:col-span-7">
            <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">Received With Thanks From</p>
            <p className="mt-1 text-base font-bold text-slate-900">{customer?.name ?? "—"}</p>
            {customer?.address && <p className="mt-0.5 text-xs whitespace-pre-line text-slate-700">{customer.address}</p>}
            <div className="mt-1.5 flex flex-wrap gap-x-4 text-xs text-slate-600">
              {customer?.phone && <span>Tel: {customer.phone}</span>}
              {customer?.email && <span>Email: {customer.email}</span>}
            </div>
            {payment.project && (
              <div className="mt-3 border-t border-slate-200 pt-2 text-xs">
                <span className="font-semibold text-slate-600">Project: </span>
                <span className="font-mono font-semibold text-slate-900">{payment.project.project_code}</span>
                <span className="text-slate-800"> — {payment.project.title}</span>
              </div>
            )}
          </div>

          <div className="rounded border border-slate-300 p-4 sm:col-span-5">
            <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">Receipt Details</p>
            <dl className="mt-2 space-y-1.5 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Receipt No.:</dt>
                <dd className="font-mono font-bold text-slate-900">{payment.receipt_number}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Receipt Date:</dt>
                <dd className="font-medium text-slate-900">{formatDate(payment.payment_date)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Invoice Ref.:</dt>
                <dd className="font-mono font-medium text-slate-900">
                  {payment.invoice?.invoice_number ?? "Advance / On Account"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Payment Mode:</dt>
                <dd className="font-medium text-slate-900">{METHOD_LABEL[payment.payment_method]}</dd>
              </div>
              {payment.reference_no && (
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Reference No.:</dt>
                  <dd className="font-mono font-medium text-slate-900">{payment.reference_no}</dd>
                </div>
              )}
            </dl>
          </div>
        </section>

        {/* Highlighted Amount Box */}
        <section className="mt-6 rounded-md border-2 border-slate-900 bg-slate-50 p-5">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">Payment Towards</p>
              <p className="mt-0.5 text-sm font-bold text-slate-900">
                {payment.milestone_label || MILESTONE_LABEL[payment.milestone_type]}
              </p>
              <p className="mt-2 text-xs text-slate-700">
                <span className="font-semibold text-slate-600">Amount in Words: </span>
                <span className="italic">{amountToWordsLKR(payment.amount)}</span>
              </p>
            </div>
            <div className="shrink-0 rounded bg-slate-900 px-5 py-3 text-right text-white">
              <p className="text-[10px] font-semibold tracking-wider text-slate-300 uppercase">Amount Received</p>
              <p className={`mt-0.5 font-mono text-2xl font-extrabold tabular-nums ${isVoid ? "line-through opacity-60" : ""}`}>
                {formatLKR(payment.amount)}
              </p>
            </div>
          </div>
        </section>

        {/* Linked Invoice Account Statement */}
        {payment.invoice && (
          <section className="avoid-break mt-6">
            <h2 className="mb-2 text-xs font-bold tracking-wider text-slate-800 uppercase">
              Invoice Balance Summary ({payment.invoice.invoice_number})
            </h2>
            <table className="w-full border-collapse border border-slate-300 text-xs">
              <tbody>
                <tr>
                  <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium text-slate-700">
                    Total Invoice Value
                  </td>
                  <td className="w-44 border border-slate-300 px-3 py-2 text-right font-mono font-semibold tabular-nums">
                    {formatLKR(payment.invoice.total_amount)}
                  </td>
                </tr>
                <tr>
                  <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium text-emerald-800">
                    Total Paid to Date (incl. this receipt)
                  </td>
                  <td className="border border-slate-300 px-3 py-2 text-right font-mono font-semibold tabular-nums text-emerald-800">
                    {formatLKR(payment.invoice.paid_amount)}
                  </td>
                </tr>
                <tr className="bg-slate-900 font-bold text-white">
                  <td className="border border-slate-900 px-3 py-2">Remaining Balance Due</td>
                  <td className="border border-slate-900 px-3 py-2 text-right font-mono tabular-nums">
                    {formatLKR(payment.invoice.outstanding)}
                  </td>
                </tr>
              </tbody>
            </table>
          </section>
        )}

        {/* Legal / Realization note */}
        <section className="avoid-break mt-6 rounded border border-slate-200 bg-slate-50 px-4 py-2.5 text-[11px] text-slate-600">
          <strong>Note:</strong> All cheque payments are accepted subject to realization. This is an official computer-generated
          receipt issued by Prime Aluminium (Pvt) Ltd. and is immutable once recorded.
        </section>

        {/* Signatures */}
        <section className="avoid-break mt-14 grid grid-cols-2 gap-10 text-xs">
          <div>
            <div className="h-14 border-b border-slate-800" />
            <p className="mt-1.5 font-bold text-slate-900">Authorised Signature</p>
            <p className="text-[11px] text-slate-600">For Prime Aluminium (Pvt) Ltd. (Accounts)</p>
            <p className="mt-1 text-[11px] text-slate-500">Date: {formatDate(payment.payment_date)}</p>
          </div>
          <div>
            <div className="h-14 border-b border-slate-800" />
            <p className="mt-1.5 font-bold text-slate-900">Payer / Customer Acknowledgement</p>
            <p className="text-[11px] text-slate-600">{customer?.name ?? "Name & Signature"}</p>
            <p className="mt-1 text-[11px] text-slate-500">Date: _______________________</p>
          </div>
        </section>

        <footer className="mt-10 border-t border-slate-200 pt-2 text-center text-[10px] text-slate-500">
          Prime Aluminium (Pvt) Ltd. &nbsp;·&nbsp; FABRICATION BEYOND YOUR IMAGINATION &nbsp;·&nbsp; +94 (77) 476 1805 &nbsp;·&nbsp; info.primealuminium@gmail.com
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

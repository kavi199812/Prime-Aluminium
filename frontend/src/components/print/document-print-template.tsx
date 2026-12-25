"use client";

import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { Button } from "@/components/ui/button";
import { formatDate, formatLKR } from "@/lib/formatters";
import { computeStageAmounts, DEFAULT_MILESTONES } from "@/lib/money";
import type { Customer, Project, QuotationItem } from "@/types/models";

export interface PrintableDocumentProps {
  variant: "quotation" | "invoice";
  documentNumber: string;
  referenceQuoteNumber?: string | null;
  issueDate: string;
  secondaryDateLabel: "Valid Until" | "Due Date";
  secondaryDate: string | null;
  status: string;
  voidReason?: string | null;
  isExternalWord: boolean;
  isVariation?: boolean;
  variationTitle?: string | null;
  quotationScopeSummary?: string | null;
  totalAmount: string;
  discountAmount?: string;
  discountReason?: string | null;
  paidAmount?: string;
  outstandingAmount?: string;
  termsConditions?: string | null;
  items?: QuotationItem[];
  project?: Project;
  customer?: Customer;
  backHref: string;
  backLabel: string;
}

const STANDARD_TERMS: { title: string; body: string }[] = [
  {
    title: "Validity",
    body: "This quotation remains valid for thirty (30) days from the date of issue unless otherwise specified. Prices are subject to revision thereafter based on prevailing aluminium and glass market rates.",
  },
  {
    title: "Variations",
    body: "Any modifications to approved drawings, dimensions, glass specifications, finishes, or site scope after confirmation will be treated as variations and billed separately.",
  },
  {
    title: "Site Facilities",
    body: "The client shall provide clear site access, reliable power and water supply, scaffolding where applicable, and a secure dry area for storing fabricated aluminium sections and glass on site.",
  },
  {
    title: "Delivery & Installation",
    body: "Fabrication and installation schedules commence upon receipt of the 50% advance payment, written confirmation, and final site measurements.",
  },
  {
    title: "Damage & Delays",
    body: "Prime Aluminium (Pvt) Ltd. shall not be held liable for delays resulting from site unreadiness, civil works, force majeure, or damage caused to installed units by third parties after handover.",
  },
];

export function DocumentPrintTemplate(props: PrintableDocumentProps) {
  const {
    variant,
    documentNumber,
    referenceQuoteNumber,
    issueDate,
    secondaryDateLabel,
    secondaryDate,
    status,
    voidReason,
    isExternalWord,
    isVariation = false,
    variationTitle,
    quotationScopeSummary,
    totalAmount,
    discountAmount,
    discountReason,
    paidAmount,
    outstandingAmount,
    termsConditions,
    items = [],
    project,
    customer,
    backHref,
    backLabel,
  } = props;

  const isInvoice = variant === "invoice";
  const isVoid = status === "void";
  const stages =
    project?.payment_milestones && project.payment_milestones.length > 0
      ? project.payment_milestones
      : DEFAULT_MILESTONES;
  const stageAmounts = computeStageAmounts(totalAmount, stages);

  return (
    <div className="min-h-screen bg-slate-200 pb-12 print:min-h-0 print:bg-white print:pb-0">
      {/* Screen-only toolbar */}
      <div className="no-print sticky top-0 z-30 border-b border-slate-300 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[210mm] items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <Link href={backHref}>
              <Button variant="outline" size="sm">
                <ArrowLeft className="mr-1.5 h-4 w-4" aria-hidden />
                {backLabel}
              </Button>
            </Link>
            <span className="font-mono text-sm font-semibold text-slate-800">{documentNumber}</span>
          </div>
          <Button size="sm" onClick={() => window.print()}>
            <Printer className="mr-2 h-4 w-4" aria-hidden />
            Print / Save as PDF
          </Button>
        </div>
      </div>

      {/* Exact A4 sheet container (210mm x 297mm on screen, full width on @media print) */}
      <article className="a4-sheet relative mx-auto my-6 w-full max-w-[210mm] bg-white px-8 py-8 text-slate-900 shadow-lg ring-1 ring-slate-300 print:my-0 print:px-0 print:py-0 print:shadow-none print:ring-0">
        {isVoid && (
          <div
            aria-label="Void document watermark"
            className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
          >
            <span className="-rotate-30 select-none border-8 border-red-500/30 px-10 py-3 text-7xl font-black tracking-[0.25em] text-red-500/20">
              VOID
            </span>
          </div>
        )}

        {/* Branded Company Header */}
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
              <span className="inline-block rounded bg-slate-900 px-3.5 py-1 text-sm font-bold tracking-[0.18em] text-white uppercase">
                {isVariation ? (isInvoice ? "VARIATION INVOICE" : "VARIATION QUOTATION") : isInvoice ? "INVOICE" : "QUOTATION"}
              </span>
              <p className="mt-1.5 font-mono text-base font-bold text-slate-900">{documentNumber}</p>
            </div>
          </div>
        </header>

        {isVoid && voidReason && (
          <div className="mt-4 rounded border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800">
            <strong>VOIDED:</strong> {voidReason}
          </div>
        )}

        {/* Customer Details & Document Metadata Boxes */}
        <section className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-12">
          <div className="rounded border border-slate-300 bg-slate-50/60 p-3.5 sm:col-span-7">
            <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              {isInvoice ? "Bill To" : "Quotation Prepared For"}
            </p>
            <p className="mt-1 text-sm font-bold text-slate-900">{customer?.name ?? "—"}</p>
            {customer?.address && <p className="mt-0.5 text-xs whitespace-pre-line text-slate-700">{customer.address}</p>}
            <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-slate-600">
              {customer?.phone && <span>Tel: {customer.phone}</span>}
              {customer?.email && <span>Email: {customer.email}</span>}
            </div>
            {project && (
              <div className="mt-2.5 border-t border-slate-200 pt-2 text-xs">
                <span className="font-semibold text-slate-700">Project: </span>
                <span className="text-slate-900">{project.title}</span>
                {isVariation && variationTitle && (
                  <div className="mt-1">
                    <span className="font-semibold text-sky-900">Variation: </span>
                    <span className="font-medium text-slate-900">{variationTitle}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="rounded border border-slate-300 p-3.5 sm:col-span-5">
            <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">Document Details</p>
            <dl className="mt-1.5 space-y-1 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">{isInvoice ? "Invoice No.:" : "Quote No.:"}</dt>
                <dd className="font-mono font-bold text-slate-900">{documentNumber}</dd>
              </div>
              {isInvoice && referenceQuoteNumber && (
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Ref. Quote No.:</dt>
                  <dd className="font-mono font-medium text-slate-800">{referenceQuoteNumber}</dd>
                </div>
              )}
              {project?.project_code && (
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Project Code:</dt>
                  <dd className="font-mono font-medium text-slate-800">{project.project_code}</dd>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Issue Date:</dt>
                <dd className="font-medium text-slate-900">{formatDate(issueDate)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">{secondaryDateLabel}:</dt>
                <dd className="font-medium text-slate-900">{formatDate(secondaryDate)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Currency:</dt>
                <dd className="font-medium text-slate-900">Sri Lankan Rupees (LKR)</dd>
              </div>
            </dl>
          </div>
        </section>

        {/* Line Items Table OR Scope Summary Block (External Word Mode) */}
        <section className="mt-6">
          {isExternalWord || items.length === 0 ? (
            <div className="rounded border border-slate-300">
              <div className="border-b border-slate-300 bg-slate-900 px-3.5 py-2 text-xs font-bold tracking-wider text-white uppercase">
                Scope of Works Summary {isExternalWord ? "(External BOQ / Word Quotation)" : ""}
              </div>
              <div className="p-4 text-xs leading-relaxed whitespace-pre-line text-slate-800">
                {quotationScopeSummary?.trim() ||
                  project?.scope_summary?.trim() ||
                  "Supply, fabrication, and installation of aluminium works as per agreed specification."}
              </div>
              <div className="flex items-center justify-between border-t border-slate-300 bg-slate-100 px-4 py-3">
                <span className="text-xs font-bold tracking-wide text-slate-700 uppercase">
                  Lump-Sum Contract Value (LKR)
                </span>
                <span className="font-mono text-base font-extrabold tabular-nums text-slate-900">
                  {formatLKR(totalAmount)}
                </span>
              </div>
            </div>
          ) : (
            <table className="a4-table w-full border-collapse border border-slate-300 text-xs">
              <thead>
                <tr className="bg-slate-900 text-left text-[11px] font-semibold text-white">
                  <th className="w-10 border border-slate-700 px-2 py-2 text-center">No.</th>
                  <th className="w-16 border border-slate-700 px-2 py-2">Dwg. No.</th>
                  <th className="w-24 border border-slate-700 px-2 py-2">Area</th>
                  <th className="border border-slate-700 px-2 py-2">Description</th>
                  <th className="w-12 border border-slate-700 px-2 py-2 text-center">Unit</th>
                  <th className="w-16 border border-slate-700 px-2 py-2 text-right">Qty</th>
                  <th className="w-24 border border-slate-700 px-2 py-2 text-right">Rate (Rs.)</th>
                  <th className="w-28 border border-slate-700 px-2 py-2 text-right">Amount (Rs.)</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.item_no} className="even:bg-slate-50/70">
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-mono text-slate-600">
                      {item.item_no}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 font-mono text-slate-700">
                      {item.dwg_no || "—"}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-slate-700">{item.area || "—"}</td>
                    <td className="border border-slate-300 px-2 py-1.5 whitespace-pre-line text-slate-900">
                      {item.description}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center text-slate-700">
                      {item.unit || "—"}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right font-mono tabular-nums text-slate-800">
                      {item.qty}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right font-mono tabular-nums text-slate-800">
                      {formatLKR(item.rate).replace(/^Rs\.\s*/, "")}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                      {formatLKR(item.amount).replace(/^Rs\.\s*/, "")}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 font-bold">
                  <td colSpan={7} className="border border-slate-300 px-3 py-2 text-right uppercase">
                    Grand Total (LKR)
                  </td>
                  <td className="border border-slate-300 px-2 py-2 text-right font-mono text-sm tabular-nums text-slate-900">
                    {formatLKR(totalAmount)}
                  </td>
                </tr>
              </tfoot>
            </table>
          )}

          {/* Invoice payment balance summary */}
          {isInvoice && paidAmount !== undefined && outstandingAmount !== undefined && (
            <div className="avoid-break mt-3 ml-auto w-full max-w-xs rounded border border-slate-300 text-xs">
              <div className="flex justify-between border-b border-slate-200 px-3 py-1.5">
                <span className="text-slate-600">Invoice Total</span>
                <span className="font-mono font-semibold tabular-nums">{formatLKR(totalAmount)}</span>
              </div>
              {discountAmount && discountAmount !== "0.00" && (
                <div className="border-b border-slate-200 px-3 py-1.5 text-amber-800">
                  <div className="flex justify-between">
                    <span>Less: Settlement Discount</span>
                    <span className="font-mono font-semibold tabular-nums">− {formatLKR(discountAmount)}</span>
                  </div>
                  {discountReason && (
                    <p className="mt-0.5 text-[10px] text-amber-700/90">{discountReason}</p>
                  )}
                </div>
              )}
              <div className="flex justify-between border-b border-slate-200 px-3 py-1.5 text-emerald-800">
                <span>Paid to Date</span>
                <span className="font-mono font-semibold tabular-nums">{formatLKR(paidAmount)}</span>
              </div>
              <div className="flex justify-between bg-slate-900 px-3 py-2 font-bold text-white">
                <span>Balance Due</span>
                <span className="font-mono tabular-nums">{formatLKR(outstandingAmount)}</span>
              </div>
            </div>
          )}
        </section>

        {/* Dynamic Payment Terms Table */}
        <section className="avoid-break mt-6">
          <h2 className="mb-2 text-xs font-bold tracking-wider text-slate-800 uppercase">
            Payment Terms ({stages.length} {stages.length === 1 ? "Stage" : "Stages"})
          </h2>
          <table className="w-full border-collapse border border-slate-300 text-xs">
            <thead>
              <tr className="bg-slate-100 text-left text-[11px] font-semibold text-slate-700">
                <th className="border border-slate-300 px-3 py-1.5">Stage</th>
                <th className="w-20 border border-slate-300 px-3 py-1.5 text-center">Share</th>
                <th className="border border-slate-300 px-3 py-1.5">Milestone Description</th>
                <th className="w-36 border border-slate-300 px-3 py-1.5 text-right">Amount (LKR)</th>
              </tr>
            </thead>
            <tbody>
              {stages.map((stage, idx) => (
                <tr key={`${stage.label}-${idx}`} className={idx % 2 === 1 ? "bg-slate-50/60" : ""}>
                  <td className="border border-slate-300 px-3 py-1.5 font-semibold">{stage.label}</td>
                  <td className="border border-slate-300 px-3 py-1.5 text-center font-mono font-semibold">
                    {stage.percentage}%
                  </td>
                  <td className="border border-slate-300 px-3 py-1.5 text-slate-700">
                    {stage.description || `Stage ${idx + 1} milestone payment`}
                  </td>
                  <td className="border border-slate-300 px-3 py-1.5 text-right font-mono font-medium tabular-nums">
                    {formatLKR(stageAmounts[idx] ?? "0.00")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* Standard Terms & Conditions */}
        <section className="avoid-break mt-6">
          <h2 className="mb-2 text-xs font-bold tracking-wider text-slate-800 uppercase">Terms &amp; Conditions</h2>
          <ol className="list-decimal space-y-1 pl-4 text-[11px] leading-relaxed text-slate-700">
            {STANDARD_TERMS.map((t) => (
              <li key={t.title}>
                <strong className="text-slate-900">{t.title}:</strong> {t.body}
              </li>
            ))}
          </ol>

          {termsConditions?.trim() && (
            <div className="mt-3 rounded border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-700">
              <p className="font-semibold text-slate-900">Additional Notes:</p>
              <p className="mt-0.5 whitespace-pre-line">{termsConditions.trim()}</p>
            </div>
          )}
        </section>

        {/* Signatures */}
        <section className="avoid-break mt-10 grid grid-cols-2 gap-10 pt-4 text-xs">
          <div>
            <div className="h-14 border-b border-slate-800" />
            <p className="mt-1.5 font-bold text-slate-900">Authorised Signature</p>
            <p className="text-[11px] text-slate-600">For Prime Aluminium (Pvt) Ltd.</p>
            <p className="mt-1 text-[11px] text-slate-500">Date: _______________________</p>
          </div>

          <div>
            <div className="h-14 border-b border-slate-800" />
            <p className="mt-1.5 font-bold text-slate-900">Customer Acceptance</p>
            <p className="text-[11px] text-slate-600">
              {customer?.name ? `For ${customer.name}` : "Name, Signature & Company Stamp"}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">Date: _______________________</p>
          </div>
        </section>

        {/* Footer */}
        <footer className="mt-8 border-t border-slate-200 pt-2 text-center text-[10px] text-slate-500">
          Prime Aluminium (Pvt) Ltd. &nbsp;·&nbsp; FABRICATION BEYOND YOUR IMAGINATION &nbsp;·&nbsp; +94 (77) 476 1805 &nbsp;·&nbsp; info.primealuminium@gmail.com
        </footer>
      </article>
    </div>
  );
}

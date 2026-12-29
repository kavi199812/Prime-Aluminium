"use client";

import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatLKR } from "@/lib/formatters";
import { computeStageAmounts, DEFAULT_MILESTONES, toCents } from "@/lib/money";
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

const GENERAL_TERMS: { title: string; body: string }[] = [
  {
    title: "Validity",
    body: "Quotation is valid for 30 days from the date of issue.",
  },
  {
    title: "Variations",
    body: "Any changes in design, material, or scope after confirmation will be charged additionally.",
  },
  {
    title: "Damages & Delays",
    body: "The Company is not responsible for damages or delays caused by third-party contractors or incomplete site preparation.",
  },
  {
    title: "Storage & Safety",
    body: "Safe storage space for materials and tools to be arranged at site by the client.",
  },
  {
    title: "Power & Water Supply",
    body: "To be provided by the client at no additional cost.",
  },
  {
    title: "Delivery Period",
    body: "Supply and installation will be scheduled within the agreed timeline, subject to material availability and site readiness.",
  },
];

function formatDateDash(iso?: string | null): string {
  if (!iso) return "-";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!m) return iso;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

function plainMoney(raw: string | number | null | undefined): string {
  return formatLKR(raw).replace(/^Rs\.\s*/, "");
}

function formatQtyDisplay(item: QuotationItem): string {
  const qtyCents = toCents(item.qty) ?? BigInt(0);
  const rateCents = toCents(item.rate) ?? BigInt(0);
  const unitClean = (item.unit ?? "").trim();
  const unitLower = unitClean.toLowerCase();

  if (qtyCents <= BigInt(0)) {
    return "-";
  }

  const isWhole = qtyCents % BigInt(100) === BigInt(0);
  const wholeStr = (qtyCents / BigInt(100)).toString();
  const qty2dp = item.qty;

  // Fixed/unit lump-sum row (rate == 0), e.g., "1 UNIT"
  if (rateCents <= BigInt(0)) {
    if (!unitClean || unitClean === "-") {
      return "-";
    }
    return `${isWhole ? wholeStr : qty2dp} ${unitClean.toUpperCase()}`;
  }

  // Standard Sq.ft / rate row
  if (!unitClean || unitLower === "sqft" || unitLower === "sq.ft" || unitLower === "sq ft") {
    return qty2dp;
  }

  return `${isWhole ? wholeStr : qty2dp} ${unitClean.toUpperCase()}`;
}

function formatRateDisplay(item: QuotationItem): string {
  const rateCents = toCents(item.rate) ?? BigInt(0);
  if (rateCents <= BigInt(0)) {
    return "-";
  }
  return plainMoney(item.rate);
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
  const hasDiscount = Boolean(discountAmount && (toCents(discountAmount) ?? BigInt(0)) > BigInt(0));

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
          <Button size="sm" onClick={() => window.print()} className="bg-[#231F20] text-white hover:bg-black">
            <Printer className="mr-2 h-4 w-4 text-[#F2C900]" aria-hidden />
            Print / Save as PDF
          </Button>
        </div>
      </div>

      {/* Print-only fixed repeating top bar & bottom footer on EVERY printed A4 page */}
      <div className="pointer-events-none fixed top-0 right-0 left-0 z-50 hidden bg-white print:block">
        <BrandAccentBar />
      </div>
      <div className="pointer-events-none fixed right-0 bottom-0 left-0 z-50 hidden bg-white pt-1.5 print:block">
        <ContactFooter />
      </div>

      {/* Official Prime Aluminium A4 Sheet */}
      <article className="a4-sheet relative mx-auto my-6 flex min-h-[275mm] w-full max-w-[210mm] flex-col bg-white px-9 py-6 text-[#1a1a1a] shadow-lg ring-1 ring-slate-300 print:my-0 print:block print:min-h-0 print:px-0 print:py-0 print:shadow-none print:ring-0">
        {isVoid && (
          <div
            aria-label="Void document watermark"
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
          {/* Official Letterhead Header */}
          <header className="flex items-start gap-6">
            <div className="shrink-0 pt-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo.png"
                alt="Prime Aluminium (Pvt) Ltd."
                className="h-28 w-auto object-contain"
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h1 className="text-[26px] font-bold leading-tight tracking-tight text-[#111111]">
                    Prime Aluminium (Pvt) Ltd.
                  </h1>
                  <p className="mt-0.5 text-right text-[9.5px] font-medium tracking-[0.14em] text-[#333333] uppercase">
                    FABRICATION BEYOND YOUR IMAGINATION.
                  </p>
                </div>

                {(isInvoice || isVariation) && (
                  <span className="inline-block rounded bg-[#231F20] px-3 py-1 text-[11px] font-bold tracking-[0.16em] text-[#F2C900] uppercase">
                    {isVariation
                      ? isInvoice
                        ? "VARIATION INVOICE"
                        : "VARIATION QUOTATION"
                      : "TAX / COMMERCIAL INVOICE"}
                  </span>
                )}
              </div>

              <p className="mt-3 text-[11px] leading-[1.55] text-[#222222]">
                We Provide High-Quality Services And Quality-Assured Products Trusted By Consumers. Ceiling, Tempered
                Glass Panel, Aluminium Pantry Cupboards, Aluminium Doors, Aluminum Windows, Aluminium Partitions,
                Aluminium Louvers, Aluminium Composite Panel, Shower Cubicles, Hand Railings, Flooring, ACP And Glazing
                Work.
              </p>
            </div>
          </header>

          {isVoid && voidReason && (
            <div className="mt-4 rounded border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800">
              <strong>VOIDED:</strong> {voidReason}
            </div>
          )}

          {/* Customer Details (Left) & Date / Reference Number (Right) */}
          <section className="mt-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <table className="w-full max-w-[290px] border-collapse text-[11.5px]">
              <tbody>
                <tr className="border-b border-slate-300">
                  <td className="w-[82px] py-1 pr-2 font-bold text-[#111111]">Name</td>
                  <td className="py-1 font-bold text-[#111111]">{customer?.name ?? "-"}</td>
                </tr>
                <tr className="border-b border-slate-300">
                  <td className="py-1 pr-2 text-[#222222]">Phone No</td>
                  <td className="py-1 text-[#222222]">{customer?.phone || "-"}</td>
                </tr>
                <tr className="border-b border-slate-300">
                  <td className="py-1 pr-2 text-[#222222]">Address</td>
                  <td className="py-1 font-semibold whitespace-pre-line text-[#111111]">{customer?.address || "-"}</td>
                </tr>
                {project?.title && (
                  <tr className="border-b border-slate-300">
                    <td className="py-1 pr-2 text-[#222222]">Project</td>
                    <td className="py-1 text-[#222222]">
                      {project.title}
                      {isVariation && variationTitle ? ` — ${variationTitle}` : ""}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            <div className="text-left text-[11.5px] leading-[1.6] text-[#333333] sm:text-right">
              <div>
                <span>Date: </span>
                <span className="font-medium text-[#111111]">{formatDateDash(issueDate)}</span>
              </div>
              <div>
                <span>{isInvoice ? "Invoice Number: " : "Reference Number: "}</span>
                <span className="font-semibold text-[#111111]">{documentNumber}</span>
              </div>
              {isInvoice && referenceQuoteNumber && (
                <div>
                  <span>Ref. Quotation: </span>
                  <span className="font-medium text-[#111111]">{referenceQuoteNumber}</span>
                </div>
              )}
              {secondaryDate && (
                <div>
                  <span>{secondaryDateLabel}: </span>
                  <span className="font-medium text-[#111111]">{formatDateDash(secondaryDate)}</span>
                </div>
              )}
            </div>
          </section>

          {/* Opening Line */}
          <p className="mt-5 text-[11.5px] text-slate-500">
            {isInvoice
              ? "Thank you for your business. Please find the invoice summary for the agreed works below."
              : "Thank you for your interest in our company and the opportunity to quote."}
          </p>

          {/* Signature Black & Yellow BOQ Table OR Lump-Sum Scope Table */}
          <section className="mt-3">
            {isExternalWord || items.length === 0 ? (
              <table className="a4-table w-full border-collapse border border-[#231F20] text-[11.5px]">
                <thead>
                  <tr>
                    <th className="w-[38px] border border-[#231F20] bg-[#231F20] px-2 py-2.5 text-center font-semibold text-white">
                      No
                    </th>
                    <th className="w-[130px] border border-[#231F20] bg-[#231F20] px-2 py-2.5 text-center font-semibold text-white">
                      Project / Area
                    </th>
                    <th className="border border-[#231F20] bg-[#F2C900] px-3 py-2.5 text-center font-bold text-[#111111]">
                      Description (Scope of Works)
                    </th>
                    <th className="w-[110px] border border-[#231F20] bg-[#231F20] px-2 py-2.5 text-center font-semibold text-white">
                      Total Value
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-[#231F20] px-2 py-3 text-center align-middle font-medium">01</td>
                    <td className="border border-[#231F20] px-2.5 py-3 text-center align-middle font-medium">
                      {isVariation && variationTitle ? variationTitle : project?.title || "Contract Works"}
                    </td>
                    <td className="border border-[#231F20] px-3 py-3 text-left align-top leading-[1.55] whitespace-pre-line">
                      {quotationScopeSummary?.trim() ||
                        project?.scope_summary?.trim() ||
                        "Supply, fabrication, and installation of aluminium works as per agreed specification."}
                    </td>
                    <td className="border border-[#231F20] px-2.5 py-3 text-right align-bottom font-medium tabular-nums">
                      {plainMoney(totalAmount)}
                    </td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr>
                    <td className="border border-[#231F20] px-2 py-2" />
                    <td colSpan={2} className="border border-[#231F20] px-3 py-2 font-bold tracking-wide text-[#111111] uppercase">
                      TOTAL AMOUNT
                    </td>
                    <td className="border border-[#231F20] px-2.5 py-2 text-right font-bold tabular-nums text-[#111111]">
                      {plainMoney(totalAmount)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            ) : (
              <table className="a4-table w-full border-collapse border border-[#231F20] text-[11px]">
                <thead>
                  <tr>
                    <th className="w-[34px] border border-[#231F20] bg-[#231F20] px-1.5 py-2.5 text-center font-semibold text-white">
                      No
                    </th>
                    <th className="w-[46px] border border-[#231F20] bg-[#231F20] px-1.5 py-2.5 text-center font-semibold leading-tight text-white">
                      Dwg
                      <br />
                      No.
                    </th>
                    <th className="w-[108px] border border-[#231F20] bg-[#231F20] px-2 py-2.5 text-center font-semibold text-white">
                      Area
                    </th>
                    <th className="border border-[#231F20] bg-[#F2C900] px-3 py-2.5 text-center font-bold text-[#111111]">
                      Description
                    </th>
                    <th className="w-[74px] border border-[#231F20] bg-[#231F20] px-1.5 py-2.5 text-center font-semibold text-white">
                      Unit/Sq.ft
                    </th>
                    <th className="w-[74px] border border-[#231F20] bg-[#231F20] px-1.5 py-2.5 text-center font-semibold text-white">
                      Price/Sq. ft
                    </th>
                    <th className="w-[90px] border border-[#231F20] bg-[#231F20] px-2 py-2.5 text-center font-semibold text-white">
                      Total Value
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.item_no}>
                      <td className="border border-[#231F20] px-1.5 py-2.5 text-center align-middle font-medium">
                        {String(item.item_no).padStart(2, "0")}
                      </td>
                      <td className="border border-[#231F20] px-1.5 py-2.5 text-center align-middle">
                        {item.dwg_no || "-"}
                      </td>
                      <td className="border border-[#231F20] px-2 py-2.5 text-center align-middle leading-snug whitespace-pre-line">
                        {item.area || "-"}
                      </td>
                      <td className="border border-[#231F20] px-2.5 py-2.5 text-left align-top leading-[1.45] whitespace-pre-line text-[#111111]">
                        {item.description}
                      </td>
                      <td className="border border-[#231F20] px-1.5 py-2.5 text-center align-bottom tabular-nums">
                        {formatQtyDisplay(item)}
                      </td>
                      <td className="border border-[#231F20] px-1.5 py-2.5 text-center align-bottom tabular-nums">
                        {formatRateDisplay(item)}
                      </td>
                      <td className="border border-[#231F20] px-2 py-2.5 text-right align-bottom font-medium tabular-nums">
                        {plainMoney(item.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td className="border border-[#231F20] px-1.5 py-2" />
                    <td className="border border-[#231F20] px-1.5 py-2" />
                    <td colSpan={4} className="border border-[#231F20] px-2.5 py-2 font-bold tracking-wide text-[#111111] uppercase">
                      TOTAL AMOUNT
                    </td>
                    <td className="border border-[#231F20] px-2 py-2 text-right font-bold tabular-nums text-[#111111]">
                      {plainMoney(totalAmount)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            )}

            {/* Bold Contract Summary Line (Exact Prime Aluminium Wording) */}
            <p className="mt-3.5 text-[12px] font-bold text-[#111111]">
              Total amount for the contract completes with transport and workmen{" "}
              <span className="tabular-nums">{formatLKR(totalAmount)}</span>
            </p>

            {/* Invoice Payment & Settlement Discount Balance Box */}
            {isInvoice && paidAmount !== undefined && outstandingAmount !== undefined && (
              <div className="avoid-break mt-4 ml-auto w-full max-w-xs border border-[#231F20] text-[11.5px]">
                <div className="flex justify-between border-b border-slate-300 px-3 py-1.5">
                  <span className="text-[#333333]">Invoice Total</span>
                  <span className="font-semibold tabular-nums">{formatLKR(totalAmount)}</span>
                </div>
                {hasDiscount && (
                  <div className="border-b border-slate-300 bg-amber-50/70 px-3 py-1.5 text-amber-900">
                    <div className="flex justify-between">
                      <span>Less: Settlement Discount</span>
                      <span className="font-semibold tabular-nums">− {formatLKR(discountAmount)}</span>
                    </div>
                    {discountReason && <p className="mt-0.5 text-[10px] text-amber-800">{discountReason}</p>}
                  </div>
                )}
                <div className="flex justify-between border-b border-slate-300 px-3 py-1.5 text-emerald-800">
                  <span>Paid to Date</span>
                  <span className="font-semibold tabular-nums">{formatLKR(paidAmount)}</span>
                </div>
                <div className="flex justify-between bg-[#231F20] px-3 py-2 font-bold text-white">
                  <span>Balance Due</span>
                  <span className="tabular-nums text-[#F2C900]">{formatLKR(outstandingAmount)}</span>
                </div>
              </div>
            )}
          </section>

          {/* General Terms & Conditions (Exact Prime Aluminium Wording) */}
          <section className="avoid-break mt-6">
            <h2 className="text-[11.5px] font-bold text-[#111111]">General Terms &amp; Conditions</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-[11px] leading-[1.5] text-[#222222]">
              {GENERAL_TERMS.map((t) => (
                <li key={t.title}>
                  <span className="font-medium text-[#111111]">{t.title}</span> – {t.body}
                </li>
              ))}
            </ul>
          </section>

          {/* Dynamic Payment Terms (Matching Project Milestones + Official Clauses) */}
          <section className="avoid-break mt-5">
            <h2 className="text-[11.5px] font-bold text-[#111111]">Payment Terms</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-[11px] leading-[1.5] text-[#222222]">
              {stages.map((stage, idx) => (
                <li key={`${stage.label}-${idx}`}>
                  <span className="font-medium text-[#111111]">{stage.label}</span> – {stage.percentage}% of the total{" "}
                  {isInvoice ? "invoice" : "quotation"} amount ({formatLKR(stageAmounts[idx] ?? "0.00")})
                  {stage.description ? ` — ${stage.description}` : ""}.
                </li>
              ))}
              <li>
                <span className="font-medium text-[#111111]">Delayed Payment</span> – Any delay in payments may affect
                the delivery and installation schedule.
              </li>
              <li>
                <span className="font-medium text-[#111111]">Mode of Payment</span> – Payments can be made via bank
                transfer, Cheque, or any mutually agreed method.
              </li>
            </ul>

            {termsConditions?.trim() && (
              <div className="mt-3 rounded border border-slate-300 bg-slate-50 px-3 py-2 text-[10.5px] leading-relaxed text-[#222222]">
                <p className="font-bold text-[#111111]">Additional Notes:</p>
                <p className="mt-0.5 whitespace-pre-line">{termsConditions.trim()}</p>
              </div>
            )}
          </section>

          {/* Closing & Signatures */}
          <section className="avoid-break mt-7 pt-2">
            <p className="text-[11.5px] font-bold text-[#111111]">Your early attention is most welcome</p>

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

        {/* Screen-only Contact Footer + Signature 2-Tone Bottom Bar */}
        <footer className="mt-auto pt-6 print:hidden">
          <ContactFooter />
        </footer>
      </article>
    </div>
  );
}

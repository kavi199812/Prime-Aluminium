"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { DocumentPrintTemplate } from "@/components/print/document-print-template";
import { Button } from "@/components/ui/button";
import { api, getErrorMessage } from "@/lib/api";
import type { Invoice } from "@/types/models";

function InvoicePrintInner() {
  const searchParams = useSearchParams();
  const id = searchParams.get("id");
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [invoice, setInvoice] = useState<Invoice | null>(null);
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
      setError("Missing invoice ID.");
      return;
    }
    let active = true;
    setLoading(true);
    api
      .get<{ data: Invoice }>(`/invoices/${id}`)
      .then((res) => {
        if (active) setInvoice(res.data.data);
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
    if (invoice) {
      document.title = `${invoice.invoice_number} | Prime Aluminium`;
    }
  }, [invoice]);

  if (authLoading || loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 text-slate-600">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden />
        Loading invoice…
      </div>
    );
  }

  if (error || !invoice) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-100 p-6 text-center">
        <p className="text-sm text-red-700">{error ?? "Invoice not found."}</p>
        <Link href="/invoices">
          <Button variant="outline">Back to Invoices</Button>
        </Link>
      </div>
    );
  }

  return (
    <DocumentPrintTemplate
      variant="invoice"
      documentNumber={invoice.invoice_number}
      referenceQuoteNumber={invoice.quotation?.quote_number}
      issueDate={invoice.issue_date}
      secondaryDateLabel="Due Date"
      secondaryDate={invoice.due_date}
      status={invoice.status}
      voidReason={invoice.void_reason}
      isExternalWord={invoice.quotation?.is_external_word ?? false}
      isVariation={invoice.quotation?.is_variation ?? false}
      variationTitle={invoice.quotation?.variation_title}
      quotationScopeSummary={invoice.quotation?.scope_summary}
      totalAmount={invoice.total_amount}
      discountAmount={invoice.discount_amount}
      discountReason={invoice.discount_reason}
      paidAmount={invoice.paid_amount}
      outstandingAmount={invoice.outstanding}
      termsConditions={invoice.quotation?.terms_conditions}
      items={invoice.quotation?.items}
      project={invoice.project}
      customer={invoice.project?.customer}
      backHref="/invoices"
      backLabel="Back to Invoices"
      pdfApiPath={`/invoices/${invoice.id}/pdf`}
    />
  );
}

export default function InvoicePrintPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-100 text-slate-600">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden />
          Loading invoice…
        </div>
      }
    >
      <InvoicePrintInner />
    </Suspense>
  );
}

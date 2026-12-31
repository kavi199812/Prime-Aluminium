"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { DocumentPrintTemplate } from "@/components/print/document-print-template";
import { Button } from "@/components/ui/button";
import { api, getErrorMessage } from "@/lib/api";
import type { Quotation } from "@/types/models";

function QuotationPrintInner() {
  const searchParams = useSearchParams();
  const id = searchParams.get("id");
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [quotation, setQuotation] = useState<Quotation | null>(null);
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
      setError("Missing quotation ID.");
      return;
    }
    let active = true;
    setLoading(true);
    api
      .get<{ data: Quotation }>(`/quotations/${id}`)
      .then((res) => {
        if (active) setQuotation(res.data.data);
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
    if (quotation) {
      document.title = `${quotation.quote_number} | Prime Aluminium`;
    }
  }, [quotation]);

  if (authLoading || loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 text-slate-600">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden />
        Loading quotation…
      </div>
    );
  }

  if (error || !quotation) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-100 p-6 text-center">
        <p className="text-sm text-red-700">{error ?? "Quotation not found."}</p>
        <Link href="/quotations">
          <Button variant="outline">Back to Quotations</Button>
        </Link>
      </div>
    );
  }

  return (
    <DocumentPrintTemplate
      variant="quotation"
      documentNumber={quotation.quote_number}
      issueDate={quotation.issue_date}
      secondaryDateLabel="Valid Until"
      secondaryDate={quotation.valid_until}
      status={quotation.status}
      isExternalWord={quotation.is_external_word}
      isVariation={quotation.is_variation}
      variationTitle={quotation.variation_title}
      quotationScopeSummary={quotation.scope_summary}
      totalAmount={quotation.total_amount}
      termsConditions={quotation.terms_conditions}
      items={quotation.items}
      project={quotation.project}
      customer={quotation.project?.customer}
      backHref="/quotations"
      backLabel="Back to Quotations"
      pdfApiPath={`/quotations/${quotation.id}/pdf`}
    />
  );
}

export default function QuotationPrintPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-100 text-slate-600">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden />
          Loading quotation…
        </div>
      }
    >
      <QuotationPrintInner />
    </Suspense>
  );
}

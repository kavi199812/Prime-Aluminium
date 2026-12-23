"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  FileCheck2,
  FileText,
  Loader2,
  Plus,
  Printer,
  Search,
  Send,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, getErrorMessage } from "@/lib/api";
import { formatDate, formatLKR } from "@/lib/formatters";
import type { Invoice, PaginatedResponse, Quotation, QuotationStatus } from "@/types/models";

const STATUS_BADGE: Record<QuotationStatus, { label: string; className: string }> = {
  draft: { label: "Draft", className: "bg-slate-100 text-slate-600" },
  sent: { label: "Sent", className: "bg-sky-50 text-sky-700" },
  approved: { label: "Approved", className: "bg-emerald-50 text-emerald-700" },
  rejected: { label: "Rejected", className: "bg-rose-50 text-rose-700" },
};

function defaultDueDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 30);
  return d.toISOString().slice(0, 10);
}

export default function QuotationsPage() {
  const { user } = useAuth();
  const canCreate = user?.role === "owner" || user?.role === "estimator";
  const canConvert = user?.role === "owner" || user?.role === "accountant";

  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ text: string; invoiceId?: number; invoiceNumber?: string } | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  // Convert-to-invoice modal state
  const [convertTarget, setConvertTarget] = useState<Quotation | null>(null);
  const [convertDueDate, setConvertDueDate] = useState<string>(defaultDueDate());
  const [converting, setConverting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = statusFilter !== "all" ? { status: statusFilter } : undefined;
      const res = await api.get<PaginatedResponse<Quotation>>("/quotations", { params });
      setQuotations(res.data.data);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return quotations;
    return quotations.filter((item) => {
      const hay = [
        item.quote_number,
        item.project?.project_code,
        item.project?.title,
        item.project?.customer?.name,
        item.invoice?.invoice_number,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [quotations, search]);

  async function updateStatus(quotation: Quotation, nextStatus: QuotationStatus) {
    setBusyId(quotation.id);
    setError(null);
    setBanner(null);
    try {
      const res = await api.patch<{ data: Quotation }>(`/quotations/${quotation.id}`, { status: nextStatus });
      setQuotations((prev) =>
        prev.map((row) => (row.id === quotation.id ? { ...row, status: res.data.data.status } : row)),
      );
      setBanner({ text: `${quotation.quote_number} marked as ${nextStatus}.` });
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusyId(null);
    }
  }

  async function confirmConvert() {
    if (!convertTarget) return;
    setConverting(true);
    setError(null);
    try {
      const res = await api.post<{ data: Invoice }>(`/quotations/${convertTarget.id}/convert-to-invoice`, {
        issue_date: new Date().toISOString().slice(0, 10),
        due_date: convertDueDate || null,
      });
      const invoice = res.data.data;
      setQuotations((prev) =>
        prev.map((row) =>
          row.id === convertTarget.id ? { ...row, status: "approved", invoice } : row,
        ),
      );
      setBanner({
        text: `Converted ${convertTarget.quote_number} to Invoice ${invoice.invoice_number} and confirmed project.`,
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoice_number,
      });
      setConvertTarget(null);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setConverting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Quotations</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage itemized builder quotations, quick-logged Word quotations, and invoice conversions.
          </p>
        </div>
        {canCreate && (
          <Link href="/quotations/new">
            <Button>
              <Plus className="mr-2 h-4 w-4" aria-hidden />
              New Quotation
            </Button>
          </Link>
        )}
      </div>

      {banner && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <span>{banner.text}</span>
          <div className="flex items-center gap-2">
            {banner.invoiceId && (
              <Link href={`/invoices/print?id=${banner.invoiceId}`} target="_blank" rel="noopener noreferrer">
                <Button size="sm" variant="outline" className="border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-100">
                  <Printer className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                  Print {banner.invoiceNumber}
                </Button>
              </Link>
            )}
            <button
              type="button"
              aria-label="Dismiss message"
              onClick={() => setBanner(null)}
              className="rounded p-1 text-emerald-700 hover:bg-emerald-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <Card>
        <CardContent className="p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-sm">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-slate-400" aria-hidden />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search quote no, customer, or project…"
                className="pl-8"
              />
            </div>

            <div className="inline-flex flex-wrap rounded-xl bg-[#F4F5F8] p-1">
              {(["all", "draft", "sent", "approved", "rejected"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-all ${
                    statusFilter === st
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            {loading ? (
              <div className="flex items-center justify-center py-14 text-slate-500">
                <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden />
                Loading quotations…
              </div>
            ) : filtered.length === 0 ? (
              <div className="py-14 text-center">
                <FileText className="mx-auto h-9 w-9 text-slate-300" aria-hidden />
                <p className="mt-2 text-sm font-medium text-slate-700">No quotations found</p>
                <p className="mt-1 text-xs text-slate-500">
                  {canCreate ? "Create an itemized quotation or quick-log an external Word quotation." : "No records match the current filter."}
                </p>
              </div>
            ) : (
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th className="py-2.5 pr-4">Quote No.</th>
                    <th className="py-2.5 pr-4">Customer &amp; Project</th>
                    <th className="py-2.5 pr-4">Mode</th>
                    <th className="py-2.5 pr-4">Dates</th>
                    <th className="py-2.5 pr-4 text-right">Total (LKR)</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((q) => {
                    const st = STATUS_BADGE[q.status];
                    const busy = busyId === q.id;
                    return (
                      <tr key={q.id} className="hover:bg-slate-50/70">
                        <td className="py-3 pr-4 align-top font-mono text-xs font-semibold text-slate-900">
                          <div>{q.quote_number}</div>
                          {q.invoice && (
                            <Link
                              href={`/invoices/print?id=${q.invoice.id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-1 inline-flex items-center gap-1 rounded bg-indigo-50 px-1.5 py-0.5 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100"
                            >
                              <FileCheck2 className="h-3 w-3" aria-hidden />
                              {q.invoice.invoice_number}
                            </Link>
                          )}
                        </td>
                        <td className="py-3 pr-4 align-top">
                          <Link href={`/projects/view?id=${q.project_id}`} className="group block">
                            <div className="font-medium text-slate-900 transition-colors group-hover:text-[#7C5CFA]">
                              {q.project?.customer?.name ?? "—"}
                            </div>
                            <div className="text-xs text-slate-500 transition-colors group-hover:text-[#7C5CFA] group-hover:underline">
                              {q.project ? `${q.project.project_code} · ${q.project.title}` : `Project #${q.project_id}`}
                            </div>
                          </Link>
                        </td>
                        <td className="py-3 pr-4 align-top whitespace-nowrap">
                          <div className="flex flex-wrap gap-1">
                            <Badge variant="outline" className="text-[11px] font-normal">
                              {q.is_external_word ? "Word Log" : "Itemized"}
                            </Badge>
                            {q.is_variation && (
                              <span className="inline-flex rounded-md bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-[#6D4AE8]">
                                Variation
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 pr-4 align-top whitespace-nowrap text-xs text-slate-600">
                          <div>Issued: {formatDate(q.issue_date)}</div>
                          <div className="text-slate-400">Valid: {formatDate(q.valid_until)}</div>
                        </td>
                        <td className="py-3 pr-4 align-top text-right whitespace-nowrap font-medium tabular-nums text-slate-900">
                          {formatLKR(q.total_amount)}
                        </td>
                        <td className="py-3 pr-4 align-top">
                          <span className={`inline-flex rounded-lg px-2.5 py-0.5 text-xs font-medium ${st.className}`}>
                            {st.label}
                          </span>
                        </td>
                        <td className="py-3 align-top text-right">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <Link href={`/quotations/print?id=${q.id}`} target="_blank" rel="noopener noreferrer">
                              <Button size="sm" variant="outline" title="Print / Save A4 PDF">
                                <Printer className="mr-1 h-3.5 w-3.5" aria-hidden />
                                Print
                              </Button>
                            </Link>

                            {canCreate && q.status === "draft" && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busy}
                                onClick={() => void updateStatus(q, "sent")}
                              >
                                <Send className="mr-1 h-3.5 w-3.5" aria-hidden />
                                Mark Sent
                              </Button>
                            )}

                            {canCreate && (q.status === "draft" || q.status === "sent") && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busy}
                                className="border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                                onClick={() => void updateStatus(q, "approved")}
                              >
                                <CheckCircle2 className="mr-1 h-3.5 w-3.5" aria-hidden />
                                Approve
                              </Button>
                            )}

                            {canConvert && q.status === "approved" && !q.invoice && (
                              <Button
                                size="sm"
                                onClick={() => {
                                  setConvertDueDate(defaultDueDate());
                                  setConvertTarget(q);
                                }}
                              >
                                <FileCheck2 className="mr-1 h-3.5 w-3.5" aria-hidden />
                                Convert to Invoice
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Convert to Invoice confirmation dialog */}
      {convertTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="convert-dialog-title"
        >
          <div className="w-full max-w-md rounded-xl border bg-white p-6 shadow-xl">
            <h2 id="convert-dialog-title" className="text-lg font-semibold text-slate-900">
              Convert Quotation to Invoice
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Converting <strong className="font-mono">{convertTarget.quote_number}</strong> will issue Invoice{" "}
              <strong className="font-mono">
                {convertTarget.quote_number.replace(/^QT-/, "INV-")}
              </strong>{" "}
              for <strong>{formatLKR(convertTarget.total_amount)}</strong> and confirm the project.
            </p>

            <div className="mt-4 space-y-2">
              <Label htmlFor="convert-due-date">Invoice Due Date (optional)</Label>
              <Input
                id="convert-due-date"
                type="date"
                value={convertDueDate}
                onChange={(e) => setConvertDueDate(e.target.value)}
              />
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <Button type="button" variant="outline" disabled={converting} onClick={() => setConvertTarget(null)}>
                Cancel
              </Button>
              <Button type="button" disabled={converting} onClick={() => void confirmConvert()}>
                {converting && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
                Confirm &amp; Issue Invoice
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

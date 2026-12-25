"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Loader2, Percent, Printer, Receipt, Search, ShieldAlert, X } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { WaiveDiscountModal } from "@/components/waive-discount-modal";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { api, getErrorMessage } from "@/lib/api";
import { formatDate, formatLKR } from "@/lib/formatters";
import { toCents } from "@/lib/money";
import type { Invoice, InvoiceStatus, PaginatedResponse } from "@/types/models";

const STATUS_STYLE: Record<InvoiceStatus, { label: string; className: string }> = {
  unpaid: { label: "Unpaid", className: "bg-amber-50 text-amber-700" },
  partial: { label: "Partial", className: "bg-violet-50 text-[#6D4AE8]" },
  paid: { label: "Paid", className: "bg-emerald-50 text-emerald-700" },
  void: { label: "Void", className: "bg-rose-50 text-rose-700 line-through" },
};

export default function InvoicesPage() {
  const { user } = useAuth();
  const canView = user?.permissions.view_financials ?? false;

  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [waiveInvoice, setWaiveInvoice] = useState<Invoice | null>(null);

  const load = useCallback(async () => {
    if (!canView) return;
    setLoading(true);
    setError(null);
    try {
      const params = statusFilter !== "all" ? { status: statusFilter } : undefined;
      const res = await api.get<PaginatedResponse<Invoice>>("/invoices", { params });
      setInvoices(res.data.data);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [canView, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return invoices;
    return invoices.filter((inv) => {
      const hay = [
        inv.invoice_number,
        inv.quotation?.quote_number,
        inv.project?.project_code,
        inv.project?.title,
        inv.project?.customer?.name,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [invoices, search]);

  if (!canView) {
    return (
      <div className="flex flex-col items-center gap-2 py-24 text-center text-slate-600">
        <ShieldAlert className="h-8 w-8 text-red-500" aria-hidden />
        <h1 className="text-lg font-semibold">Access denied</h1>
        <p className="text-sm">Only Owners and Accountants can view invoices and receipts.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Invoices &amp; Receipts</h1>
          <p className="mt-1 text-sm text-slate-500">
            Invoices converted from approved quotations with matching sequence numbers.
          </p>
        </div>
        <Link href="/quotations">
          <Button variant="outline">Convert from Quotations</Button>
        </Link>
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <span>{notice}</span>
          <button type="button" aria-label="Dismiss" onClick={() => setNotice(null)} className="rounded p-1 hover:bg-emerald-100">
            <X className="h-4 w-4" />
          </button>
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
                placeholder="Search invoice no, customer, or project…"
                className="pl-8"
              />
            </div>

            <div className="inline-flex flex-wrap rounded-xl bg-[#F4F5F8] p-1">
              {(["all", "unpaid", "partial", "paid", "void"] as const).map((st) => (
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
                Loading invoices…
              </div>
            ) : filtered.length === 0 ? (
              <div className="py-14 text-center">
                <Receipt className="mx-auto h-9 w-9 text-slate-300" aria-hidden />
                <p className="mt-2 text-sm font-medium text-slate-700">No invoices found</p>
                <p className="mt-1 text-xs text-slate-500">Approve a quotation and click &ldquo;Convert to Invoice&rdquo; to issue one.</p>
              </div>
            ) : (
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th className="py-2.5 pr-4">Invoice No.</th>
                    <th className="py-2.5 pr-4">Customer &amp; Project</th>
                    <th className="py-2.5 pr-4">Issued / Due</th>
                    <th className="py-2.5 pr-4 text-right">Total</th>
                    <th className="py-2.5 pr-4 text-right">Paid</th>
                    <th className="py-2.5 pr-4 text-right">Outstanding</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((inv) => {
                    const st = STATUS_STYLE[inv.status];
                    return (
                      <tr key={inv.id} className="hover:bg-[#FAFBFD]">
                        <td className="py-3.5 pr-4 align-top whitespace-nowrap font-mono text-xs font-semibold text-slate-900">
                          <div>{inv.invoice_number}</div>
                          {inv.quotation && (
                            <div className="mt-0.5 text-[11px] font-normal text-slate-400">
                              Ref: {inv.quotation.quote_number}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 pr-4 align-top">
                          <Link
                            href={`/projects/view?id=${inv.project_id}`}
                            className="group block"
                          >
                            <div className="font-medium text-slate-900 transition-colors group-hover:text-[#7C5CFA]">
                              {inv.project?.customer?.name ?? "—"}
                            </div>
                            <div className="text-xs text-slate-500 transition-colors group-hover:text-[#7C5CFA] group-hover:underline">
                              {inv.project ? `${inv.project.project_code} · ${inv.project.title}` : `Project #${inv.project_id}`}
                            </div>
                          </Link>
                        </td>
                        <td className="py-3.5 pr-4 align-top whitespace-nowrap text-xs text-slate-600">
                          <div>{formatDate(inv.issue_date)}</div>
                          <div className="text-slate-400">Due: {formatDate(inv.due_date)}</div>
                        </td>
                        <td className="py-3.5 pr-4 align-top text-right whitespace-nowrap font-mono text-xs font-medium tabular-nums text-slate-900">
                          <div>{formatLKR(inv.total_amount)}</div>
                          {(toCents(inv.discount_amount) ?? BigInt(0)) > BigInt(0) && (
                            <div
                              title={inv.discount_reason ?? undefined}
                              className="mt-0.5 text-[11px] font-medium text-amber-600"
                            >
                              − {formatLKR(inv.discount_amount)} waived
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 pr-4 align-top text-right whitespace-nowrap font-mono text-xs tabular-nums text-emerald-700">
                          {formatLKR(inv.paid_amount)}
                        </td>
                        <td className="py-3.5 pr-4 align-top text-right whitespace-nowrap font-mono text-xs font-semibold tabular-nums text-slate-900">
                          {formatLKR(inv.outstanding)}
                        </td>
                        <td className="py-3.5 pr-4 align-top whitespace-nowrap">
                          <span className={`inline-flex rounded-lg px-2.5 py-0.5 text-xs font-medium ${st.className}`}>
                            {st.label}
                          </span>
                        </td>
                        <td className="py-3.5 align-top text-right whitespace-nowrap">
                          <div className="flex justify-end gap-1.5">
                            {(inv.status === "unpaid" || inv.status === "partial") && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setWaiveInvoice(inv)}
                                className="h-8 rounded-xl border-amber-200 bg-amber-50/70 text-xs text-amber-700 hover:bg-amber-100"
                              >
                                <Percent className="mr-1 h-3.5 w-3.5" aria-hidden />
                                Waive / Discount
                              </Button>
                            )}
                            <Link href={`/invoices/print?id=${inv.id}`} target="_blank" rel="noopener noreferrer">
                              <Button size="sm" variant="outline" className="h-8 rounded-xl text-xs">
                                <Printer className="mr-1 h-3.5 w-3.5" aria-hidden />
                                Print A4
                              </Button>
                            </Link>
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

      <WaiveDiscountModal
        invoice={waiveInvoice}
        onClose={() => setWaiveInvoice(null)}
        onApplied={(updated) => {
          setWaiveInvoice(null);
          setNotice(
            `Settlement discount applied to ${updated.invoice_number}. New outstanding balance: ${formatLKR(updated.outstanding)}.`,
          );
          void load();
        }}
      />
    </div>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Clock,
  CreditCard,
  Loader2,
  Printer,
  Receipt,
  Search,
  ShieldAlert,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { DateRangeBar, type DateRangeValue } from "@/components/filters/date-range-bar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { api, getErrorMessage } from "@/lib/api";
import { formatDate, formatLKR } from "@/lib/formatters";
import { toCents } from "@/lib/money";
import type {
  Invoice,
  MilestoneType,
  PaginatedResponse,
  Payment,
  PaymentMethod,
  SalesData,
} from "@/types/models";

const METHOD_LABEL: Record<PaymentMethod, string> = {
  bank_transfer: "Bank Transfer",
  cheque: "Cheque",
  cash: "Cash",
};

const MILESTONE_LABEL: Record<MilestoneType, string> = {
  advance_50: "Advance 50%",
  progress_30: "Progress 30%",
  final_20: "Final 20%",
  custom: "Custom",
};

const INVOICE_PILL: Record<string, string> = {
  unpaid: "bg-amber-50 text-amber-700",
  partial: "bg-violet-50 text-[#6D4AE8]",
  paid: "bg-emerald-50 text-emerald-700",
  void: "bg-rose-50 text-rose-700 line-through",
};

function KpiCard({
  title,
  value,
  sub,
  icon: Icon,
  accent,
}: {
  title: string;
  value: string;
  sub: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: "violet" | "emerald" | "amber" | "slate";
}) {
  const iconStyles: Record<typeof accent, string> = {
    violet: "bg-violet-50 text-[#7C5CFA]",
    emerald: "bg-emerald-50 text-emerald-600",
    amber: "bg-amber-50 text-amber-600",
    slate: "bg-slate-100 text-slate-600",
  };
  return (
    <Card className="gap-3 py-5">
      <CardContent className="flex items-start justify-between gap-3 px-5">
        <div className="min-w-0">
          <p className="text-[12.5px] font-medium text-slate-500">{title}</p>
          <p className="mt-1.5 truncate text-xl font-semibold tracking-tight text-slate-900 tabular-nums">{value}</p>
          <p className="mt-1 truncate text-[11.5px] text-slate-400">{sub}</p>
        </div>
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconStyles[accent]}`}>
          <Icon className="h-[18px] w-[18px]" />
        </div>
      </CardContent>
    </Card>
  );
}

export default function SalesPage() {
  const { user } = useAuth();
  const canView = user?.permissions.view_financials ?? false;

  const [sales, setSales] = useState<SalesData | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [dateRange, setDateRange] = useState<DateRangeValue>({ preset: "all", from: null, to: null });
  const [ledgerTab, setLedgerTab] = useState<"receipts" | "invoices">("receipts");
  const [methodFilter, setMethodFilter] = useState<"all" | PaymentMethod>("all");
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    if (!canView) return;
    setLoading(true);
    setError(null);
    try {
      const params = dateRange.from && dateRange.to ? { from: dateRange.from, to: dateRange.to } : undefined;
      const [sRes, pRes, iRes] = await Promise.all([
        api.get<{ data: SalesData }>("/sales", { params }),
        api.get<PaginatedResponse<Payment>>("/payments", { params }),
        api.get<PaginatedResponse<Invoice>>("/invoices", { params }),
      ]);
      setSales(sRes.data.data);
      setPayments(pRes.data.data);
      setInvoices(iRes.data.data);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [canView, dateRange.from, dateRange.to]);

  useEffect(() => {
    void load();
  }, [load]);

  const maxMonthly = useMemo(() => {
    if (!sales) return 1;
    let m = 1;
    for (const row of sales.monthly_trend) {
      const inv = Number(toCents(row.invoiced) ?? BigInt(0)) / 100;
      const col = Number(toCents(row.collected) ?? BigInt(0)) / 100;
      const exp = Number(toCents(row.expenses) ?? BigInt(0)) / 100;
      m = Math.max(m, inv, col, exp);
    }
    return m;
  }, [sales]);

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      if (methodFilter !== "all" && p.payment_method !== methodFilter) return false;
      if (!q) return true;
      return [
        p.receipt_number,
        p.reference_no,
        p.invoice?.invoice_number,
        p.project?.project_code,
        p.project?.title,
        p.project?.customer?.name,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [payments, methodFilter, search]);

  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (!q) return true;
      return [
        inv.invoice_number,
        inv.quotation?.quote_number,
        inv.project?.project_code,
        inv.project?.title,
        inv.project?.customer?.name,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [invoices, search]);

  if (!canView) {
    return (
      <div className="flex flex-col items-center gap-2 py-24 text-center text-slate-600">
        <ShieldAlert className="h-8 w-8 text-rose-500" aria-hidden />
        <h1 className="text-lg font-semibold">Access denied</h1>
        <p className="text-sm">Sales and revenue analytics are restricted to Owner and Accountant roles.</p>
      </div>
    );
  }

  const formatCompact = (n: number) => {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
    return String(Math.round(n));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-slate-900">Sales &amp; revenue</h1>
          <p className="text-[13px] text-slate-500">
            Track invoiced fabrication sales, customer receipts, and monthly cash collections in LKR.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/quotations">
            <Button variant="outline" size="sm" className="rounded-xl">
              Convert Quotation
            </Button>
          </Link>
          <Link href="/projects">
            <Button size="sm" className="rounded-xl bg-[#7C5CFA] text-white hover:bg-[#6D4AE8]">
              Record Payment
              <ArrowUpRight className="ml-1 h-4 w-4" aria-hidden />
            </Button>
          </Link>
        </div>
      </div>

      <DateRangeBar value={dateRange} onChange={setDateRange} />

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] text-rose-700">
          {error}
        </div>
      )}

      {loading || !sales ? (
        <div className="flex items-center justify-center py-24 text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#7C5CFA]" aria-hidden />
          Loading sales analytics…
        </div>
      ) : (
        <>
          {/* KPI Row */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              title="Total Invoiced Sales"
              value={formatLKR(sales.summary.total_invoiced)}
              sub={`${sales.summary.paid_invoices_count} paid · ${sales.summary.open_invoices_count} open`}
              icon={TrendingUp}
              accent="violet"
            />
            <KpiCard
              title="Total Cash Collected"
              value={formatLKR(sales.summary.total_collected)}
              sub={`${sales.summary.valid_receipts_count} valid receipt(s) issued`}
              icon={Wallet}
              accent="emerald"
            />
            <KpiCard
              title="Collected This Month"
              value={formatLKR(sales.summary.collected_this_month)}
              sub={`Invoiced this month: ${formatLKR(sales.summary.invoiced_this_month)}`}
              icon={CreditCard}
              accent="slate"
            />
            <KpiCard
              title="Pending Receivables"
              value={formatLKR(sales.summary.pending_receivables)}
              sub="Balance awaiting customer payment"
              icon={Clock}
              accent="amber"
            />
          </div>

          {/* Payment Methods & 6-Month Sales Chart */}
          <div className="grid gap-5 lg:grid-cols-12">
            <Card className="lg:col-span-4">
              <CardHeader className="pb-2">
                <CardTitle>Collections by method</CardTitle>
                <CardDescription className="text-xs">Valid receipts split across payment channels.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 pt-2">
                {sales.by_method.map((item) => {
                  const totalCol = Number(toCents(sales.summary.total_collected) ?? BigInt(0));
                  const part = Number(toCents(item.total) ?? BigInt(0));
                  const pct = totalCol > 0 ? Math.round((part / totalCol) * 100) : 0;
                  const barColor =
                    item.method === "bank_transfer"
                      ? "bg-[#9B7BF7]"
                      : item.method === "cheque"
                        ? "bg-[#C4B0FA]"
                        : "bg-[#6E6D7A]";

                  return (
                    <div key={item.method} className="space-y-1.5">
                      <div className="flex items-center justify-between text-[13px]">
                        <span className="font-medium text-slate-700">
                          {METHOD_LABEL[item.method]}{" "}
                          <span className="text-xs text-slate-400">({item.count})</span>
                        </span>
                        <span className="font-semibold text-slate-900 tabular-nums">{formatLKR(item.total)}</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#F1F2F6]">
                        <div style={{ width: `${pct}%` }} className={`h-full rounded-full ${barColor}`} />
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            <Card className="lg:col-span-8">
              <CardHeader className="flex flex-col gap-2 pb-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <CardTitle>
                    {sales.filter?.granularity === "daily" ? "Daily sales & collections" : "6-month sales & collections"}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {sales.filter?.granularity === "daily"
                      ? "Day-by-day invoiced sales vs. cash collected vs. expenses for selected period."
                      : "Monthly invoiced sales vs. cash collected vs. expenses."}
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-[#9B7BF7]" /> Invoiced
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-[#34D399]" /> Collected
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-[#6E6D7A]" /> Expenses
                  </span>
                </div>
              </CardHeader>
              <CardContent className="pt-2">
                <div className="relative h-52 w-full pt-2">
                  <div className="pointer-events-none absolute inset-x-0 top-2 bottom-7 flex flex-col justify-between">
                    {[1, 0.75, 0.5, 0.25, 0].map((tick) => (
                      <div key={tick} className="flex items-center gap-3">
                        <span className="w-11 text-right text-[11px] font-medium text-slate-400 tabular-nums">
                          {formatCompact(maxMonthly * tick)}
                        </span>
                        <div className="h-px flex-1 bg-[#F1F2F6]" />
                      </div>
                    ))}
                  </div>
                  <div className="relative z-10 flex h-full items-end justify-around gap-1 overflow-x-auto pl-14 pb-7">
                    {sales.monthly_trend.map((m, idx) => {
                      const compact = sales.monthly_trend.length > 10;
                      const showLabel = !compact || idx === 0 || idx === sales.monthly_trend.length - 1 || idx % 5 === 0;
                      const invH = Math.max(4, Math.round(((Number(toCents(m.invoiced) ?? BigInt(0)) / 100) / maxMonthly) * 100));
                      const colH = Math.max(4, Math.round(((Number(toCents(m.collected) ?? BigInt(0)) / 100) / maxMonthly) * 100));
                      const expH = Math.max(4, Math.round(((Number(toCents(m.expenses) ?? BigInt(0)) / 100) / maxMonthly) * 100));
                      const barW = compact ? "w-1.5" : "w-3 sm:w-4";
                      return (
                        <div
                          key={m.month}
                          title={`${m.label}\nInvoiced: ${formatLKR(m.invoiced)}\nCollected: ${formatLKR(m.collected)}\nExpenses: ${formatLKR(m.expenses)}`}
                          className="flex h-full flex-col items-center justify-end gap-2"
                        >
                          <div className="flex h-full items-end gap-0.5 sm:gap-1">
                            <div style={{ height: `${invH}%` }} className={`${barW} rounded-t-md bg-[#9B7BF7]`} />
                            <div style={{ height: `${colH}%` }} className={`${barW} rounded-t-md bg-[#34D399]`} />
                            <div style={{ height: `${expH}%` }} className={`${barW} rounded-t-md bg-[#6E6D7A]`} />
                          </div>
                          <span className="-mb-7 whitespace-nowrap text-[10px] font-medium text-slate-500">
                            {showLabel ? m.short : ""}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Sales Ledger (Receipts & Invoices Tabs) */}
          <Card>
            <CardHeader className="gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex rounded-xl bg-[#F4F5F8] p-1">
                  <button
                    type="button"
                    onClick={() => setLedgerTab("receipts")}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all ${
                      ledgerTab === "receipts" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    Sales Receipts ({payments.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setLedgerTab("invoices")}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all ${
                      ledgerTab === "invoices" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    Invoiced Contracts ({invoices.length})
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {ledgerTab === "receipts" && (
                    <div className="inline-flex rounded-xl bg-[#F4F5F8] p-1">
                      {(["all", "bank_transfer", "cheque", "cash"] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setMethodFilter(m)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-all ${
                            methodFilter === m ? "bg-white text-slate-900 shadow-xs" : "text-slate-500 hover:text-slate-800"
                          }`}
                        >
                          {m === "all" ? "All" : METHOD_LABEL[m]}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="relative w-full sm:w-56">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" aria-hidden />
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search receipt, client…"
                      className="h-9 w-full rounded-xl border border-transparent bg-[#F4F5F8] pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:border-violet-300 focus:bg-white"
                    />
                  </div>
                </div>
              </div>
            </CardHeader>

            <CardContent>
              {ledgerTab === "receipts" ? (
                filteredPayments.length === 0 ? (
                  <div className="py-12 text-center text-sm text-slate-400">
                    <Receipt className="mx-auto mb-2 h-8 w-8 text-slate-300" aria-hidden />
                    No sales receipts match the current filter.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-[13px]">
                      <thead>
                        <tr className="border-b border-[#ECEFF5] text-[12px] font-medium text-slate-400">
                          <th className="py-3 pr-4 font-medium">Receipt No.</th>
                          <th className="py-3 pr-4 font-medium">Client &amp; Project</th>
                          <th className="py-3 pr-4 font-medium">Date</th>
                          <th className="py-3 pr-4 font-medium">Milestone</th>
                          <th className="py-3 pr-4 font-medium">Method &amp; Ref</th>
                          <th className="py-3 pr-4 text-right font-medium">Amount</th>
                          <th className="py-3 pr-4 font-medium">Status</th>
                          <th className="py-3 text-right font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F3F4F8]">
                        {filteredPayments.map((p) => {
                          const isVoid = p.status === "void";
                          return (
                            <tr key={p.id} className={isVoid ? "bg-rose-50/30 text-slate-400" : "hover:bg-[#FAFBFD]"}>
                              <td className="py-3.5 pr-4 whitespace-nowrap font-mono text-xs font-semibold text-slate-900">
                                <span className={isVoid ? "line-through text-slate-400" : ""}>{p.receipt_number}</span>
                              </td>
                              <td className="py-3.5 pr-4">
                                <p className="font-medium text-slate-900">{p.project?.customer?.name ?? "—"}</p>
                                <Link
                                  href={`/projects/view?id=${p.project_id}`}
                                  className="text-xs text-slate-400 hover:text-[#7C5CFA]"
                                >
                                  {p.project ? `${p.project.project_code} · ${p.project.title}` : `Project #${p.project_id}`}
                                </Link>
                              </td>
                              <td className="py-3.5 pr-4 whitespace-nowrap text-xs text-slate-600">{formatDate(p.payment_date)}</td>
                              <td className="py-3.5 pr-4 whitespace-nowrap text-xs font-medium text-slate-700">
                                {p.milestone_label || MILESTONE_LABEL[p.milestone_type]}
                              </td>
                              <td className="py-3.5 pr-4 text-xs">
                                <div className="text-slate-700">{METHOD_LABEL[p.payment_method]}</div>
                                {p.reference_no && <div className="font-mono text-[11px] text-slate-400">{p.reference_no}</div>}
                              </td>
                              <td
                                className={`py-3.5 pr-4 text-right whitespace-nowrap font-semibold tabular-nums ${
                                  isVoid ? "line-through text-slate-400" : "text-emerald-700"
                                }`}
                              >
                                {formatLKR(p.amount)}
                              </td>
                              <td className="py-3.5 pr-4 whitespace-nowrap">
                                <span
                                  className={`inline-flex rounded-lg px-2.5 py-0.5 text-xs font-medium capitalize ${
                                    isVoid ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"
                                  }`}
                                >
                                  {p.status}
                                </span>
                              </td>
                              <td className="py-3.5 text-right whitespace-nowrap">
                                <Link href={`/payments/print?id=${p.id}`} target="_blank" rel="noopener noreferrer">
                                  <Button size="sm" variant="outline" className="h-8 rounded-xl text-xs">
                                    <Printer className="mr-1 h-3.5 w-3.5" aria-hidden />
                                    Receipt
                                  </Button>
                                </Link>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )
              ) : filteredInvoices.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-400">No invoices match the current filter.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-[#ECEFF5] text-[12px] font-medium text-slate-400">
                        <th className="py-3 pr-4 font-medium">Invoice No.</th>
                        <th className="py-3 pr-4 font-medium">Client &amp; Project</th>
                        <th className="py-3 pr-4 font-medium">Issued</th>
                        <th className="py-3 pr-4 text-right font-medium">Contract Total</th>
                        <th className="py-3 pr-4 text-right font-medium">Collected</th>
                        <th className="py-3 pr-4 text-right font-medium">Pending</th>
                        <th className="py-3 pr-4 font-medium">Status</th>
                        <th className="py-3 text-right font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F3F4F8]">
                      {filteredInvoices.map((inv) => (
                        <tr key={inv.id} className="hover:bg-[#FAFBFD]">
                          <td className="py-3.5 pr-4 whitespace-nowrap font-mono text-xs font-semibold text-slate-900">
                            {inv.invoice_number}
                          </td>
                          <td className="py-3.5 pr-4">
                            <p className="font-medium text-slate-900">{inv.project?.customer?.name ?? "—"}</p>
                            <Link href={`/projects/view?id=${inv.project_id}`} className="text-xs text-slate-400 hover:text-[#7C5CFA]">
                              {inv.project ? `${inv.project.project_code} · ${inv.project.title}` : `Project #${inv.project_id}`}
                            </Link>
                          </td>
                          <td className="py-3.5 pr-4 whitespace-nowrap text-xs text-slate-600">{formatDate(inv.issue_date)}</td>
                          <td className="py-3.5 pr-4 text-right whitespace-nowrap font-medium text-slate-900 tabular-nums">
                            {formatLKR(inv.total_amount)}
                          </td>
                          <td className="py-3.5 pr-4 text-right whitespace-nowrap text-emerald-700 tabular-nums">
                            {formatLKR(inv.paid_amount)}
                          </td>
                          <td className="py-3.5 pr-4 text-right whitespace-nowrap font-semibold text-amber-700 tabular-nums">
                            {formatLKR(inv.outstanding)}
                          </td>
                          <td className="py-3.5 pr-4 whitespace-nowrap">
                            <span className={`inline-flex rounded-lg px-2.5 py-0.5 text-xs font-medium capitalize ${INVOICE_PILL[inv.status] ?? ""}`}>
                              {inv.status}
                            </span>
                          </td>
                          <td className="py-3.5 text-right whitespace-nowrap">
                            <Link href={`/invoices/print?id=${inv.id}`} target="_blank" rel="noopener noreferrer">
                              <Button size="sm" variant="outline" className="h-8 rounded-xl text-xs">
                                <Printer className="mr-1 h-3.5 w-3.5" aria-hidden />
                                Print
                              </Button>
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

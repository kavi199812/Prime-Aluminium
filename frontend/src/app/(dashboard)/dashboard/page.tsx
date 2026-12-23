"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Banknote,
  Clock,
  FolderKanban,
  Loader2,
  MoreVertical,
  Search,
  ShoppingBag,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { DateRangeBar, rangeForPreset, type DateRangeValue } from "@/components/filters/date-range-bar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { api, getErrorMessage } from "@/lib/api";
import { formatDate, formatLKR } from "@/lib/formatters";
import { toCents } from "@/lib/money";
import type {
  DashboardData,
  DashboardProjectProfitability,
  ExpenseCategory,
  PaginatedResponse,
  Project,
} from "@/types/models";

function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

const EXPENSE_CAT_LABEL: Record<ExpenseCategory, string> = {
  salary: "Employee Salaries",
  material: "Materials",
  labor: "Site Labor",
  transport: "Transport",
  rent: "Workshop Rent",
  utilities: "Utilities",
  other: "Other",
};

const EXPENSE_CAT_BAR: Record<ExpenseCategory, string> = {
  salary: "bg-[#7C5CFA]",
  material: "bg-[#9B7BF7]",
  labor: "bg-[#C4B0FA]",
  transport: "bg-amber-400",
  rent: "bg-orange-400",
  utilities: "bg-teal-400",
  other: "bg-[#6E6D7A]",
};

function KpiCard({
  title,
  value,
  subtitle,
  icon: Icon,
  accent,
  href,
}: {
  title: string;
  value: string;
  subtitle?: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: "violet" | "emerald" | "amber" | "slate" | "rose";
  href?: string;
}) {
  const iconBox: Record<typeof accent, string> = {
    violet: "bg-violet-50 text-[#7C5CFA]",
    emerald: "bg-emerald-50 text-emerald-600",
    amber: "bg-amber-50 text-amber-600",
    slate: "bg-slate-100 text-slate-600",
    rose: "bg-rose-50 text-rose-600",
  };
  const valTone =
    accent === "rose" ? "text-rose-600" : accent === "emerald" ? "text-emerald-700" : "text-slate-900";

  const content = (
    <Card className={`gap-3 py-5 ${href ? "transition-all hover:border-violet-200 hover:shadow-sm" : ""}`}>
      <CardContent className="flex items-start justify-between gap-3 px-5">
        <div className="min-w-0">
          <p className="text-[12.5px] font-medium text-slate-500">{title}</p>
          <p className={`mt-1.5 truncate text-xl font-semibold tracking-tight tabular-nums ${valTone}`}>{value}</p>
          {subtitle && <p className="mt-1 truncate text-[11.5px] text-slate-400">{subtitle}</p>}
        </div>
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconBox[accent]}`}>
          <Icon className="h-[18px] w-[18px]" />
        </div>
      </CardContent>
    </Card>
  );

  return href ? <Link href={href}>{content}</Link> : content;
}

/** Semi-circular violet arc gauge modeled directly on clean analytics SaaS design. */
function CollectionGaugeCard({
  collected,
  pending,
  openProjectCount,
}: {
  collected: string;
  pending: string;
  openProjectCount: number;
}) {
  const colCents = Number(toCents(collected) ?? BigInt(0));
  const penCents = Number(toCents(pending) ?? BigInt(0));
  const total = colCents + penCents;
  const pct = total > 0 ? Math.min(100, Math.max(0, Math.round((colCents / total) * 100))) : 100;

  const radius = 74;
  const circumference = Math.PI * radius;
  const dashOffset = circumference * (1 - pct / 100);

  return (
    <Card className="flex h-full flex-col justify-between">
      <CardHeader className="flex flex-row items-start justify-between pb-0">
        <div>
          <CardTitle>Collection rate</CardTitle>
          <CardDescription className="mt-0.5 text-xs">Collected revenue vs. total invoiced receivables.</CardDescription>
        </div>
        <MoreVertical className="h-4 w-4 text-slate-400" aria-hidden />
      </CardHeader>

      <CardContent className="flex flex-col items-center pt-2">
        <div className="relative flex w-full max-w-[240px] flex-col items-center">
          <svg viewBox="0 0 180 105" className="w-full overflow-visible" role="img" aria-label={`${pct}% collected`}>
            <path
              d="M 16 92 A 74 74 0 0 1 164 92"
              fill="none"
              stroke="#F1F2F6"
              strokeWidth="15"
              strokeLinecap="round"
            />
            <path
              d="M 16 92 A 74 74 0 0 1 164 92"
              fill="none"
              stroke="#9B7BF7"
              strokeWidth="15"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-all duration-700"
            />
          </svg>
          <div className="-mt-11 text-center">
            <p className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">{pct}%</p>
            <p className="mt-0.5 text-xs font-medium text-slate-400">of billed collected</p>
          </div>
        </div>

        <div className="mt-6 w-full border-t border-[#F1F2F6] pt-4">
          <p className="text-[13px] font-semibold text-slate-900 tabular-nums">
            {formatLKR(pending)} pending across {openProjectCount} project(s)
          </p>
          <div className="mt-2 flex items-center justify-between">
            <span className="inline-flex rounded-lg bg-[#F3F4F8] px-2.5 py-1 text-xs font-semibold text-slate-700">
              {pct}% collected
            </span>
            <Link href="/sales" className="text-xs font-medium text-[#7C5CFA] hover:underline">
              View sales →
            </Link>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

/** Stacked 3-tone rounded bar chart (Violet / Lavender / Slate) comparing project financials. */
function ProjectFinancialChartCard({ rows }: { rows: DashboardProjectProfitability[] }) {
  const chartRows = rows.slice(0, 7).reverse();
  const maxVal = useMemo(() => {
    let m = 1;
    for (const r of chartRows) {
      const b = Number(toCents(r.budget) ?? BigInt(0)) / 100;
      const e = Number(toCents(r.total_expenses) ?? BigInt(0)) / 100;
      const p = Number(toCents(r.paid_amount) ?? BigInt(0)) / 100;
      m = Math.max(m, b, e + Math.max(0, b - e), p);
    }
    return m;
  }, [chartRows]);

  const formatCompactLkr = (n: number) => {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
    return String(Math.round(n));
  };

  return (
    <Card className="flex h-full flex-col justify-between">
      <CardHeader className="flex flex-col gap-2 pb-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle>Project budget &amp; cost breakdown</CardTitle>
          <CardDescription className="mt-0.5 text-xs">
            Paid collected, expenses, and net margin across fabrication projects (LKR).
          </CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#9B7BF7]" /> Paid
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#C4B0FA]" /> Net Margin
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#6E6D7A]" /> Expenses
          </span>
        </div>
      </CardHeader>

      <CardContent className="pt-2">
        {chartRows.length === 0 ? (
          <div className="flex h-52 items-center justify-center text-sm text-slate-400">
            No project financial data to chart yet.
          </div>
        ) : (
          <div className="relative h-56 w-full pt-2">
            <div className="pointer-events-none absolute inset-x-0 top-2 bottom-7 flex flex-col justify-between">
              {[1, 0.75, 0.5, 0.25, 0].map((tick) => (
                <div key={tick} className="flex items-center gap-3">
                  <span className="w-11 text-right text-[11px] font-medium text-slate-400 tabular-nums">
                    {formatCompactLkr(maxVal * tick)}
                  </span>
                  <div className="h-px flex-1 bg-[#F1F2F6]" />
                </div>
              ))}
            </div>

            <div className="relative z-10 flex h-full items-end justify-around pl-14 pb-7">
              {chartRows.map((row) => {
                const paid = Math.max(0, Number(toCents(row.paid_amount) ?? BigInt(0)) / 100);
                const expenses = Math.max(0, Number(toCents(row.total_expenses) ?? BigInt(0)) / 100);
                const profit = Math.max(0, Number(toCents(row.net_profit) ?? BigInt(0)) / 100);
                const stackTotal = Math.max(paid + expenses + profit, 1);
                const overallH = Math.max(12, Math.min(100, (Math.max(paid, expenses + profit) / maxVal) * 100));

                const paidPct = Math.round((paid / stackTotal) * 100);
                const profitPct = Math.round((profit / stackTotal) * 100);
                const expPct = Math.max(0, 100 - paidPct - profitPct);

                return (
                  <Link
                    key={row.project_id}
                    href={`/projects/view?id=${row.project_id}`}
                    title={`${row.project_code} (${row.customer_name})\nBudget: ${formatLKR(row.budget)}\nPaid: ${formatLKR(row.paid_amount)}\nExpenses: ${formatLKR(row.total_expenses)}\nNet Profit: ${formatLKR(row.net_profit)}`}
                    className="group flex h-full flex-col items-center justify-end gap-2"
                  >
                    <div
                      style={{ height: `${overallH}%` }}
                      className="flex w-7 flex-col justify-end gap-[3px] transition-transform duration-200 group-hover:scale-105 sm:w-9"
                    >
                      {expPct > 0 && <div style={{ flex: expPct }} className="min-h-[6px] w-full rounded-[5px] bg-[#6E6D7A]" />}
                      {profitPct > 0 && <div style={{ flex: profitPct }} className="min-h-[6px] w-full rounded-[5px] bg-[#C4B0FA]" />}
                      {paidPct > 0 && <div style={{ flex: paidPct }} className="min-h-[6px] w-full rounded-[5px] bg-[#9B7BF7]" />}
                    </div>
                    <span className="-mb-7 text-[11px] font-medium text-slate-500 group-hover:text-[#7C5CFA]">
                      {row.project_code.replace(/^PA-\d{4}-/, "#")}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

const STATUS_PILL: Record<string, string> = {
  quoted: "bg-slate-100 text-slate-600",
  confirmed: "bg-sky-50 text-sky-700",
  in_progress: "bg-violet-50 text-[#6D4AE8]",
  completed: "bg-emerald-50 text-emerald-700",
  cancelled: "bg-rose-50 text-rose-700",
};

function MarginBadge({ margin }: { margin: string | null }) {
  if (margin === null) return <span className="text-xs text-slate-400">—</span>;
  const neg = margin.startsWith("-");
  const num = Number(margin);
  const style = neg
    ? "bg-rose-50 text-rose-700"
    : num >= 25
      ? "bg-emerald-50 text-emerald-700"
      : "bg-amber-50 text-amber-700";

  return (
    <span className={`inline-flex rounded-lg px-2.5 py-0.5 text-xs font-semibold tabular-nums ${style}`}>
      {margin}%
    </span>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const canSeeFinancials = user?.permissions.view_dashboard ?? false;

  const [dateRange, setDateRange] = useState<DateRangeValue>(() => rangeForPreset("this_month"));
  const [data, setData] = useState<DashboardData | null>(null);
  const [estimatorProjects, setEstimatorProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [profitTab, setProfitTab] = useState<"all" | "active" | "completed">("all");
  const [profitSearch, setProfitSearch] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    if (canSeeFinancials) {
      const params = dateRange.from && dateRange.to ? { from: dateRange.from, to: dateRange.to } : undefined;
      api
        .get<{ data: DashboardData }>("/dashboard", { params })
        .then((r) => active && setData(r.data.data))
        .catch((e) => active && setError(getErrorMessage(e)))
        .finally(() => active && setLoading(false));
    } else {
      api
        .get<PaginatedResponse<Project>>("/projects")
        .then((r) => active && setEstimatorProjects(r.data.data))
        .catch((e) => active && setError(getErrorMessage(e)))
        .finally(() => active && setLoading(false));
    }

    return () => {
      active = false;
    };
  }, [canSeeFinancials, dateRange.from, dateRange.to]);

  const filteredProfitability = useMemo(() => {
    if (!data) return [];
    const q = profitSearch.trim().toLowerCase();
    return data.project_profitability.filter((row) => {
      if (profitTab === "active" && row.status === "completed") return false;
      if (profitTab === "completed" && row.status !== "completed") return false;
      if (!q) return true;
      return `${row.project_code} ${row.title} ${row.customer_name}`.toLowerCase().includes(q);
    });
  }, [data, profitTab, profitSearch]);

  const isFiltered = Boolean(dateRange.from && dateRange.to);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-[22px] font-semibold tracking-tight text-slate-900">
          {canSeeFinancials ? "Financial analytics" : "Estimator workspace"}
        </h1>
        <p className="text-[13px] text-slate-500">
          Welcome back, {user?.name}.{" "}
          {canSeeFinancials
            ? "Live sales, receivables, expenses, payroll, and project profit margins in LKR."
            : "Manage customer quotations and active fabrication scopes."}
        </p>
      </div>

      {/* Period Date Range Filter (for Owner & Accountant) */}
      {canSeeFinancials && <DateRangeBar value={dateRange} onChange={setDateRange} />}

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-24 text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#7C5CFA]" aria-hidden />
          Loading analytics…
        </div>
      ) : !canSeeFinancials ? (
        /* Estimator role view — zero profit / financial dashboard data */
        <div className="space-y-6">
          <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
            <KpiCard
              title="Active Projects"
              value={String(
                estimatorProjects.filter((p) => ["quoted", "confirmed", "in_progress"].includes(p.status)).length,
              )}
              subtitle="Quoted, confirmed & in progress"
              icon={FolderKanban}
              accent="violet"
            />
            <KpiCard
              title="Total Projects"
              value={String(estimatorProjects.length)}
              subtitle="Across all clients"
              icon={Clock}
              accent="slate"
            />
          </div>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div className="flex items-center gap-2.5">
                <CardTitle>Recent projects</CardTitle>
                <span className="rounded-lg bg-[#F3F4F8] px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                  {estimatorProjects.length} projects
                </span>
              </div>
              <Link href="/projects">
                <Button variant="outline" size="sm" className="rounded-xl">
                  View all
                </Button>
              </Link>
            </CardHeader>
            <CardContent>
              {estimatorProjects.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-400">No projects yet.</p>
              ) : (
                <div className="divide-y divide-[#F1F2F6]">
                  {estimatorProjects.slice(0, 8).map((p) => (
                    <div key={p.id} className="flex items-center justify-between py-3.5 text-sm">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-violet-50 text-xs font-semibold text-[#6D4AE8]">
                          {initials(p.customer?.name ?? p.title)}
                        </div>
                        <div>
                          <Link href={`/projects/view?id=${p.id}`} className="font-medium text-slate-900 hover:text-[#7C5CFA]">
                            {p.title}
                          </Link>
                          <p className="text-xs text-slate-400">
                            {p.project_code} · {p.customer?.name ?? "—"}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium capitalize ${
                          STATUS_PILL[p.status] ?? "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {p.status.replace("_", " ")}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        data && (
          <>
            {/* Executive 6-Card KPI Grid: Sales, Collected, Expenses, Net Profit, Receivables, Active Projects */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <KpiCard
                title={isFiltered ? "Sales (Invoiced in Period)" : "Total Sales (Invoiced)"}
                value={formatLKR(data.total_sales)}
                subtitle="View full sales ledger & receipts"
                icon={ShoppingBag}
                accent="violet"
                href="/sales"
              />
              <KpiCard
                title={isFiltered ? "Cash Collected (Period)" : "Total Cash Collected"}
                value={formatLKR(data.total_revenue)}
                subtitle={`This month: ${formatLKR(data.collected_this_month)}`}
                icon={Wallet}
                accent="emerald"
                href="/sales"
              />
              <KpiCard
                title={isFiltered ? "Total Expenses (Period)" : "Total Expenses & Payroll"}
                value={formatLKR(data.total_expenses)}
                subtitle={
                  data.expenses_breakdown
                    ? `Salaries: ${formatLKR(data.expenses_breakdown.salaries)}`
                    : "Project & company costs"
                }
                icon={Banknote}
                accent="rose"
                href="/expenses"
              />
              <KpiCard
                title={isFiltered ? "Net Profit (Period)" : "Overall Net Profit"}
                value={formatLKR(data.net_profit)}
                subtitle="Cash Collected − Total Expenses"
                icon={TrendingUp}
                accent={data.net_profit.startsWith("-") ? "rose" : "emerald"}
              />
              <KpiCard
                title="Pending Receivables"
                value={formatLKR(data.overall_receivables.total_pending)}
                subtitle={`${data.overall_receivables.by_project.length} project(s) with open balance`}
                icon={Clock}
                accent={data.overall_receivables.total_pending !== "0.00" ? "amber" : "emerald"}
                href="/invoices"
              />
              <KpiCard
                title="Active Projects"
                value={String(data.active_projects_count)}
                subtitle="Quoted, confirmed & in progress"
                icon={FolderKanban}
                accent="slate"
                href="/projects"
              />
            </div>

            {/* Hero 2-Column Visual Analytics Row (Gauge + Stacked Bar Chart) */}
            <div className="grid gap-5 lg:grid-cols-12">
              <div className="lg:col-span-5 xl:col-span-4">
                <CollectionGaugeCard
                  collected={data.all_time_revenue ?? data.total_revenue}
                  pending={data.overall_receivables.total_pending}
                  openProjectCount={data.overall_receivables.by_project.length}
                />
              </div>
              <div className="lg:col-span-7 xl:col-span-8">
                <ProjectFinancialChartCard rows={data.project_profitability} />
              </div>
            </div>

            {/* Sales vs. Expenses & Payroll Breakdown Row */}
            {data.expenses_breakdown && (
              <div className="grid gap-5 lg:grid-cols-12">
                {/* Expenses by Category Breakdown */}
                <Card className="lg:col-span-7">
                  <CardHeader className="flex flex-row items-center justify-between pb-2">
                    <div>
                      <CardTitle>Expenses &amp; payroll breakdown</CardTitle>
                      <CardDescription className="mt-0.5 text-xs">
                        Employee salaries, workshop overhead, and project costs for selected period.
                      </CardDescription>
                    </div>
                    <Link href="/expenses">
                      <Button variant="outline" size="sm" className="rounded-xl text-xs">
                        Manage Expenses
                        <ArrowUpRight className="ml-1 h-3.5 w-3.5" aria-hidden />
                      </Button>
                    </Link>
                  </CardHeader>
                  <CardContent className="space-y-3.5 pt-2">
                    {data.expenses_breakdown.by_category.length === 0 ? (
                      <p className="py-8 text-center text-sm text-slate-400">
                        No expenses recorded in the selected date range.
                      </p>
                    ) : (
                      data.expenses_breakdown.by_category.map((row) => {
                        const grand = Number(toCents(data.total_expenses) ?? BigInt(0));
                        const part = Number(toCents(row.total) ?? BigInt(0));
                        const pct = grand > 0 ? Math.max(2, Math.round((part / grand) * 100)) : 0;
                        return (
                          <div key={row.category} className="space-y-1.5">
                            <div className="flex items-center justify-between text-[13px]">
                              <span className="font-medium text-slate-700">
                                {EXPENSE_CAT_LABEL[row.category] ?? row.category}{" "}
                                <span className="text-xs text-slate-400">({row.count})</span>
                              </span>
                              <span className="font-semibold text-slate-900 tabular-nums">{formatLKR(row.total)}</span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-[#F1F2F6]">
                              <div
                                style={{ width: `${pct}%` }}
                                className={`h-full rounded-full ${EXPENSE_CAT_BAR[row.category] ?? "bg-slate-400"}`}
                              />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </CardContent>
                </Card>

                {/* Sales & Cost Split Summary */}
                <Card className="flex flex-col justify-between lg:col-span-5">
                  <CardHeader className="flex flex-row items-center justify-between pb-2">
                    <div>
                      <CardTitle>Sales &amp; cost summary</CardTitle>
                      <CardDescription className="mt-0.5 text-xs">Quick snapshot of revenue vs. outflows.</CardDescription>
                    </div>
                    <Link href="/sales" className="text-xs font-medium text-[#7C5CFA] hover:underline">
                      Full Sales →
                    </Link>
                  </CardHeader>
                  <CardContent className="space-y-3 pt-2">
                    <div className="flex items-center justify-between rounded-xl bg-[#F8F9FB] px-4 py-3">
                      <span className="flex items-center gap-2 text-xs font-medium text-slate-600">
                        <ShoppingBag className="h-4 w-4 text-[#7C5CFA]" aria-hidden />
                        Invoiced Sales
                      </span>
                      <span className="font-semibold text-slate-900 tabular-nums">{formatLKR(data.total_sales)}</span>
                    </div>
                    <div className="flex items-center justify-between rounded-xl bg-[#F8F9FB] px-4 py-3">
                      <span className="flex items-center gap-2 text-xs font-medium text-slate-600">
                        <Users className="h-4 w-4 text-[#7C5CFA]" aria-hidden />
                        Employee Salaries
                      </span>
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {formatLKR(data.expenses_breakdown.salaries)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between rounded-xl bg-[#F8F9FB] px-4 py-3">
                      <span className="flex items-center gap-2 text-xs font-medium text-slate-600">
                        <FolderKanban className="h-4 w-4 text-emerald-600" aria-hidden />
                        Project Fabrication Costs
                      </span>
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {formatLKR(data.expenses_breakdown.project_costs)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between rounded-xl bg-[#F8F9FB] px-4 py-3">
                      <span className="flex items-center gap-2 text-xs font-medium text-slate-600">
                        <Banknote className="h-4 w-4 text-amber-600" aria-hidden />
                        Workshop Overhead (Rent / Utilities)
                      </span>
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {formatLKR(data.expenses_breakdown.company_overhead)}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}

            {/* Accounts Receivable Breakdown */}
            <Card>
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2.5">
                  <CardTitle>Accounts receivable breakdown</CardTitle>
                  <span className="rounded-lg bg-[#F3F4F8] px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                    {data.overall_receivables.by_project.length} open
                  </span>
                </div>
                <Link href="/invoices">
                  <Button variant="outline" size="sm" className="rounded-xl text-xs">
                    All Invoices
                  </Button>
                </Link>
              </CardHeader>
              <CardContent>
                {data.overall_receivables.by_project.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-400">
                    All issued invoices in this period are settled — no pending receivables.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-[13.5px]">
                      <thead>
                        <tr className="border-b border-[#ECEFF5] text-[12px] font-medium text-slate-400">
                          <th className="py-3 pr-4 font-medium">Client &amp; Project</th>
                          <th className="py-3 pr-4 font-medium">Invoices</th>
                          <th className="py-3 pr-4 font-medium">Last payment</th>
                          <th className="py-3 pr-4 text-right font-medium">Pending balance</th>
                          <th className="py-3 text-right font-medium">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F3F4F8]">
                        {data.overall_receivables.by_project.map((row) => (
                          <tr key={row.project_id} className="transition-colors hover:bg-[#FAFBFD]">
                            <td className="py-3.5 pr-4">
                              <div className="flex items-center gap-3">
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-50 text-xs font-semibold text-[#6D4AE8]">
                                  {initials(row.customer_name)}
                                </div>
                                <div className="min-w-0">
                                  <p className="truncate font-medium text-slate-900">{row.customer_name}</p>
                                  <Link
                                    href={`/projects/view?id=${row.project_id}`}
                                    className="block truncate text-xs text-slate-400 hover:text-[#7C5CFA]"
                                  >
                                    {row.project_code} · {row.project_title}
                                  </Link>
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 pr-4 whitespace-nowrap">
                              <span className="inline-flex rounded-lg bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700">
                                {row.invoice_count} open
                              </span>
                            </td>
                            <td className="py-3.5 pr-4 whitespace-nowrap text-xs text-slate-500">
                              {row.last_payment_date ? formatDate(row.last_payment_date) : "No payments yet"}
                            </td>
                            <td className="py-3.5 pr-4 text-right whitespace-nowrap font-semibold text-slate-900 tabular-nums">
                              {formatLKR(row.pending)}
                            </td>
                            <td className="py-3.5 text-right whitespace-nowrap">
                              <Link href={`/projects/view?id=${row.project_id}&tab=payments&action=record`}>
                                <Button
                                  size="sm"
                                  className="h-8 rounded-xl bg-[#7C5CFA] px-3 text-xs font-medium text-white hover:bg-[#6D4AE8]"
                                >
                                  Record payment
                                  <ArrowUpRight className="ml-1 h-3.5 w-3.5" aria-hidden />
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

            {/* Project Profitability Overview */}
            <Card>
              <CardHeader className="gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <CardTitle>Project profitability overview</CardTitle>
                    <span className="rounded-lg bg-[#F3F4F8] px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                      {filteredProfitability.length} projects
                    </span>
                  </div>
                  <Link href="/projects" className="text-xs font-medium text-[#7C5CFA] hover:underline">
                    View all projects →
                  </Link>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="inline-flex w-fit rounded-xl bg-[#F4F5F8] p-1">
                    {(
                      [
                        ["all", "All projects"],
                        ["active", "Active"],
                        ["completed", "Completed"],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setProfitTab(key)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
                          profitTab === key
                            ? "bg-white text-slate-900 shadow-xs"
                            : "text-slate-500 hover:text-slate-800"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="relative w-full sm:max-w-[240px]">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                      aria-hidden
                    />
                    <input
                      type="search"
                      value={profitSearch}
                      onChange={(e) => setProfitSearch(e.target.value)}
                      placeholder="Filter projects…"
                      className="h-9 w-full rounded-xl border border-transparent bg-[#F4F5F8] pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:border-violet-300 focus:bg-white"
                    />
                  </div>
                </div>
              </CardHeader>

              <CardContent>
                {filteredProfitability.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-400">No matching projects found.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-[13.5px]">
                      <thead>
                        <tr className="border-b border-[#ECEFF5] text-[12px] font-medium text-slate-400">
                          <th className="py-3 pr-4 font-medium">Project &amp; Client</th>
                          <th className="py-3 pr-4 font-medium">Status</th>
                          <th className="py-3 pr-4 text-right font-medium">Budget</th>
                          <th className="py-3 pr-4 text-right font-medium">Actual expenses</th>
                          <th className="py-3 pr-4 text-right font-medium">Net profit</th>
                          <th className="py-3 pr-4 font-medium">Collected</th>
                          <th className="py-3 text-right font-medium">Margin %</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F3F4F8]">
                        {filteredProfitability.map((row) => {
                          const isLoss = row.net_profit.startsWith("-");
                          const budgetCents = Number(toCents(row.budget) ?? BigInt(0));
                          const paidCents = Number(toCents(row.paid_amount) ?? BigInt(0));
                          const collectedPct =
                            budgetCents > 0 ? Math.min(100, Math.round((paidCents / budgetCents) * 100)) : 0;

                          return (
                            <tr key={row.project_id} className="transition-colors hover:bg-[#FAFBFD]">
                              <td className="py-3.5 pr-4">
                                <div className="flex items-center gap-3">
                                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F3F4F8] text-xs font-semibold text-slate-700">
                                    {initials(row.customer_name)}
                                  </div>
                                  <div className="min-w-0">
                                    <Link
                                      href={`/projects/view?id=${row.project_id}`}
                                      className="block truncate font-medium text-slate-900 hover:text-[#7C5CFA]"
                                    >
                                      {row.title}
                                    </Link>
                                    <p className="truncate text-xs text-slate-400">
                                      {row.project_code} · {row.customer_name}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3.5 pr-4 whitespace-nowrap">
                                <span
                                  className={`inline-flex rounded-lg px-2.5 py-0.5 text-xs font-medium capitalize ${
                                    STATUS_PILL[row.status] ?? "bg-slate-100 text-slate-600"
                                  }`}
                                >
                                  {row.status.replace("_", " ")}
                                </span>
                              </td>
                              <td className="py-3.5 pr-4 text-right whitespace-nowrap font-medium text-slate-900 tabular-nums">
                                {formatLKR(row.budget)}
                              </td>
                              <td className="py-3.5 pr-4 text-right whitespace-nowrap text-slate-600 tabular-nums">
                                {formatLKR(row.total_expenses)}
                              </td>
                              <td
                                className={`py-3.5 pr-4 text-right whitespace-nowrap font-semibold tabular-nums ${
                                  isLoss ? "text-rose-600" : "text-emerald-700"
                                }`}
                              >
                                {formatLKR(row.net_profit)}
                              </td>
                              <td className="py-3.5 pr-4 whitespace-nowrap">
                                <div className="flex items-center gap-2">
                                  <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[#EEF0F6]">
                                    <div style={{ width: `${collectedPct}%` }} className="h-full rounded-full bg-[#9B7BF7]" />
                                  </div>
                                  <span className="text-[11px] font-medium text-slate-500 tabular-nums">{collectedPct}%</span>
                                </div>
                              </td>
                              <td className="py-3.5 text-right whitespace-nowrap">
                                <MarginBadge margin={row.margin_percent} />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )
      )}
    </div>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Briefcase, CheckCircle2, Clock, FolderKanban, Loader2, Plus, Search, Wallet, X } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { PROJECT_STATUS_MAP, ProjectStatusSelect } from "@/components/project-status-select";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { api, getErrorMessage } from "@/lib/api";
import { formatLKR } from "@/lib/formatters";
import { sumAmounts, toCents } from "@/lib/money";
import type { PaginatedResponse, Project } from "@/types/models";

function paidPercent(totalStr: string, paidStr?: string): number {
  const total = toCents(totalStr) ?? BigInt(0);
  const paid = toCents(paidStr) ?? BigInt(0);
  if (total <= BigInt(0) || paid <= BigInt(0)) return 0;
  if (paid >= total) return 100;
  return Number((paid * BigInt(100)) / total);
}

function splitLKR(raw: string | number | null | undefined): { prefix: string; amount: string } {
  const formatted = formatLKR(raw);
  if (formatted.startsWith("-Rs. ")) {
    return { prefix: "-Rs.", amount: formatted.slice(5) };
  }
  if (formatted.startsWith("Rs. ")) {
    return { prefix: "Rs.", amount: formatted.slice(4) };
  }
  return { prefix: "Rs.", amount: formatted };
}

function InlineLKR({
  raw,
  className = "text-slate-900",
  prefixClassName = "text-slate-400",
  size = "md",
}: {
  raw: string | number | null | undefined;
  className?: string;
  prefixClassName?: string;
  size?: "sm" | "md";
}) {
  const { prefix, amount } = splitLKR(raw);
  const valueClass =
    size === "sm"
      ? "text-[13px] font-semibold"
      : "text-[17px] sm:text-xl font-bold tracking-tight";
  const prefClass = size === "sm" ? "text-[10px] font-medium" : "text-xs font-semibold";
  return (
    <span className={`inline-flex items-baseline gap-1 whitespace-nowrap font-sans tabular-nums ${valueClass} ${className}`}>
      <span className={`${prefClass} ${prefixClassName}`}>{prefix}</span>
      <span>{amount}</span>
    </span>
  );
}

export default function ProjectsPage() {
  const { user } = useAuth();
  const canViewFinancials = user?.permissions.view_financials ?? false;
  const canCreate = user?.role === "owner" || user?.role === "estimator";

  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = statusFilter !== "all" ? { status: statusFilter } : undefined;
      const res = await api.get<PaginatedResponse<Project>>("/projects", { params });
      setProjects(res.data.data);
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
    if (!q) return projects;
    return projects.filter((p) => {
      const hay = [p.project_code, p.title, p.customer?.name].filter(Boolean).join(" ").toLowerCase();
      return hay.includes(q);
    });
  }, [projects, search]);

  const summary = useMemo(() => {
    return {
      count: filtered.length,
      totalValue: sumAmounts(filtered.map((p) => p.total_value)),
      totalPaid: sumAmounts(filtered.map((p) => p.paid_amount ?? "0.00")),
      totalPending: sumAmounts(filtered.map((p) => p.pending_receivable ?? "0.00")),
    };
  }, [filtered]);

  function handleStatusUpdated(updated: Project) {
    setError(null);
    setProjects((prev) =>
      statusFilter !== "all" && updated.status !== statusFilter
        ? prev.filter((item) => item.id !== updated.id)
        : prev.map((item) => (item.id === updated.id ? updated : item)),
    );
    setNotice(`${updated.project_code} status updated to ${PROJECT_STATUS_MAP[updated.status].label}.`);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Projects</h1>
          <p className="mt-1 text-sm text-slate-500">
            Track fabrication projects, milestone payments, and project-level costing.
          </p>
        </div>
        {canCreate && (
          <Link href="/quotations/new">
            <Button>
              <Plus className="mr-2 h-4 w-4" aria-hidden />
              New Project &amp; Quote
            </Button>
          </Link>
        )}
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <span>{notice}</span>
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => setNotice(null)}
            className="rounded p-1 hover:bg-emerald-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Responsive Summary KPI Cards (horizontal rows on mobile, 2x2 on tablet, 4-col on desktop) */}
      {canViewFinancials && !loading && filtered.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {/* 1. Showing Projects */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-xs sm:flex-col sm:items-stretch sm:justify-between sm:p-4">
            <div className="flex items-center gap-3 sm:justify-between">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-[#7C5CFA] sm:order-2">
                <FolderKanban className="h-4 w-4" aria-hidden />
              </span>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 sm:order-1">
                Showing Projects
              </p>
            </div>
            <p className="font-sans text-xl font-bold tabular-nums text-slate-900 sm:mt-2 sm:text-2xl">
              {summary.count}
            </p>
          </div>

          {/* 2. Contract Value */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-xs sm:flex-col sm:items-stretch sm:justify-between sm:p-4">
            <div className="flex items-center gap-3 sm:justify-between">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 sm:order-2">
                <Briefcase className="h-4 w-4" aria-hidden />
              </span>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 sm:order-1">
                Contract Value
              </p>
            </div>
            <div className="sm:mt-2">
              <InlineLKR raw={summary.totalValue} />
            </div>
          </div>

          {/* 3. Total Paid */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200/70 bg-gradient-to-r from-emerald-50/50 via-white to-white px-4 py-3.5 shadow-xs sm:flex-col sm:items-stretch sm:justify-between sm:bg-gradient-to-br sm:p-4">
            <div className="flex items-center gap-3 sm:justify-between">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100/80 text-emerald-600 sm:order-2">
                <Wallet className="h-4 w-4" aria-hidden />
              </span>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 sm:order-1">
                Total Paid
              </p>
            </div>
            <div className="sm:mt-2">
              <InlineLKR raw={summary.totalPaid} className="text-emerald-700" prefixClassName="text-emerald-600/60" />
            </div>
          </div>

          {/* 4. Pending Due */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200/70 bg-gradient-to-r from-amber-50/50 via-white to-white px-4 py-3.5 shadow-xs sm:flex-col sm:items-stretch sm:justify-between sm:bg-gradient-to-br sm:p-4">
            <div className="flex items-center gap-3 sm:justify-between">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100/80 text-amber-600 sm:order-2">
                <Clock className="h-4 w-4" aria-hidden />
              </span>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 sm:order-1">
                Pending Due
              </p>
            </div>
            <div className="sm:mt-2">
              <InlineLKR raw={summary.totalPending} className="text-amber-600" prefixClassName="text-amber-600/60" />
            </div>
          </div>
        </div>
      )}

      <Card>
        <CardContent className="p-4 sm:p-5">
          {/* Search + Status Filter Tabs */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative w-full lg:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search code, project title, or customer…"
                className="pl-9"
              />
            </div>

            <div className="inline-flex flex-wrap rounded-xl bg-[#F4F5F8] p-1">
              {(["all", "quoted", "confirmed", "in_progress", "completed", "cancelled"] as const).map((st) => (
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
                  {st.replace("_", " ")}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5">
            {loading ? (
              <div className="flex items-center justify-center py-14 text-slate-500">
                <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden />
                Loading projects…
              </div>
            ) : filtered.length === 0 ? (
              <div className="py-14 text-center">
                <FolderKanban className="mx-auto h-9 w-9 text-slate-300" aria-hidden />
                <p className="mt-2 text-sm font-medium text-slate-700">No projects found</p>
              </div>
            ) : (
              <>
                {/* MOBILE CARD VIEW (< md) */}
                <div className="space-y-3 md:hidden">
                  {filtered.map((p) => {
                    const pct = paidPercent(p.net_value ?? p.total_value, p.paid_amount);
                    const pendingCents = toCents(p.pending_receivable) ?? BigInt(0);
                    const isSettled = (toCents(p.total_value) ?? BigInt(0)) > BigInt(0) && pendingCents <= BigInt(0);
                    const negProfit = p.net_profit?.startsWith("-") ?? false;

                    return (
                      <div
                        key={p.id}
                        className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs transition-colors hover:border-slate-300"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Link
                            href={`/projects/view?id=${p.id}`}
                            className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 hover:bg-violet-50 hover:text-[#6D4AE8]"
                          >
                            {p.project_code}
                          </Link>
                          <ProjectStatusSelect
                            projectId={p.id}
                            projectCode={p.project_code}
                            value={p.status}
                            onUpdated={handleStatusUpdated}
                            onError={(msg) => setError(msg)}
                          />
                        </div>

                        <div className="mt-2.5">
                          <Link
                            href={`/projects/view?id=${p.id}`}
                            className="text-[15px] font-semibold leading-snug text-slate-900 hover:text-[#7C5CFA]"
                          >
                            {p.title}
                          </Link>
                          <p className="mt-0.5 text-xs text-slate-500">{p.customer?.name ?? "—"}</p>
                        </div>

                        {canViewFinancials ? (
                          <>
                            <div className="mt-3">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="text-slate-500">Collection Progress</span>
                                <span className={`font-semibold ${pct === 100 ? "text-emerald-700" : "text-[#6D4AE8]"}`}>
                                  {pct}%
                                </span>
                              </div>
                              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className={`h-full rounded-full ${pct === 100 ? "bg-emerald-500" : "bg-[#7C5CFA]"}`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>

                            <div className="mt-3 grid grid-cols-2 gap-2.5 rounded-xl bg-[#F8F9FC] p-3">
                              <div className="min-w-0">
                                <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">Contract Value</p>
                                <div className="mt-0.5">
                                  <InlineLKR raw={p.total_value} size="sm" />
                                </div>
                              </div>
                              <div className="min-w-0">
                                <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">Paid</p>
                                <div className="mt-0.5">
                                  <InlineLKR raw={p.paid_amount} size="sm" className="text-emerald-700" prefixClassName="text-emerald-600/60" />
                                </div>
                              </div>
                              <div className="min-w-0">
                                <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">Pending</p>
                                {isSettled ? (
                                  <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                                    Settled
                                  </p>
                                ) : (
                                  <div className="mt-0.5">
                                    <InlineLKR raw={p.pending_receivable} size="sm" className="text-amber-600" prefixClassName="text-amber-600/60" />
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">Net Profit</p>
                                <div className="mt-0.5">
                                  <InlineLKR
                                    raw={p.net_profit}
                                    size="sm"
                                    className={negProfit ? "text-rose-600" : "text-emerald-700"}
                                    prefixClassName={negProfit ? "text-rose-500/60" : "text-emerald-600/60"}
                                  />
                                </div>
                                <p className="mt-0.5 truncate font-sans text-[10px] tabular-nums text-slate-400">
                                  Cost: {formatLKR(p.total_expenses)}
                                </p>
                              </div>
                            </div>
                          </>
                        ) : (
                          <div className="mt-3 flex items-center justify-between rounded-xl bg-[#F8F9FC] px-3 py-2">
                            <span className="text-[11px] font-medium text-slate-500">Project Value</span>
                            <span className="font-mono text-xs font-semibold tabular-nums text-slate-900">
                              {formatLKR(p.total_value)}
                            </span>
                          </div>
                        )}

                        <Link href={`/projects/view?id=${p.id}`} className="mt-3 block">
                          <Button variant="outline" size="sm" className="h-9 w-full rounded-xl text-xs font-medium">
                            Open Project Hub
                            <ArrowRight className="ml-1.5 h-3.5 w-3.5" aria-hidden />
                          </Button>
                        </Link>
                      </div>
                    );
                  })}
                </div>

                {/* DESKTOP / TABLET SPACIOUS TABLE (>= md) */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="rounded-xl bg-[#F8F9FC] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="rounded-l-xl py-3 pl-3.5 pr-4">Project &amp; Client</th>
                        <th className="w-[138px] py-3 px-3">Status</th>
                        <th className="w-[168px] py-3 px-3 text-right">Contract Value</th>
                        {canViewFinancials && (
                          <>
                            <th className="w-[190px] py-3 px-3 text-right">Paid / Pending</th>
                            <th className="w-[190px] py-3 px-3 text-right">Net Profit / Cost</th>
                          </>
                        )}
                        <th className="w-[92px] rounded-r-xl py-3 pl-3 pr-3.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filtered.map((p) => {
                        const pct = paidPercent(p.net_value ?? p.total_value, p.paid_amount);
                        const pendingCents = toCents(p.pending_receivable) ?? BigInt(0);
                        const isSettled = (toCents(p.total_value) ?? BigInt(0)) > BigInt(0) && pendingCents <= BigInt(0);
                        const negProfit = p.net_profit?.startsWith("-") ?? false;

                        return (
                          <tr key={p.id} className="group transition-colors hover:bg-[#FAF9FF]">
                            {/* Project Title + Code + Customer */}
                            <td className="min-w-[260px] py-4 pl-3.5 pr-4 align-middle">
                              <Link
                                href={`/projects/view?id=${p.id}`}
                                className="block text-[13.5px] font-semibold leading-snug text-slate-900 transition-colors group-hover:text-[#6D4AE8]"
                              >
                                {p.title}
                              </Link>
                              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                <Link
                                  href={`/projects/view?id=${p.id}`}
                                  className="inline-flex rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700 hover:bg-violet-50 hover:text-[#6D4AE8]"
                                >
                                  {p.project_code}
                                </Link>
                                <span className="text-slate-300" aria-hidden>
                                  •
                                </span>
                                <span className="truncate">{p.customer?.name ?? "—"}</span>
                              </div>
                            </td>

                            {/* Interactive Status Dropdown */}
                            <td className="py-4 px-3 align-middle whitespace-nowrap">
                              <ProjectStatusSelect
                                projectId={p.id}
                                projectCode={p.project_code}
                                value={p.status}
                                onUpdated={handleStatusUpdated}
                                onError={(msg) => setError(msg)}
                              />
                            </td>

                            {/* Contract Value + Collection Progress Bar */}
                            <td className="py-4 px-3 align-middle text-right whitespace-nowrap">
                              <div className="font-mono text-[13px] font-semibold tabular-nums text-slate-900">
                                {formatLKR(p.total_value)}
                              </div>
                              {canViewFinancials && (
                                <div className="mt-1.5 flex items-center justify-end gap-2">
                                  <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100">
                                    <div
                                      className={`h-full rounded-full transition-all ${
                                        pct === 100 ? "bg-emerald-500" : "bg-[#7C5CFA]"
                                      }`}
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                  <span
                                    className={`w-8 text-right text-[11px] font-medium tabular-nums ${
                                      pct === 100 ? "text-emerald-700" : "text-slate-400"
                                    }`}
                                  >
                                    {pct}%
                                  </span>
                                </div>
                              )}
                            </td>

                            {/* Paid / Pending Stacked Clearly */}
                            {canViewFinancials && (
                              <>
                                <td className="py-4 px-3 align-middle text-right whitespace-nowrap">
                                  <div className="flex items-center justify-end gap-2">
                                    <span className="text-[11px] font-medium text-slate-400">Paid</span>
                                    <span className="font-mono text-xs font-semibold tabular-nums text-emerald-700">
                                      {formatLKR(p.paid_amount)}
                                    </span>
                                  </div>
                                  <div className="mt-1 flex items-center justify-end gap-2">
                                    {isSettled ? (
                                      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700">
                                        <CheckCircle2 className="h-3 w-3" aria-hidden />
                                        Settled
                                      </span>
                                    ) : (
                                      <>
                                        <span className="text-[11px] font-medium text-slate-400">Due</span>
                                        <span className="font-mono text-xs font-medium tabular-nums text-amber-600">
                                          {formatLKR(p.pending_receivable)}
                                        </span>
                                      </>
                                    )}
                                  </div>
                                </td>

                                {/* Net Profit / Expenses Stacked Clearly */}
                                <td className="py-4 px-3 align-middle text-right whitespace-nowrap">
                                  <div className="flex items-center justify-end gap-2">
                                    <span className="text-[11px] font-medium text-slate-400">Profit</span>
                                    <span
                                      className={`font-mono text-xs font-semibold tabular-nums ${
                                        negProfit ? "text-rose-600" : "text-emerald-700"
                                      }`}
                                    >
                                      {formatLKR(p.net_profit)}
                                    </span>
                                  </div>
                                  <div className="mt-1 flex items-center justify-end gap-2">
                                    <span className="text-[11px] font-medium text-slate-400">Cost</span>
                                    <span className="font-mono text-xs tabular-nums text-slate-500">
                                      {formatLKR(p.total_expenses)}
                                    </span>
                                  </div>
                                </td>
                              </>
                            )}

                            {/* Action */}
                            <td className="py-4 pl-3 pr-3.5 align-middle text-right whitespace-nowrap">
                              <Link href={`/projects/view?id=${p.id}`}>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-8 rounded-xl px-3 text-xs font-medium group-hover:border-[#7C5CFA]/40 group-hover:text-[#6D4AE8]"
                                >
                                  Open
                                  <ArrowRight className="ml-1 h-3.5 w-3.5" aria-hidden />
                                </Button>
                              </Link>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

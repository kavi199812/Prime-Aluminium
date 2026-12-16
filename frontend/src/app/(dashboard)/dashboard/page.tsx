"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  FolderKanban,
  Loader2,
  Plus,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { api, getErrorMessage } from "@/lib/api";
import { formatDate, formatLKR } from "@/lib/formatters";
import type { DashboardData, PaginatedResponse, Project } from "@/types/models";

function KpiCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone,
}: {
  title: string;
  value: string;
  subtitle?: string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: "good" | "bad" | "warn";
}) {
  const valueColor =
    tone === "good"
      ? "text-emerald-700"
      : tone === "bad"
        ? "text-red-600"
        : tone === "warn"
          ? "text-amber-700"
          : "text-slate-900";

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</CardTitle>
        <Icon className="h-4 w-4 text-slate-400" />
      </CardHeader>
      <CardContent>
        <p className={`font-mono text-2xl font-bold tabular-nums ${valueColor}`}>{value}</p>
        {subtitle && <p className="mt-1 text-xs text-slate-500">{subtitle}</p>}
      </CardContent>
    </Card>
  );
}

function MarginBadge({ margin }: { margin: string | null }) {
  if (margin === null) {
    return <span className="text-xs text-slate-400">—</span>;
  }
  const neg = margin.startsWith("-");
  const num = Number(margin);
  const style = neg
    ? "border-red-200 bg-red-50 text-red-700"
    : num >= 25
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : "border-amber-200 bg-amber-50 text-amber-800";

  return (
    <span className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-xs font-semibold tabular-nums ${style}`}>
      {margin}%
    </span>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const canSeeFinancials = user?.permissions.view_dashboard ?? false;

  const [data, setData] = useState<DashboardData | null>(null);
  const [estimatorProjects, setEstimatorProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    if (canSeeFinancials) {
      api
        .get<{ data: DashboardData }>("/dashboard")
        .then((r) => {
          if (active) setData(r.data.data);
        })
        .catch((e) => {
          if (active) setError(getErrorMessage(e));
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    } else {
      // Estimator workspace: non-financial active projects summary only
      api
        .get<PaginatedResponse<Project>>("/projects")
        .then((r) => {
          if (active) setEstimatorProjects(r.data.data);
        })
        .catch((e) => {
          if (active) setError(getErrorMessage(e));
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }

    return () => {
      active = false;
    };
  }, [canSeeFinancials]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {canSeeFinancials ? "Executive Dashboard" : "Estimator Workspace"}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Welcome back, {user?.name}.
            {canSeeFinancials
              ? " Live receivables, cash collections, and project profitability in LKR."
              : " Manage customer quotations and active fabrication scopes."}
          </p>
        </div>
        {(user?.role === "owner" || user?.role === "estimator") && (
          <Link href="/quotations/new">
            <Button size="sm">
              <Plus className="mr-1.5 h-4 w-4" aria-hidden />
              New Quotation
            </Button>
          </Link>
        )}
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden />
          Loading dashboard…
        </div>
      ) : !canSeeFinancials ? (
        /* Estimator role view — zero profit / financial dashboard data */
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 max-w-2xl">
            <KpiCard
              title="Active Projects"
              value={String(
                estimatorProjects.filter((p) => ["quoted", "confirmed", "in_progress"].includes(p.status)).length,
              )}
              subtitle="Quoted, confirmed, or in progress"
              icon={FolderKanban}
            />
            <KpiCard
              title="Total Projects"
              value={String(estimatorProjects.length)}
              subtitle="Across all customers"
              icon={Clock}
            />
          </div>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Recent Projects</CardTitle>
                <CardDescription>Click a project to view scope details or open Quotations to log a BOQ.</CardDescription>
              </div>
              <Link href="/projects">
                <Button variant="outline" size="sm">
                  View All
                </Button>
              </Link>
            </CardHeader>
            <CardContent>
              {estimatorProjects.length === 0 ? (
                <p className="py-6 text-sm text-slate-500">No projects yet.</p>
              ) : (
                <ul className="divide-y">
                  {estimatorProjects.slice(0, 8).map((p) => (
                    <li key={p.id} className="flex items-center justify-between py-2.5 text-sm">
                      <div>
                        <Link href={`/projects/${p.id}`} className="font-medium text-slate-900 hover:text-sky-700">
                          <span className="mr-2 font-mono text-xs text-slate-500">{p.project_code}</span>
                          {p.title}
                        </Link>
                        <p className="text-xs text-slate-500">{p.customer?.name ?? "—"}</p>
                      </div>
                      <Badge variant="outline" className="capitalize">
                        {p.status.replace("_", " ")}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        data && (
          <>
            {/* Executive KPI Cards */}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <KpiCard
                title="Overall Pending Receivables"
                value={formatLKR(data.overall_receivables.total_pending)}
                subtitle={`${data.overall_receivables.by_project.length} project(s) with open balance`}
                icon={Clock}
                tone={data.overall_receivables.total_pending !== "0.00" ? "warn" : undefined}
              />
              <KpiCard
                title="Total Collected This Month"
                value={formatLKR(data.collected_this_month)}
                subtitle={`All-time cash revenue: ${formatLKR(data.total_revenue)}`}
                icon={Wallet}
                tone="good"
              />
              <KpiCard
                title="Active Projects"
                value={String(data.active_projects_count)}
                subtitle="Quoted, confirmed & in progress"
                icon={FolderKanban}
              />
              <KpiCard
                title="Overall Net Profit"
                value={formatLKR(data.net_profit)}
                subtitle={`Expenses: ${formatLKR(data.total_expenses)}`}
                icon={TrendingUp}
                tone={data.net_profit.startsWith("-") ? "bad" : "good"}
              />
            </div>

            {/* Accounts Receivable Breakdown */}
            <Card>
              <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-base">Accounts Receivable Breakdown</CardTitle>
                  <CardDescription>
                    Every client &amp; project with an unpaid or partial invoice balance.
                  </CardDescription>
                </div>
                <Link href="/invoices">
                  <Button variant="outline" size="sm">
                    All Invoices
                  </Button>
                </Link>
              </CardHeader>
              <CardContent>
                {data.overall_receivables.by_project.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-500">
                    All issued invoices are settled — no pending receivables.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                          <th className="py-2.5 pr-4">Client &amp; Project</th>
                          <th className="py-2.5 pr-4">Open Invoices</th>
                          <th className="py-2.5 pr-4">Last Payment Date</th>
                          <th className="py-2.5 pr-4 text-right">Pending Balance (LKR)</th>
                          <th className="py-2.5 text-right">Quick Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.overall_receivables.by_project.map((row) => (
                          <tr key={row.project_id} className="hover:bg-slate-50/70">
                            <td className="py-3 pr-4 align-top">
                              <div className="font-medium text-slate-900">{row.customer_name}</div>
                              <Link
                                href={`/projects/${row.project_id}`}
                                className="text-xs text-slate-500 hover:text-sky-700 hover:underline"
                              >
                                <span className="font-mono font-semibold text-slate-700">{row.project_code}</span> ·{" "}
                                {row.project_title}
                              </Link>
                            </td>
                            <td className="py-3 pr-4 align-top text-xs text-slate-600">
                              {row.invoice_count} invoice(s)
                            </td>
                            <td className="py-3 pr-4 align-top text-xs text-slate-600">
                              {row.last_payment_date ? formatDate(row.last_payment_date) : "No payments yet"}
                            </td>
                            <td className="py-3 pr-4 align-top text-right font-mono text-xs font-bold tabular-nums text-amber-700">
                              {formatLKR(row.pending)}
                            </td>
                            <td className="py-3 align-top text-right">
                              <Link href={`/projects/${row.project_id}?tab=payments&action=record`}>
                                <Button size="sm">
                                  Record Payment
                                  <ArrowRight className="ml-1.5 h-3.5 w-3.5" aria-hidden />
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
              <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-base">Project Profitability Overview</CardTitle>
                  <CardDescription>
                    Comparing contract budget against actual logged expenses and net profit margin %.
                  </CardDescription>
                </div>
                <Link href="/projects">
                  <Button variant="outline" size="sm">
                    All Projects
                  </Button>
                </Link>
              </CardHeader>
              <CardContent>
                {data.project_profitability.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-500">No active projects to analyse yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                          <th className="py-2.5 pr-4">Project</th>
                          <th className="py-2.5 pr-4">Status</th>
                          <th className="py-2.5 pr-4 text-right">Budget (LKR)</th>
                          <th className="py-2.5 pr-4 text-right">Actual Expenses</th>
                          <th className="py-2.5 pr-4 text-right">Net Profit</th>
                          <th className="py-2.5 text-right">Margin %</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.project_profitability.map((row) => {
                          const isLoss = row.net_profit.startsWith("-");
                          return (
                            <tr key={row.project_id} className="hover:bg-slate-50/70">
                              <td className="py-3 pr-4 align-top">
                                <Link
                                  href={`/projects/${row.project_id}`}
                                  className="font-medium text-slate-900 hover:text-sky-700 hover:underline"
                                >
                                  <span className="mr-1.5 font-mono text-xs text-slate-500">{row.project_code}</span>
                                  {row.title}
                                </Link>
                                <div className="text-xs text-slate-500">{row.customer_name}</div>
                              </td>
                              <td className="py-3 pr-4 align-top">
                                <Badge variant="outline" className="text-[11px] capitalize">
                                  {row.status.replace("_", " ")}
                                </Badge>
                              </td>
                              <td className="py-3 pr-4 align-top text-right font-mono text-xs font-medium tabular-nums text-slate-900">
                                {formatLKR(row.budget)}
                              </td>
                              <td className="py-3 pr-4 align-top text-right font-mono text-xs tabular-nums text-slate-700">
                                {formatLKR(row.total_expenses)}
                              </td>
                              <td
                                className={`py-3 pr-4 align-top text-right font-mono text-xs font-semibold tabular-nums ${
                                  isLoss ? "text-red-600" : "text-emerald-700"
                                }`}
                              >
                                {formatLKR(row.net_profit)}
                              </td>
                              <td className="py-3 align-top text-right">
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

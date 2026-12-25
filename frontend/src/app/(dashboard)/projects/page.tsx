"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, FolderKanban, Loader2, Plus, Search, X } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { PROJECT_STATUS_MAP, ProjectStatusSelect } from "@/components/project-status-select";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { api, getErrorMessage } from "@/lib/api";
import { formatLKR } from "@/lib/formatters";
import type { PaginatedResponse, Project } from "@/types/models";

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

  return (
    <div className="space-y-6">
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
                placeholder="Search code, project title, or customer…"
                className="pl-8"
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

          <div className="mt-4 overflow-x-auto">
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
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th className="py-2.5 pr-4">Code</th>
                    <th className="py-2.5 pr-4">Project &amp; Customer</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 pr-4 text-right">Project Value</th>
                    {canViewFinancials && (
                      <>
                        <th className="py-2.5 pr-4 text-right">Paid</th>
                        <th className="py-2.5 pr-4 text-right">Pending</th>
                        <th className="py-2.5 pr-4 text-right">Expenses</th>
                        <th className="py-2.5 pr-4 text-right">Net Profit</th>
                      </>
                    )}
                    <th className="py-2.5 text-right">Open</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((p) => {
                    const negProfit = p.net_profit?.startsWith("-") ?? false;
                    return (
                      <tr key={p.id} className="hover:bg-[#FAFBFD]">
                        <td className="py-3.5 pr-4 align-top whitespace-nowrap font-mono text-xs font-semibold text-slate-900">
                          <Link href={`/projects/view?id=${p.id}`} className="hover:text-[#7C5CFA] hover:underline">
                            {p.project_code}
                          </Link>
                        </td>
                        <td className="py-3.5 pr-4 align-top">
                          <Link href={`/projects/view?id=${p.id}`} className="font-medium text-slate-900 hover:text-[#7C5CFA]">
                            {p.title}
                          </Link>
                          <div className="text-xs text-slate-400">{p.customer?.name ?? "—"}</div>
                        </td>
                        <td className="py-3.5 pr-4 align-top whitespace-nowrap">
                          <ProjectStatusSelect
                            projectId={p.id}
                            projectCode={p.project_code}
                            value={p.status}
                            onUpdated={(updated) => {
                              setError(null);
                              setProjects((prev) =>
                                statusFilter !== "all" && updated.status !== statusFilter
                                  ? prev.filter((item) => item.id !== updated.id)
                                  : prev.map((item) => (item.id === updated.id ? updated : item)),
                              );
                              setNotice(
                                `${updated.project_code} status updated to ${PROJECT_STATUS_MAP[updated.status].label}.`,
                              );
                            }}
                            onError={(msg) => setError(msg)}
                          />
                        </td>
                        <td className="py-3.5 pr-4 align-top text-right whitespace-nowrap font-mono text-xs font-medium tabular-nums text-slate-900">
                          {formatLKR(p.total_value)}
                        </td>
                        {canViewFinancials && (
                          <>
                            <td className="py-3.5 pr-4 align-top text-right whitespace-nowrap font-mono text-xs tabular-nums text-emerald-700">
                              {formatLKR(p.paid_amount)}
                            </td>
                            <td className="py-3.5 pr-4 align-top text-right whitespace-nowrap font-mono text-xs tabular-nums text-amber-700">
                              {formatLKR(p.pending_receivable)}
                            </td>
                            <td className="py-3.5 pr-4 align-top text-right whitespace-nowrap font-mono text-xs tabular-nums text-slate-700">
                              {formatLKR(p.total_expenses)}
                            </td>
                            <td
                              className={`py-3.5 pr-4 align-top text-right whitespace-nowrap font-mono text-xs font-semibold tabular-nums ${
                                negProfit ? "text-rose-600" : "text-emerald-700"
                              }`}
                            >
                              {formatLKR(p.net_profit)}
                            </td>
                          </>
                        )}
                        <td className="py-3.5 align-top text-right whitespace-nowrap">
                          <Link href={`/projects/view?id=${p.id}`}>
                            <Button size="sm" variant="outline" className="h-8 rounded-xl text-xs">
                              Hub
                              <ArrowRight className="ml-1 h-3.5 w-3.5" aria-hidden />
                            </Button>
                          </Link>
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
    </div>
  );
}

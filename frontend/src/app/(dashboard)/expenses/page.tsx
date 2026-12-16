"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Banknote, Loader2, ShieldAlert } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { api, getErrorMessage } from "@/lib/api";
import { formatDate, formatLKR } from "@/lib/formatters";
import type { Expense, ExpenseCategory, PaginatedResponse } from "@/types/models";

export default function ExpensesPage() {
  const { user } = useAuth();
  const canView = user?.permissions.view_financials ?? false;

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [category, setCategory] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!canView) return;
    setLoading(true);
    setError(null);
    try {
      const params = category !== "all" ? { category } : undefined;
      const res = await api.get<PaginatedResponse<Expense>>("/expenses", { params });
      setExpenses(res.data.data);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [canView, category]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!canView) {
    return (
      <div className="flex flex-col items-center gap-2 py-24 text-center text-slate-600">
        <ShieldAlert className="h-8 w-8 text-red-500" aria-hidden />
        <h1 className="text-lg font-semibold">Access denied</h1>
        <p className="text-sm">Only Owners and Accountants can view project expenses.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Project Expenses</h1>
          <p className="mt-1 text-sm text-slate-500">
            All recorded material, labor, transport, and site costs across projects. Open a project hub to log new expenses.
          </p>
        </div>
        <Link href="/projects">
          <Button variant="outline">Open Project Hub</Button>
        </Link>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-1.5">
            {(["all", "material", "labor", "transport", "other"] as const).map((cat) => (
              <Button
                key={cat}
                size="sm"
                variant={category === cat ? "default" : "outline"}
                onClick={() => setCategory(cat as "all" | ExpenseCategory)}
                className="capitalize"
              >
                {cat}
              </Button>
            ))}
          </div>

          <div className="mt-4 overflow-x-auto">
            {loading ? (
              <div className="flex items-center justify-center py-14 text-slate-500">
                <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden />
                Loading expenses…
              </div>
            ) : expenses.length === 0 ? (
              <div className="py-14 text-center">
                <Banknote className="mx-auto h-9 w-9 text-slate-300" aria-hidden />
                <p className="mt-2 text-sm font-medium text-slate-700">No expenses found</p>
              </div>
            ) : (
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th className="py-2.5 pr-4">Date</th>
                    <th className="py-2.5 pr-4">Project</th>
                    <th className="py-2.5 pr-4">Category</th>
                    <th className="py-2.5 pr-4">Vendor / Worker</th>
                    <th className="py-2.5 pr-4">Bill No.</th>
                    <th className="py-2.5 pr-4 text-right">Amount</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 text-right">Project Hub</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {expenses.map((exp) => {
                    const isVoid = exp.status === "void";
                    return (
                      <tr key={exp.id} className={isVoid ? "bg-red-50/30 text-slate-400" : "hover:bg-slate-50/70"}>
                        <td className="py-3 pr-4 align-top text-xs">{formatDate(exp.expense_date)}</td>
                        <td className="py-3 pr-4 align-top">
                          <div className="font-mono text-xs font-semibold text-slate-900">
                            {exp.project?.project_code ?? `#${exp.project_id}`}
                          </div>
                          <div className="text-xs text-slate-500">{exp.project?.title ?? ""}</div>
                        </td>
                        <td className="py-3 pr-4 align-top">
                          <Badge variant="outline" className="text-[11px] capitalize">
                            {exp.category}
                          </Badge>
                        </td>
                        <td className="py-3 pr-4 align-top">
                          <div className="font-medium text-slate-900">{exp.vendor_or_worker || "—"}</div>
                          {exp.description && <div className="text-xs text-slate-500">{exp.description}</div>}
                        </td>
                        <td className="py-3 pr-4 align-top font-mono text-xs">{exp.bill_no || "—"}</td>
                        <td
                          className={`py-3 pr-4 align-top text-right font-mono text-xs font-semibold tabular-nums ${
                            isVoid ? "line-through text-slate-400" : "text-slate-900"
                          }`}
                        >
                          {formatLKR(exp.amount)}
                        </td>
                        <td className="py-3 pr-4 align-top text-xs">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize ${
                              isVoid
                                ? "border-red-200 bg-red-50 text-red-700"
                                : "border-emerald-200 bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            {exp.status}
                          </span>
                        </td>
                        <td className="py-3 align-top text-right">
                          <Link href={`/projects/${exp.project_id}?tab=expenses`}>
                            <Button size="sm" variant="outline">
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
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

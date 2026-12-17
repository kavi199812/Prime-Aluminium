"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, ScrollText, ShieldAlert } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { api, getErrorMessage } from "@/lib/api";
import type { PaginatedResponse } from "@/types/models";

interface AuditLogEntry {
  id: number;
  user_id: number | null;
  user_name: string | null;
  user_email: string | null;
  action: string;
  model_type: string;
  model_short: string;
  model_id: number;
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
  ip_address: string | null;
  created_at: string | null;
}

const ACTION_STYLE: Record<string, string> = {
  created: "border-emerald-200 bg-emerald-50 text-emerald-700",
  updated: "border-sky-200 bg-sky-50 text-sky-700",
  voided: "border-red-200 bg-red-50 text-red-700",
  deleted: "border-red-200 bg-red-50 text-red-700",
  restored: "border-amber-200 bg-amber-50 text-amber-800",
};

export default function AuditLogsPage() {
  const { user } = useAuth();
  const isOwner = user?.role === "owner";

  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [actionFilter, setActionFilter] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const load = useCallback(async () => {
    if (!isOwner) return;
    setLoading(true);
    setError(null);
    try {
      const params = actionFilter !== "all" ? { action: actionFilter } : undefined;
      const res = await api.get<PaginatedResponse<AuditLogEntry>>("/audit-logs", { params });
      setLogs(res.data.data);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [isOwner, actionFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!isOwner) {
    return (
      <div className="flex flex-col items-center gap-2 py-24 text-center text-slate-600">
        <ShieldAlert className="h-8 w-8 text-red-500" aria-hidden />
        <h1 className="text-lg font-semibold">Access denied</h1>
        <p className="text-sm">Only the Owner can view immutable financial audit logs.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Audit Logs</h1>
        <p className="mt-1 text-sm text-slate-500">
          Append-only record of every financial creation, update, and void action with user, IP address, and field diffs.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <Card>
        <CardContent className="p-4">
          <div className="inline-flex flex-wrap rounded-xl bg-[#F4F5F8] p-1">
            {(["all", "created", "updated", "voided", "deleted"] as const).map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => setActionFilter(a)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-all ${
                  actionFilter === a
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {a}
              </button>
            ))}
          </div>

          <div className="mt-4 overflow-x-auto">
            {loading ? (
              <div className="flex items-center justify-center py-14 text-slate-500">
                <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden />
                Loading audit logs…
              </div>
            ) : logs.length === 0 ? (
              <div className="py-14 text-center">
                <ScrollText className="mx-auto h-9 w-9 text-slate-300" aria-hidden />
                <p className="mt-2 text-sm font-medium text-slate-700">No audit entries found</p>
              </div>
            ) : (
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th className="py-2.5 pr-4">Timestamp</th>
                    <th className="py-2.5 pr-4">User</th>
                    <th className="py-2.5 pr-4">Action</th>
                    <th className="py-2.5 pr-4">Record</th>
                    <th className="py-2.5 pr-4">IP Address</th>
                    <th className="py-2.5 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.map((entry) => {
                    const isOpen = expandedId === entry.id;
                    return (
                      <tr key={entry.id} className="align-top hover:bg-slate-50/70">
                        <td className="py-3 pr-4 font-mono text-xs text-slate-600">
                          {entry.created_at ? new Date(entry.created_at).toLocaleString() : "—"}
                        </td>
                        <td className="py-3 pr-4 text-xs">
                          <div className="font-medium text-slate-900">{entry.user_name ?? "System"}</div>
                          {entry.user_email && <div className="text-slate-500">{entry.user_email}</div>}
                        </td>
                        <td className="py-3 pr-4">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize ${
                              ACTION_STYLE[entry.action] ?? "border-slate-200 bg-slate-100 text-slate-700"
                            }`}
                          >
                            {entry.action}
                          </span>
                        </td>
                        <td className="py-3 pr-4 text-xs">
                          <Badge variant="outline" className="font-mono text-[11px]">
                            {entry.model_short} #{entry.model_id}
                          </Badge>
                        </td>
                        <td className="py-3 pr-4 font-mono text-xs text-slate-500">{entry.ip_address ?? "—"}</td>
                        <td className="py-3 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setExpandedId(isOpen ? null : entry.id)}
                          >
                            {isOpen ? "Hide Diff" : "View Diff"}
                          </Button>
                          {isOpen && (
                            <div className="mt-2 grid gap-2 rounded-md border bg-slate-50 p-3 text-left font-mono text-[11px] sm:grid-cols-2">
                              <div>
                                <p className="mb-1 font-sans text-[10px] font-bold uppercase text-slate-500">Old Values</p>
                                <pre className="overflow-x-auto whitespace-pre-wrap text-slate-700">
                                  {entry.old_values ? JSON.stringify(entry.old_values, null, 2) : "null"}
                                </pre>
                              </div>
                              <div>
                                <p className="mb-1 font-sans text-[10px] font-bold uppercase text-slate-500">New Values</p>
                                <pre className="overflow-x-auto whitespace-pre-wrap text-slate-900">
                                  {entry.new_values ? JSON.stringify(entry.new_values, null, 2) : "null"}
                                </pre>
                              </div>
                            </div>
                          )}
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

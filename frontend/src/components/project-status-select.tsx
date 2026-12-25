"use client";

import { useState } from "react";
import { ChevronDown, Loader2 } from "lucide-react";
import { api, getErrorMessage } from "@/lib/api";
import type { Project, ProjectStatus } from "@/types/models";

export const PROJECT_STATUS_OPTIONS: { value: ProjectStatus; label: string; className: string }[] = [
  { value: "quoted", label: "Quoted", className: "border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200/70" },
  { value: "confirmed", label: "Confirmed", className: "border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100/80" },
  { value: "in_progress", label: "In Progress", className: "border-violet-200 bg-violet-50 text-[#6D4AE8] hover:bg-violet-100/80" },
  { value: "completed", label: "Completed", className: "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100/80" },
  { value: "cancelled", label: "Cancelled", className: "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100/80" },
];

export const PROJECT_STATUS_MAP: Record<ProjectStatus, { label: string; className: string }> =
  PROJECT_STATUS_OPTIONS.reduce(
    (acc, opt) => {
      acc[opt.value] = { label: opt.label, className: opt.className };
      return acc;
    },
    {} as Record<ProjectStatus, { label: string; className: string }>,
  );

interface ProjectStatusSelectProps {
  projectId: number;
  projectCode?: string;
  value: ProjectStatus;
  onUpdated: (updated: Project) => void;
  onError?: (message: string) => void;
  size?: "sm" | "md";
}

export function ProjectStatusSelect({
  projectId,
  projectCode,
  value,
  onUpdated,
  onError,
  size = "sm",
}: ProjectStatusSelectProps) {
  const [saving, setSaving] = useState(false);
  const current = PROJECT_STATUS_MAP[value] ?? PROJECT_STATUS_MAP.quoted;

  async function handleChange(nextStatus: ProjectStatus) {
    if (nextStatus === value || saving) return;

    if (nextStatus === "cancelled") {
      const label = projectCode ? `project ${projectCode}` : "this project";
      if (!window.confirm(`Mark ${label} as Cancelled?`)) {
        return;
      }
    }

    setSaving(true);
    try {
      const res = await api.patch<{ data: Project }>(`/projects/${projectId}/status`, {
        status: nextStatus,
      });
      onUpdated(res.data.data);
    } catch (err) {
      onError?.(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const paddingClass =
    size === "md"
      ? "h-8 rounded-xl pl-3 pr-7 text-xs font-semibold"
      : "h-7 rounded-lg pl-2.5 pr-6 text-xs font-medium";

  return (
    <div className="relative inline-flex items-center">
      <select
        aria-label={`Project status${projectCode ? ` for ${projectCode}` : ""}`}
        value={value}
        disabled={saving}
        onChange={(e) => void handleChange(e.target.value as ProjectStatus)}
        className={`cursor-pointer appearance-none border transition-colors focus:outline-none focus:ring-2 focus:ring-[#7C5CFA]/30 disabled:cursor-wait disabled:opacity-70 ${paddingClass} ${current.className}`}
      >
        {PROJECT_STATUS_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value} className="bg-white text-slate-900">
            {opt.label}
          </option>
        ))}
      </select>
      <span className="pointer-events-none absolute right-2 flex items-center text-current opacity-75">
        {saving ? (
          <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
        ) : (
          <ChevronDown className="h-3.5 w-3.5" aria-hidden />
        )}
      </span>
    </div>
  );
}

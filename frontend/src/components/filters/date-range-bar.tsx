"use client";

import { useState } from "react";
import { Calendar, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/formatters";

export type DatePreset = "all" | "today" | "yesterday" | "last_week" | "this_month" | "last_month" | "custom";

export interface DateRangeValue {
  preset: DatePreset;
  from: string | null;
  to: string | null;
}

/** Local YYYY-MM-DD formatter (avoids UTC midnight shift in Asia/Colombo UTC+05:30). */
function toLocalIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function rangeForPreset(preset: Exclude<DatePreset, "custom">): DateRangeValue {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  if (preset === "all") return { preset: "all", from: null, to: null };

  if (preset === "today") {
    const s = toLocalIso(today);
    return { preset: "today", from: s, to: s };
  }

  if (preset === "yesterday") {
    const yest = new Date(today);
    yest.setDate(today.getDate() - 1);
    const s = toLocalIso(yest);
    return { preset: "yesterday", from: s, to: s };
  }

  if (preset === "last_week") {
    const start = new Date(today);
    start.setDate(today.getDate() - 6);
    return { preset: "last_week", from: toLocalIso(start), to: toLocalIso(today) };
  }

  if (preset === "this_month") {
    const start = new Date(today.getFullYear(), today.getMonth(), 1);
    const end = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    return { preset: "this_month", from: toLocalIso(start), to: toLocalIso(end) };
  }

  // last_month
  const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const end = new Date(today.getFullYear(), today.getMonth(), 0);
  return { preset: "last_month", from: toLocalIso(start), to: toLocalIso(end) };
}

const PRESETS: { key: DatePreset; label: string }[] = [
  { key: "all", label: "All Time" },
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "last_week", label: "Last Week" },
  { key: "this_month", label: "This Month" },
  { key: "last_month", label: "Last Month" },
  { key: "custom", label: "Custom Range" },
];

export function DateRangeBar({
  value,
  onChange,
}: {
  value: DateRangeValue;
  onChange: (next: DateRangeValue) => void;
}) {
  const [showCustom, setShowCustom] = useState(value.preset === "custom");
  const [draftFrom, setDraftFrom] = useState(value.from ?? toLocalIso(new Date()));
  const [draftTo, setDraftTo] = useState(value.to ?? toLocalIso(new Date()));
  const [rangeError, setRangeError] = useState<string | null>(null);

  function selectPreset(preset: DatePreset) {
    setRangeError(null);
    if (preset === "custom") {
      setShowCustom(true);
      if (value.from) setDraftFrom(value.from);
      if (value.to) setDraftTo(value.to);
      return;
    }
    setShowCustom(false);
    onChange(rangeForPreset(preset));
  }

  function applyCustom(e: React.FormEvent) {
    e.preventDefault();
    if (!draftFrom || !draftTo) {
      setRangeError("Select both start and end dates.");
      return;
    }
    if (draftTo < draftFrom) {
      setRangeError("End date must be on or after start date.");
      return;
    }
    setRangeError(null);
    onChange({ preset: "custom", from: draftFrom, to: draftTo });
  }

  return (
    <div className="rounded-2xl border border-[#ECEFF5] bg-white p-3 shadow-[0_1px_2px_rgba(16,24,40,0.03)]">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 px-1.5 text-xs font-medium text-slate-400">
            <Calendar className="h-3.5 w-3.5 text-[#7C5CFA]" aria-hidden />
            <span>Period</span>
          </div>
          <div className="inline-flex flex-wrap rounded-xl bg-[#F4F5F8] p-1">
            {PRESETS.map((p) => {
              const active = p.key === "custom" ? showCustom || value.preset === "custom" : value.preset === p.key && !showCustom;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => selectPreset(p.key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
                    active ? "bg-white font-semibold text-slate-900 shadow-xs" : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Active period summary pill */}
        {value.from && value.to && (
          <div className="flex items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-violet-50 px-3 py-1.5 font-medium text-[#6D4AE8]">
              {value.from === value.to
                ? formatDate(value.from)
                : `${formatDate(value.from)} – ${formatDate(value.to)}`}
              <button
                type="button"
                aria-label="Reset date filter"
                onClick={() => selectPreset("all")}
                className="ml-0.5 rounded p-0.5 hover:bg-violet-100"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          </div>
        )}
      </div>

      {/* Inline Custom Date Range Picker */}
      {showCustom && (
        <form
          onSubmit={applyCustom}
          className="mt-3 flex flex-wrap items-end gap-3 border-t border-[#F1F2F6] pt-3"
        >
          <div className="space-y-1">
            <label htmlFor="range-from" className="block text-[11px] font-medium text-slate-500">
              From Date
            </label>
            <input
              id="range-from"
              type="date"
              value={draftFrom}
              onChange={(e) => setDraftFrom(e.target.value)}
              className="h-9 rounded-xl border border-[#E2E6EF] bg-[#F8F9FB] px-3 text-xs font-medium text-slate-800 outline-none focus:border-violet-300 focus:bg-white"
              required
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="range-to" className="block text-[11px] font-medium text-slate-500">
              To Date
            </label>
            <input
              id="range-to"
              type="date"
              value={draftTo}
              onChange={(e) => setDraftTo(e.target.value)}
              className="h-9 rounded-xl border border-[#E2E6EF] bg-[#F8F9FB] px-3 text-xs font-medium text-slate-800 outline-none focus:border-violet-300 focus:bg-white"
              required
            />
          </div>
          <Button
            type="submit"
            size="sm"
            className="h-9 rounded-xl bg-[#7C5CFA] px-4 text-xs font-medium text-white hover:bg-[#6D4AE8]"
          >
            Apply Range
          </Button>
          {rangeError && <p className="text-xs font-medium text-rose-600">{rangeError}</p>}
        </form>
      )}
    </div>
  );
}

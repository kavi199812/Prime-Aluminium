"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatLKR } from "@/lib/formatters";
import { computeStageAmounts, MILESTONE_PRESETS, type MilestoneStageDef } from "@/lib/money";

interface MilestonesEditorProps {
  stages: MilestoneStageDef[];
  onChange: (next: MilestoneStageDef[]) => void;
  previewTotal?: string;
}

export function MilestonesEditor({ stages, onChange, previewTotal }: MilestonesEditorProps) {
  const totalPct = Math.round(stages.reduce((acc, s) => acc + (Number(s.percentage) || 0), 0) * 100) / 100;
  const isValid =
    Math.abs(totalPct - 100) < 0.005 &&
    stages.length >= 1 &&
    stages.every((s) => s.label.trim().length > 0 && s.percentage > 0);
  const amounts = previewTotal ? computeStageAmounts(previewTotal, stages) : [];

  function updateStage(index: number, patch: Partial<MilestoneStageDef>) {
    onChange(stages.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  }

  function handlePercentChange(index: number, raw: string) {
    // Allow digits and up to one decimal point cleanly without browser number spinner glitches
    const cleaned = raw.replace(/[^0-9.]/g, "");
    const parts = cleaned.split(".");
    const normalized = parts.length > 2 ? `${parts[0]}.${parts.slice(1).join("")}` : cleaned;
    const parsed = normalized === "" || normalized === "." ? 0 : Math.min(100, Number(normalized));
    updateStage(index, { percentage: Number.isNaN(parsed) ? 0 : parsed });
  }

  function addStage() {
    if (stages.length >= 12) return;
    const remaining = Math.max(0, Math.round((100 - totalPct) * 100) / 100);
    onChange([
      ...stages,
      {
        label: `Stage ${stages.length + 1}`,
        percentage: remaining > 0 ? remaining : 10,
        description: "",
      },
    ]);
  }

  function removeStage(index: number) {
    if (stages.length <= 1) return;
    onChange(stages.filter((_, i) => i !== index));
  }

  return (
    <div className="space-y-3">
      {/* Quick stage-count presets */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[11px] font-medium text-slate-400">Quick presets:</span>
        {MILESTONE_PRESETS.map((preset) => (
          <button
            key={preset.name}
            type="button"
            onClick={() => onChange(preset.stages.map((s) => ({ ...s })))}
            className="rounded-lg border border-[#E2E6EF] bg-[#F8F9FB] px-2.5 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:border-violet-300 hover:bg-violet-50 hover:text-[#6D4AE8]"
          >
            {preset.name}
          </button>
        ))}
      </div>

      {/* Spacious responsive stage rows (works cleanly in narrow sidebars AND modals) */}
      <div className="space-y-2.5">
        {stages.map((stage, idx) => (
          <div key={idx} className="space-y-2 rounded-xl border border-[#ECEFF5] bg-[#FAFBFD] p-2.5">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white font-mono text-[11px] font-semibold text-slate-500 ring-1 ring-slate-200">
                {idx + 1}
              </span>
              <Input
                aria-label={`Stage ${idx + 1} name`}
                value={stage.label}
                onChange={(e) => updateStage(idx, { label: e.target.value })}
                placeholder={`Stage ${idx + 1} name`}
                className="h-8 flex-1 rounded-lg bg-white text-xs"
              />
              <button
                type="button"
                aria-label={`Remove stage ${idx + 1}`}
                disabled={stages.length <= 1}
                onClick={() => removeStage(idx)}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 pl-8">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-500">Share:</span>
                <div className="relative w-24">
                  <input
                    aria-label={`Stage ${idx + 1} percentage`}
                    type="text"
                    inputMode="decimal"
                    value={stage.percentage === 0 ? "" : String(stage.percentage)}
                    onChange={(e) => handlePercentChange(idx, e.target.value)}
                    placeholder="0"
                    className="h-8 w-full rounded-lg border border-[#DCE1EC] bg-white pl-2.5 pr-7 text-right font-mono text-xs font-semibold text-slate-900 outline-none focus:border-[#7C5CFA] focus:ring-2 focus:ring-violet-100"
                  />
                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                    %
                  </span>
                </div>
              </div>

              {previewTotal && (
                <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                  {formatLKR(amounts[idx] ?? "0.00")}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Add Stage + Live 100% Validation Pill */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={stages.length >= 12}
          onClick={addStage}
          className="h-8 rounded-xl text-xs"
        >
          <Plus className="mr-1 h-3.5 w-3.5" aria-hidden />
          Add Stage ({stages.length}/12)
        </Button>

        <span
          className={`inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-semibold tabular-nums ${
            isValid ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
          }`}
        >
          Total: {totalPct}% {isValid ? "✓" : "(must equal 100%)"}
        </span>
      </div>
    </div>
  );
}

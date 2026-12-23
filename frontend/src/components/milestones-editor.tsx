"use client";

import { Lock, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatLKR } from "@/lib/formatters";
import { computeStageAmounts, MILESTONE_PRESETS, type MilestoneStageDef } from "@/lib/money";

interface MilestonesEditorProps {
  stages: MilestoneStageDef[];
  onChange: (next: MilestoneStageDef[]) => void;
  previewTotal?: string;
  /** Zero-based indices of stages that already have valid payments and must remain locked. */
  lockedIndices?: Set<number>;
}

export function MilestonesEditor({ stages, onChange, previewTotal, lockedIndices }: MilestonesEditorProps) {
  const locked = lockedIndices ?? new Set<number>();
  const hasLocked = locked.size > 0;

  const totalPct = Math.round(stages.reduce((acc, s) => acc + (Number(s.percentage) || 0), 0) * 100) / 100;
  const lockedPct =
    Math.round(
      stages.reduce((acc, s, idx) => (locked.has(idx) ? acc + (Number(s.percentage) || 0) : acc), 0) * 100,
    ) / 100;
  const remainingPct = Math.max(0, Math.round((100 - lockedPct) * 100) / 100);

  const isValid =
    Math.abs(totalPct - 100) < 0.005 &&
    stages.length >= 1 &&
    stages.every((s) => s.label.trim().length > 0 && s.percentage > 0);
  const amounts = previewTotal ? computeStageAmounts(previewTotal, stages) : [];

  function updateStage(index: number, patch: Partial<MilestoneStageDef>) {
    if (locked.has(index)) return;
    onChange(stages.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  }

  function handlePercentChange(index: number, raw: string) {
    if (locked.has(index)) return;
    const cleaned = raw.replace(/[^0-9.]/g, "");
    const parts = cleaned.split(".");
    const normalized = parts.length > 2 ? `${parts[0]}.${parts.slice(1).join("")}` : cleaned;
    const parsed = normalized === "" || normalized === "." ? 0 : Math.min(100, Number(normalized));
    updateStage(index, { percentage: Number.isNaN(parsed) ? 0 : parsed });
  }

  function addStage() {
    if (stages.length >= 12) return;
    const leftover = Math.max(0, Math.round((100 - totalPct) * 100) / 100);
    onChange([
      ...stages,
      {
        label: `Stage ${stages.length + 1}`,
        percentage: leftover > 0 ? leftover : 10,
        description: "",
      },
    ]);
  }

  function removeStage(index: number) {
    if (locked.has(index) || stages.length <= 1) return;
    onChange(stages.filter((_, i) => i !== index));
  }

  /** Keeps all locked paid stages intact and splits the remaining unpaid % into N stages. */
  function splitRemaining(count: number) {
    if (remainingPct <= 0 || count < 1) return;
    const preserved = stages.filter((_, idx) => locked.has(idx));
    const base = Math.floor((remainingPct * 100) / count) / 100;
    const nextUnpaid: MilestoneStageDef[] = [];
    let allocated = 0;

    for (let i = 0; i < count; i++) {
      const isLast = i === count - 1;
      const pct = isLast ? Math.round((remainingPct - allocated) * 100) / 100 : base;
      allocated = Math.round((allocated + pct) * 100) / 100;
      const stageNum = preserved.length + i + 1;
      nextUnpaid.push({
        label: isLast ? "Final Payment" : `Progress Stage ${stageNum}`,
        percentage: pct,
        description: "",
      });
    }
    onChange([...preserved, ...nextUnpaid]);
  }

  return (
    <div className="space-y-3">
      {/* Quick Presets (if no paid stages) OR Split Remaining % helper (if paid stages are locked) */}
      {!hasLocked ? (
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
      ) : (
        remainingPct > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] font-medium text-slate-500">
              Split remaining <strong>{remainingPct}%</strong>:
            </span>
            {[1, 2, 3].map((cnt) => (
              <button
                key={cnt}
                type="button"
                onClick={() => splitRemaining(cnt)}
                className="rounded-lg border border-[#E2E6EF] bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:border-violet-300 hover:bg-violet-50 hover:text-[#6D4AE8]"
              >
                {cnt === 1 ? `1 Stage (${remainingPct}%)` : `${cnt} Stages`}
              </button>
            ))}
          </div>
        )
      )}

      {/* Spacious responsive stage rows */}
      <div className="space-y-2.5">
        {stages.map((stage, idx) => {
          const isLocked = locked.has(idx);
          return (
            <div
              key={idx}
              className={`space-y-2 rounded-xl border p-2.5 ${
                isLocked ? "border-emerald-200/80 bg-emerald-50/40" : "border-[#ECEFF5] bg-[#FAFBFD]"
              }`}
            >
              <div className="flex items-center gap-2">
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-semibold ring-1 ${
                    isLocked
                      ? "bg-emerald-100 text-emerald-700 ring-emerald-200"
                      : "bg-white text-slate-500 ring-slate-200"
                  }`}
                >
                  {idx + 1}
                </span>
                <Input
                  aria-label={`Stage ${idx + 1} name`}
                  value={stage.label}
                  disabled={isLocked}
                  onChange={(e) => updateStage(idx, { label: e.target.value })}
                  placeholder={`Stage ${idx + 1} name`}
                  className="h-8 flex-1 rounded-lg bg-white text-xs disabled:bg-emerald-50/50 disabled:text-slate-700 disabled:opacity-90"
                />
                {isLocked ? (
                  <span
                    title="Already paid — void its receipt to unlock"
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-emerald-100 px-2 text-[11px] font-semibold text-emerald-800"
                  >
                    <Lock className="h-3 w-3" aria-hidden />
                    Paid
                  </span>
                ) : (
                  <button
                    type="button"
                    aria-label={`Remove stage ${idx + 1}`}
                    disabled={stages.length <= 1}
                    onClick={() => removeStage(idx)}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 pl-8">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-medium text-slate-500">Share:</span>
                  <div className="relative w-24">
                    <input
                      aria-label={`Stage ${idx + 1} percentage`}
                      type="text"
                      inputMode="decimal"
                      disabled={isLocked}
                      value={stage.percentage === 0 ? "" : String(stage.percentage)}
                      onChange={(e) => handlePercentChange(idx, e.target.value)}
                      placeholder="0"
                      className="h-8 w-full rounded-lg border border-[#DCE1EC] bg-white pl-2.5 pr-7 text-right font-mono text-xs font-semibold text-slate-900 outline-none focus:border-[#7C5CFA] focus:ring-2 focus:ring-violet-100 disabled:cursor-not-allowed disabled:border-emerald-200 disabled:bg-emerald-50/60 disabled:text-emerald-900"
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
          );
        })}
      </div>

      {/* Add Stage + Live 100% Validation Pill */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={stages.length >= 12 || (hasLocked && remainingPct <= 0)}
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

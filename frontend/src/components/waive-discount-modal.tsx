"use client";

import { useEffect, useState } from "react";
import { Loader2, Percent, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, getErrorMessage } from "@/lib/api";
import { formatLKR } from "@/lib/formatters";
import { fromCents, toCents } from "@/lib/money";
import type { Invoice } from "@/types/models";

const QUICK_REASONS = [
  "Final settlement discount agreed with customer",
  "Customer loyalty / goodwill discount",
  "Final balance rounding waive-off",
];

interface WaiveDiscountModalProps {
  invoice: Invoice | null;
  onClose: () => void;
  onApplied: (updated: Invoice) => void;
}

export function WaiveDiscountModal({ invoice, onClose, onApplied }: WaiveDiscountModalProps) {
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (invoice) {
      setAmount(invoice.outstanding);
      setReason("");
      setError(null);
    }
  }, [invoice]);

  if (!invoice) return null;

  const outCents = toCents(invoice.outstanding) ?? BigInt(0);
  const amtCents = toCents(amount);
  const newOutstandingCents = amtCents !== null && amtCents > BigInt(0) && amtCents <= outCents ? outCents - amtCents : null;
  const willSettle = newOutstandingCents !== null && newOutstandingCents === BigInt(0);
  const existingDiscountCents = toCents(invoice.discount_amount) ?? BigInt(0);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!invoice) return;
    setError(null);

    if (amtCents === null || amtCents <= BigInt(0)) {
      setError("Enter a valid discount amount greater than Rs. 0.00.");
      return;
    }
    if (amtCents > outCents) {
      setError(`Discount cannot exceed outstanding balance (${formatLKR(invoice.outstanding)}).`);
      return;
    }
    if (reason.trim().length < 5) {
      setError("Please enter a reason (at least 5 characters) for the audit log.");
      return;
    }

    setSaving(true);
    try {
      const res = await api.post<{ data: Invoice }>(`/invoices/${invoice.id}/discount`, {
        amount: amount.trim(),
        discount_reason: reason.trim(),
      });
      onApplied(res.data.data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="waive-discount-title"
    >
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <Percent className="h-4 w-4" aria-hidden />
            </span>
            <div>
              <h2 id="waive-discount-title" className="text-base font-semibold text-slate-900">
                Settlement Discount / Waive Off
              </h2>
              <p className="font-mono text-xs text-slate-500">{invoice.invoice_number}</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Invoice Balance Summary */}
        <div className="mt-4 space-y-1.5 rounded-xl bg-[#F8F9FC] p-3.5 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-500">Original Invoice Total</span>
            <span className="font-mono font-medium tabular-nums text-slate-800">{formatLKR(invoice.total_amount)}</span>
          </div>
          {existingDiscountCents > BigInt(0) && (
            <div className="flex justify-between">
              <span className="text-slate-500">Previously Waived</span>
              <span className="font-mono font-medium tabular-nums text-amber-700">
                − {formatLKR(invoice.discount_amount)}
              </span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-slate-500">Paid (Actual Cash)</span>
            <span className="font-mono font-medium tabular-nums text-emerald-700">{formatLKR(invoice.paid_amount)}</span>
          </div>
          <div className="flex justify-between border-t border-slate-200 pt-1.5 font-semibold">
            <span className="text-slate-700">Current Outstanding</span>
            <span className="font-mono tabular-nums text-amber-600">{formatLKR(invoice.outstanding)}</span>
          </div>
        </div>

        {error && (
          <div role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="waive-amount">Discount / Waive-Off Amount (Rs.)</Label>
              <button
                type="button"
                onClick={() => setAmount(invoice.outstanding)}
                className="text-[11px] font-semibold text-[#7C5CFA] hover:underline"
              >
                Full Balance ({formatLKR(invoice.outstanding)})
              </button>
            </div>
            <Input
              id="waive-amount"
              type="text"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="font-mono text-base"
              required
            />
            {newOutstandingCents !== null && (
              <p className={`text-xs font-medium ${willSettle ? "text-emerald-700" : "text-slate-600"}`}>
                {willSettle
                  ? "New Balance: Rs. 0.00 — Invoice will be marked Paid."
                  : `Remaining balance after discount: ${formatLKR(fromCents(newOutstandingCents))}`}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="waive-reason">Mandatory Reason (Recorded in Audit Log) *</Label>
            <div className="flex flex-wrap gap-1.5 pb-1">
              {QUICK_REASONS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setReason(chip)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-600 transition-colors hover:border-violet-300 hover:bg-violet-50 hover:text-[#6D4AE8]"
                >
                  {chip}
                </button>
              ))}
            </div>
            <Textarea
              id="waive-reason"
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Final settlement discount agreed with customer…"
              required
            />
          </div>

          <p className="text-[11px] leading-relaxed text-slate-500">
            Original invoice total stays locked and actual cash collected is unchanged. Net Profit &amp; Pending Receivables
            will recalculate automatically.
          </p>

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={saving || reason.trim().length < 5}
              className="bg-amber-600 text-white hover:bg-amber-700"
            >
              {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden />}
              Apply Waive-Off
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

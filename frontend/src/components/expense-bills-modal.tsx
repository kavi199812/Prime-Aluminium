"use client";

import { useEffect, useState } from "react";
import {
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Loader2,
  Paperclip,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatFileSize, MAX_BILLS_PER_EXPENSE, validateBillFile } from "@/components/bill-upload-box";
import { api, getErrorMessage } from "@/lib/api";
import { formatDate, formatLKR } from "@/lib/formatters";
import type { Expense, ExpenseAttachment } from "@/types/models";

interface ExpenseBillsModalProps {
  expense: Expense | null;
  onClose: () => void;
  onExpenseUpdated: (updated: Expense) => void;
}

export function ExpenseBillsModal({ expense, onClose, onExpenseUpdated }: ExpenseBillsModalProps) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [blobMime, setBlobMime] = useState<string>("");
  const [loadingFile, setLoadingFile] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const attachments: ExpenseAttachment[] = expense?.attachments ?? [];
  const activeAttachment = attachments.find((a) => a.id === selectedId) ?? attachments[0] ?? null;
  const activeAttachmentId = activeAttachment?.id ?? null;
  const activeAttachmentMime = activeAttachment?.mime_type ?? "";
  const expenseId = expense?.id ?? null;

  // Keep selectedId aligned with available attachments
  useEffect(() => {
    if (!expense) {
      setSelectedId(null);
      return;
    }
    const list = expense.attachments ?? [];
    if (list.length === 0) {
      setSelectedId(null);
    } else if (!list.some((a) => a.id === selectedId)) {
      setSelectedId(list[0]!.id);
    }
  }, [expense, selectedId]);

  // Fetch the active attachment via authenticated Axios (Sanctum cookies + Origin header always included)
  useEffect(() => {
    if (!expenseId || !activeAttachmentId) {
      setBlobUrl(null);
      setBlobMime("");
      return;
    }

    let cancelled = false;
    let createdUrl: string | null = null;
    setLoadingFile(true);
    setError(null);

    api
      .get<Blob>(`/expenses/${expenseId}/attachments/${activeAttachmentId}`, {
        responseType: "blob",
      })
      .then((res) => {
        if (cancelled) return;
        const mime = res.data.type || activeAttachmentMime || "application/octet-stream";
        createdUrl = URL.createObjectURL(res.data);
        setBlobMime(mime);
        setBlobUrl(createdUrl);
      })
      .catch((err) => {
        if (!cancelled) {
          setBlobUrl(null);
          setError(getErrorMessage(err));
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingFile(false);
      });

    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [expenseId, activeAttachmentId, activeAttachmentMime]);

  if (!expense) return null;

  const isVoid = expense.status === "void";
  const isPdf =
    blobMime === "application/pdf" ||
    activeAttachment?.mime_type === "application/pdf" ||
    (activeAttachment?.name.toLowerCase().endsWith(".pdf") ?? false);

  async function handleAddMore(e: React.ChangeEvent<HTMLInputElement>) {
    if (!expense) return;
    const picked = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (picked.length === 0) return;

    for (const f of picked) {
      const err = validateBillFile(f);
      if (err) {
        setError(err);
        return;
      }
    }

    if (attachments.length + picked.length > MAX_BILLS_PER_EXPENSE) {
      setError(`Maximum ${MAX_BILLS_PER_EXPENSE} bills allowed per expense.`);
      return;
    }

    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      picked.forEach((f) => formData.append("attachments[]", f));
      const res = await api.post<{ data: Expense }>(`/expenses/${expense.id}/attachments`, formData);
      const updated = res.data.data;
      onExpenseUpdated(updated);
      const newest = updated.attachments?.[updated.attachments.length - 1];
      if (newest) setSelectedId(newest.id);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(att: ExpenseAttachment) {
    if (!expense) return;
    if (!window.confirm(`Remove attached bill "${att.name}"?`)) return;

    setDeletingId(att.id);
    setError(null);
    try {
      const res = await api.delete<{ data: Expense }>(`/expenses/${expense.id}/attachments/${att.id}`);
      onExpenseUpdated(res.data.data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 backdrop-blur-[1px] sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bills-viewer-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="min-w-0">
            <h2 id="bills-viewer-title" className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Paperclip className="h-4 w-4 text-[#7C5CFA]" aria-hidden />
              Supplier Bills ({attachments.length})
            </h2>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {expense.vendor_or_worker || "Expense"} · {formatDate(expense.expense_date)} ·{" "}
              <strong className="font-mono text-slate-800">{formatLKR(expense.amount)}</strong>
              {expense.bill_no ? ` · Bill #${expense.bill_no}` : ""}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {!isVoid && attachments.length < MAX_BILLS_PER_EXPENSE && (
              <label className="inline-flex h-8 cursor-pointer items-center rounded-xl bg-[#7C5CFA] px-3 text-xs font-semibold text-white hover:bg-[#6D4AE8]">
                {uploading ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden />
                ) : (
                  <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                )}
                Add More Bills
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  disabled={uploading}
                  onChange={(e) => void handleAddMore(e)}
                  className="sr-only"
                />
              </label>
            )}
            <button
              type="button"
              aria-label="Close viewer"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Multi-Attachment Pill Switcher */}
        {attachments.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto border-b border-slate-100 bg-[#F8F9FC] px-5 py-2.5">
            {attachments.map((att, idx) => {
              const selected = activeAttachment?.id === att.id;
              const attPdf = att.mime_type === "application/pdf" || att.name.toLowerCase().endsWith(".pdf");
              return (
                <button
                  key={att.id}
                  type="button"
                  onClick={() => setSelectedId(att.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-all ${
                    selected
                      ? "border-[#7C5CFA] bg-[#7C5CFA] text-white shadow-xs"
                      : "border-slate-200 bg-white text-slate-700 hover:border-violet-300"
                  }`}
                >
                  {attPdf ? (
                    <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  ) : (
                    <ImageIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  )}
                  <span className="max-w-[160px] truncate">
                    {idx + 1}. {att.name}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {error && (
          <div role="alert" className="mx-5 mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        {/* Active File Preview Canvas */}
        <div className="flex-1 overflow-auto bg-slate-100/80 p-4">
          {attachments.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center gap-2 text-center text-slate-500">
              <Paperclip className="h-8 w-8 text-slate-300" aria-hidden />
              <p className="text-sm font-medium text-slate-700">No supplier bills attached yet</p>
              {!isVoid && (
                <p className="text-xs text-slate-500">Click &ldquo;Add More Bills&rdquo; above to upload photos or PDFs.</p>
              )}
            </div>
          ) : loadingFile ? (
            <div className="flex h-[55vh] items-center justify-center text-sm text-slate-500">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#7C5CFA]" aria-hidden />
              Loading bill preview…
            </div>
          ) : blobUrl ? (
            isPdf ? (
              <iframe
                src={blobUrl}
                title={activeAttachment?.name ?? "Supplier Bill PDF"}
                className="h-[60vh] w-full rounded-xl border border-slate-200 bg-white shadow-xs"
              />
            ) : (
              <div className="flex min-h-[45vh] items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={blobUrl}
                  alt={activeAttachment?.name ?? "Supplier Bill"}
                  className="max-h-[62vh] max-w-full rounded-xl border border-slate-200 bg-white object-contain shadow-sm"
                />
              </div>
            )
          ) : null}
        </div>

        {/* Bottom Actions for Active Attachment */}
        {activeAttachment && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-5 py-3">
            <div className="min-w-0 text-xs text-slate-500">
              <span className="font-medium text-slate-800">{activeAttachment.name}</span>
              {activeAttachment.size_bytes > 0 && ` · ${formatFileSize(activeAttachment.size_bytes)}`}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {blobUrl && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 rounded-xl text-xs"
                    onClick={() => window.open(blobUrl, "_blank", "noopener")}
                  >
                    <ExternalLink className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                    Open in New Tab
                  </Button>
                  <a href={blobUrl} download={activeAttachment.name}>
                    <Button type="button" size="sm" variant="outline" className="h-8 rounded-xl text-xs">
                      <Download className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                      Download
                    </Button>
                  </a>
                </>
              )}
              {!isVoid && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={deletingId === activeAttachment.id}
                  onClick={() => void handleDelete(activeAttachment)}
                  className="h-8 rounded-xl border-rose-200 text-xs text-rose-700 hover:bg-rose-50"
                >
                  {deletingId === activeAttachment.id ? (
                    <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" aria-hidden />
                  ) : (
                    <Trash2 className="mr-1 h-3.5 w-3.5" aria-hidden />
                  )}
                  Remove
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

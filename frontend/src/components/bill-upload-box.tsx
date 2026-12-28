"use client";

import { useEffect, useId, useMemo, useRef } from "react";
import { FileText, Image as ImageIcon, Paperclip, Plus, Upload, X } from "lucide-react";

const ALLOWED_TYPES = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_BILLS_PER_EXPENSE = 10;

export function validateBillFile(file: File): string | null {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const okExt = ["pdf", "jpg", "jpeg", "png", "webp"].includes(ext);
  if (!ALLOWED_TYPES.has(file.type) && !okExt) {
    return `"${file.name}": Only PDF, JPG, PNG, or WEBP files are allowed.`;
  }
  if (file.size > MAX_BYTES) {
    return `"${file.name}": File is too large (max 5 MB per file).`;
  }
  return null;
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface BillUploadBoxProps {
  files: File[];
  onChange: (files: File[]) => void;
  onError?: (msg: string) => void;
  compact?: boolean;
  maxFiles?: number;
}

export function BillUploadBox({
  files,
  onChange,
  onError,
  compact = false,
  maxFiles = MAX_BILLS_PER_EXPENSE,
}: BillUploadBoxProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);

  const previews = useMemo(
    () =>
      files.map((f) => ({
        file: f,
        url: f.type.startsWith("image/") ? URL.createObjectURL(f) : null,
      })),
    [files],
  );

  useEffect(() => {
    return () => {
      previews.forEach((p) => {
        if (p.url) URL.revokeObjectURL(p.url);
      });
    };
  }, [previews]);

  function handleSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []);
    if (inputRef.current) inputRef.current.value = "";
    if (picked.length === 0) return;

    const valid: File[] = [];
    for (const f of picked) {
      const err = validateBillFile(f);
      if (err) {
        onError?.(err);
        return;
      }
      valid.push(f);
    }

    if (files.length + valid.length > maxFiles) {
      onError?.(`You can attach up to ${maxFiles} bills per expense.`);
      return;
    }

    onChange([...files, ...valid]);
  }

  function removeAt(idx: number) {
    onChange(files.filter((_, i) => i !== idx));
  }

  return (
    <div className="space-y-2">
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,application/pdf"
        onChange={handleSelect}
        className="sr-only"
      />

      {previews.length > 0 && (
        <div className="space-y-1.5">
          {previews.map(({ file, url }, idx) => {
            const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
            return (
              <div
                key={`${file.name}-${file.size}-${idx}`}
                className="flex items-center justify-between gap-2.5 rounded-xl border border-violet-200 bg-violet-50/50 px-2.5 py-1.5"
              >
                <div className="flex min-w-0 items-center gap-2">
                  {url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={url}
                      alt={file.name}
                      className="h-8 w-8 shrink-0 rounded-lg border border-slate-200 object-cover"
                    />
                  ) : (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[#6D4AE8] shadow-xs">
                      {isPdf ? <FileText className="h-4 w-4" aria-hidden /> : <ImageIcon className="h-4 w-4" aria-hidden />}
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-800">{file.name}</p>
                    <p className="text-[10.5px] text-slate-500">{formatFileSize(file.size)}</p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${file.name}`}
                  onClick={() => removeAt(idx)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-rose-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {files.length < maxFiles && (
        <label
          htmlFor={inputId}
          className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 text-xs text-slate-600 transition-colors hover:border-[#7C5CFA] hover:bg-violet-50/40 hover:text-[#6D4AE8] ${
            compact ? "px-3 py-2" : "px-4 py-2.5"
          }`}
        >
          {files.length > 0 ? (
            <>
              <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span className="font-medium">Add more bills ({files.length}/{maxFiles})</span>
            </>
          ) : compact ? (
            <>
              <Paperclip className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span className="font-medium">Attach Bills (Multiple Photos / PDFs)</span>
            </>
          ) : (
            <>
              <Upload className="h-4 w-4 shrink-0" aria-hidden />
              <span>
                <strong className="font-semibold">Upload Supplier Bills / Invoices</strong>{" "}
                <span className="text-slate-400">(Multiple Photos or PDFs, max 5 MB each)</span>
              </span>
            </>
          )}
        </label>
      )}
    </div>
  );
}

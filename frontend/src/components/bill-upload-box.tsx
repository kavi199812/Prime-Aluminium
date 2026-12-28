"use client";

import { useEffect, useId, useMemo, useRef } from "react";
import { FileText, Image as ImageIcon, Paperclip, Upload, X } from "lucide-react";

const ALLOWED_TYPES = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

export function validateBillFile(file: File): string | null {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const okExt = ["pdf", "jpg", "jpeg", "png", "webp"].includes(ext);
  if (!ALLOWED_TYPES.has(file.type) && !okExt) {
    return "Only PDF, JPG, PNG, or WEBP files are allowed.";
  }
  if (file.size > MAX_BYTES) {
    return "File is too large. Maximum allowed size is 5 MB.";
  }
  return null;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface BillUploadBoxProps {
  file: File | null;
  onChange: (file: File | null) => void;
  onError?: (msg: string) => void;
  compact?: boolean;
}

export function BillUploadBox({ file, onChange, onError, compact = false }: BillUploadBoxProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);

  const previewUrl = useMemo(() => {
    if (!file || !file.type.startsWith("image/")) return null;
    return URL.createObjectURL(file);
  }, [file]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function handleSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0] ?? null;
    if (!picked) return;
    const err = validateBillFile(picked);
    if (err) {
      onError?.(err);
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    onChange(picked);
  }

  function handleClear() {
    onChange(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  const isPdf = file ? file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf") : false;

  return (
    <div>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        onChange={handleSelect}
        className="sr-only"
      />

      {file ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-violet-200 bg-violet-50/50 px-3 py-2">
          <div className="flex min-w-0 items-center gap-2.5">
            {previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewUrl}
                alt="Bill preview"
                className="h-9 w-9 shrink-0 rounded-lg border border-slate-200 object-cover"
              />
            ) : (
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-[#6D4AE8] shadow-xs">
                {isPdf ? <FileText className="h-4 w-4" aria-hidden /> : <ImageIcon className="h-4 w-4" aria-hidden />}
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-800">{file.name}</p>
              <p className="text-[11px] text-slate-500">{formatSize(file.size)} · Ready to upload</p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Remove attached bill"
            onClick={handleClear}
            className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-rose-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <label
          htmlFor={inputId}
          className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 text-xs text-slate-600 transition-colors hover:border-[#7C5CFA] hover:bg-violet-50/40 hover:text-[#6D4AE8] ${
            compact ? "px-3 py-2" : "px-4 py-3"
          }`}
        >
          {compact ? (
            <>
              <Paperclip className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span className="font-medium">Attach Supplier Bill (Photo / PDF, max 5 MB)</span>
            </>
          ) : (
            <>
              <Upload className="h-4 w-4 shrink-0" aria-hidden />
              <span>
                <strong className="font-semibold">Upload Supplier Bill / Invoice</strong>{" "}
                <span className="text-slate-400">(Photo or PDF, max 5 MB)</span>
              </span>
            </>
          )}
        </label>
      )}
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, Loader2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, getErrorMessage } from "@/lib/api";

const A4_PX_WIDTH = 794; // 210mm at 96dpi

interface A4PreviewStageProps {
  backHref: string;
  backLabel: string;
  documentNumber: string;
  pdfApiPath?: string;
  children: React.ReactNode;
}

/**
 * Renders an exact 210mm A4 sheet scaled cleanly to fit narrow mobile viewports on screen.
 * Both "Download PDF" and "Print PDF" use the real server-generated DomPDF A4 file so every
 * page has exact pinned headers/footers and zero browser URL watermarks on iOS, Android & Desktop.
 */
export function A4PreviewStage({
  backHref,
  backLabel,
  documentNumber,
  pdfApiPath,
  children,
}: A4PreviewStageProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);
  const [scaledHeight, setScaledHeight] = useState<number | undefined>(undefined);
  const [busyAction, setBusyAction] = useState<"download" | "print" | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);

  useEffect(() => {
    const updateLayout = () => {
      const host = hostRef.current;
      const sheet = sheetRef.current;
      if (!host || !sheet) return;
      const availWidth = host.clientWidth;
      const nextScale = availWidth > 0 && availWidth < A4_PX_WIDTH ? availWidth / A4_PX_WIDTH : 1;
      setScale(nextScale);
      const rawHeight = sheet.scrollHeight;
      setScaledHeight(nextScale < 1 && rawHeight > 0 ? Math.ceil(rawHeight * nextScale) : undefined);
    };

    updateLayout();
    const ro = new ResizeObserver(updateLayout);
    if (hostRef.current) ro.observe(hostRef.current);
    if (sheetRef.current) ro.observe(sheetRef.current);
    window.addEventListener("resize", updateLayout);

    return () => {
      ro.disconnect();
      window.removeEventListener("resize", updateLayout);
    };
  }, []);

  async function handlePdfAction(action: "download" | "print") {
    if (!pdfApiPath) {
      window.print();
      return;
    }
    if (busyAction) return;

    // Open a tab synchronously on user gesture so iOS Safari never blocks the PDF viewer tab.
    let previewWin: Window | null = null;
    if (action === "print") {
      previewWin = window.open("", "_blank");
      if (previewWin) {
        previewWin.document.write(
          `<!doctype html><title>${documentNumber}.pdf</title><body style="margin:0;display:flex;align-items:center;justify-content:center;height:100vh;font-family:system-ui,sans-serif;color:#334155;background:#f1f5f9;">Preparing official PDF (${documentNumber})…</body>`,
        );
      }
    }

    setBusyAction(action);
    setPdfError(null);
    try {
      const res = await api.get<Blob>(pdfApiPath, { responseType: "blob" });
      const blob = new Blob([res.data], { type: "application/pdf" });
      const blobUrl = URL.createObjectURL(blob);

      if (action === "print" && previewWin) {
        previewWin.location.href = blobUrl;
      } else {
        const link = document.createElement("a");
        link.href = blobUrl;
        link.download = `${documentNumber}.pdf`;
        document.body.appendChild(link);
        link.click();
        link.remove();
      }

      setTimeout(() => URL.revokeObjectURL(blobUrl), 120_000);
    } catch (err) {
      if (previewWin) previewWin.close();
      setPdfError(getErrorMessage(err));
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <div className="min-h-screen bg-slate-200 pb-12 print:min-h-0 print:bg-white print:pb-0">
      {/* Screen-only responsive toolbar (clean on iPhone & Desktop) */}
      <div className="no-print sticky top-0 z-30 border-b border-slate-300 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[210mm] items-center justify-between gap-2 px-3 py-2.5 sm:px-4 sm:py-3">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Link href={backHref} className="shrink-0">
              <Button variant="outline" size="sm" className="h-8 px-2.5 text-xs sm:h-9 sm:px-3 sm:text-sm">
                <ArrowLeft className="h-4 w-4 sm:mr-1.5" aria-hidden />
                <span className="hidden sm:inline">{backLabel}</span>
                <span className="ml-1 sm:hidden">Back</span>
              </Button>
            </Link>
            <span className="truncate whitespace-nowrap font-mono text-xs font-semibold text-slate-800 sm:text-sm">
              {documentNumber}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Button
              size="sm"
              disabled={busyAction !== null}
              onClick={() => void handlePdfAction("download")}
              className="h-8 bg-[#231F20] px-3 text-xs text-white hover:bg-black sm:h-9 sm:px-3.5 sm:text-sm"
            >
              {busyAction === "download" ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin text-[#F2C900] sm:h-4 sm:w-4" aria-hidden />
              ) : (
                <Download className="mr-1.5 h-3.5 w-3.5 text-[#F2C900] sm:h-4 sm:w-4" aria-hidden />
              )}
              <span>Download PDF</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busyAction !== null}
              onClick={() => void handlePdfAction("print")}
              title="Open Official PDF to Print / Share"
              className="h-8 px-2.5 text-xs sm:h-9 sm:px-3 sm:text-sm"
            >
              {busyAction === "print" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin sm:mr-1.5 sm:h-4 sm:w-4" aria-hidden />
              ) : (
                <Printer className="h-3.5 w-3.5 sm:mr-1.5 sm:h-4 sm:w-4" aria-hidden />
              )}
              <span className="hidden sm:inline">Print PDF</span>
            </Button>
          </div>
        </div>
        {pdfError && (
          <div className="mx-auto max-w-[210mm] px-3 pb-2 sm:px-4">
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-700">
              {pdfError}
            </p>
          </div>
        )}
      </div>

      {/* Auto-scaling A4 preview stage (scales smoothly on mobile) */}
      <div ref={hostRef} className="mx-auto w-full max-w-[210mm] px-3 pt-4 sm:px-0 sm:pt-6 print:max-w-none print:p-0">
        <div
          className="a4-scale-wrap relative mx-auto"
          style={{
            width: scale < 1 ? `${Math.round(A4_PX_WIDTH * scale)}px` : undefined,
            height: scaledHeight !== undefined ? `${scaledHeight}px` : undefined,
          }}
        >
          <div
            ref={sheetRef}
            className="a4-scale-inner origin-top-left"
            style={
              scale < 1
                ? {
                    width: `${A4_PX_WIDTH}px`,
                    transform: `scale(${scale})`,
                  }
                : undefined
            }
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, Loader2, RefreshCw } from "lucide-react";

interface ImageUploadStatusProps {
  busy?: boolean;
  progressText?: string | null;
  progressPct?: number;
  optimizedSizeBytes?: number | null;
  optimizedFormat?: string | null;
  errorText?: string | null;
  onRetry?: () => void;
}

export default function ImageUploadStatus({
  busy = false,
  progressText = null,
  progressPct = 0,
  optimizedSizeBytes = null,
  optimizedFormat = null,
  errorText = null,
  onRetry,
}: ImageUploadStatusProps) {
  if (!busy && !errorText && !optimizedSizeBytes) return null;

  return (
    <div className="mt-1.5 space-y-1">
      {busy && (
        <div className="rounded-xl border border-[#CBE0C4] bg-[#F1F8E9] px-2.5 py-1.5 text-[11px] font-bold text-[#1B5E20] dark:border-[#2E7D32]/50 dark:bg-[#102016] dark:text-[#A5D6A7]">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
              <span>{progressText || "Optimizing & uploading..."}</span>
            </span>
            {progressPct > 0 && <span>{Math.min(100, Math.round(progressPct))}%</span>}
          </div>
          {progressPct > 0 && (
            <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[#DCE8D8] dark:bg-[#26382E]">
              <div
                className="h-full rounded-full bg-[#1B5E20] transition-all duration-200 dark:bg-[#8BC34A]"
                style={{ width: `${Math.min(100, progressPct)}%` }}
              />
            </div>
          )}
        </div>
      )}

      {!busy && !errorText && optimizedSizeBytes && optimizedSizeBytes > 0 && (
        <p className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-[#8BC34A]">
          <CheckCircle2 className="h-3 w-3 shrink-0" />
          <span>
            Optimized {optimizedFormat ? optimizedFormat.toUpperCase() : "WebP"} •{" "}
            {Math.max(1, Math.round(optimizedSizeBytes / 1024))} KB
          </span>
        </p>
      )}

      {!busy && errorText && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200">
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>{errorText}</span>
          </span>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold text-white hover:bg-rose-700"
            >
              <RefreshCw className="h-2.5 w-2.5" />
              Retry
            </button>
          )}
        </div>
      )}
    </div>
  );
}

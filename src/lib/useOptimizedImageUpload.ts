"use client";

import { useCallback, useRef, useState } from "react";
import type { ImageOptimizationCategory } from "./compressImage";
import {
  DEFAULT_MEDIA_BUCKET,
  uploadOptimizedImage,
  type UploadOptimizedImageResult,
} from "./supabaseStorage";

export interface OptimizedUploadUiState {
  busy: boolean;
  progressText: string | null;
  progressPct: number;
  optimizedSizeBytes: number | null;
  optimizedFormat: string | null;
  errorText: string | null;
}

const INITIAL_UPLOAD_STATE: OptimizedUploadUiState = {
  busy: false,
  progressText: null,
  progressPct: 0,
  optimizedSizeBytes: null,
  optimizedFormat: null,
  errorText: null,
};

interface LastAttempt {
  file: File;
  folderPath: string;
  category: ImageOptimizationCategory;
  bucketName?: string;
  oldImageUrl?: string | null;
  onSuccess?: (res: UploadOptimizedImageResult) => Promise<void> | void;
}

export function useOptimizedImageUpload(accessToken?: string | null) {
  const [state, setState] = useState<OptimizedUploadUiState>(INITIAL_UPLOAD_STATE);
  const lastAttemptRef = useRef<LastAttempt | null>(null);

  const runUpload = useCallback(
    async ({
      file,
      folderPath,
      category,
      bucketName = DEFAULT_MEDIA_BUCKET,
      oldImageUrl,
      onSuccess,
    }: LastAttempt): Promise<UploadOptimizedImageResult | null> => {
      lastAttemptRef.current = {
        file,
        folderPath,
        category,
        bucketName,
        oldImageUrl,
        onSuccess,
      };
      setState({
        busy: true,
        progressText: "Starting upload...",
        progressPct: 5,
        optimizedSizeBytes: null,
        optimizedFormat: null,
        errorText: null,
      });

      try {
        const result = await uploadOptimizedImage({
          file,
          bucketName,
          folderPath,
          category,
          oldImageUrl,
          accessToken,
          onProgress: (ev) => {
            setState((prev) => ({
              ...prev,
              busy: ev.stage !== "done",
              progressText: ev.message,
              progressPct: ev.progress,
            }));
          },
        });

        await onSuccess?.(result);
        setState({
          busy: false,
          progressText: null,
          progressPct: 100,
          optimizedSizeBytes: result.sizeBytes,
          optimizedFormat: result.contentType === "image/webp" ? "WebP" : "JPEG",
          errorText: null,
        });
        return result;
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Image upload failed. Please try again.";
        setState({
          busy: false,
          progressText: null,
          progressPct: 0,
          optimizedSizeBytes: null,
          optimizedFormat: null,
          errorText: message,
        });
        return null;
      }
    },
    [accessToken]
  );

  const retryLast = useCallback(async () => {
    if (!lastAttemptRef.current) return null;
    return runUpload(lastAttemptRef.current);
  }, [runUpload]);

  const clearStatus = useCallback(() => {
    setState(INITIAL_UPLOAD_STATE);
  }, []);

  return { state, runUpload, retryLast, clearStatus };
}

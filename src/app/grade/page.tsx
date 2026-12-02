"use client";

import React, { useRef, useState } from "react";
import {
  Award,
  Upload,
  Share2,
  Sparkles,
  Copy,
  Check,
  ShieldCheck,
  X,
  AlertTriangle,
  Loader2,
  Camera,
} from "lucide-react";
import PageHeader from "@/components/PageHeader";
import SafePhoto from "@/components/SafePhoto";
import { GRADE_PRODUCE_OPTIONS } from "@/data/crops";
import {
  fileToResizedBase64,
  gradeProduceWithGemini,
  QualityGradingResult,
} from "@/lib/cropScanner";
import { useKisan } from "@/context/KisanContext";

interface PhotoSlot {
  imageBase64: string;
  mimeType: string;
  previewUrl: string;
}

export default function GradePage() {
  const {
    location,
    farmerName,
    accessToken,
    addCertificate,
    certificates,
    t,
    language,
  } = useKisan();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedProduce, setSelectedProduce] = useState(GRADE_PRODUCE_OPTIONS[0]);
  const [photos, setPhotos] = useState<PhotoSlot[]>([]);
  const [grading, setGrading] = useState(false);
  const [gradeError, setGradeError] = useState<string | null>(null);
  const [result, setResult] = useState<QualityGradingResult | null>(null);
  const [copied, setCopied] = useState(false);

  const getProduceName = (opt: (typeof GRADE_PRODUCE_OPTIONS)[number]) =>
    opt.names[language as keyof typeof opt.names] || opt.names.en;

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 3 - photos.length);
    if (files.length === 0) return;
    setGradeError(null);
    setResult(null);
    try {
      const converted = await Promise.all(files.map((f) => fileToResizedBase64(f)));
      setPhotos((prev) => [...prev, ...converted].slice(0, 3));
    } catch (err) {
      setGradeError(err instanceof Error ? err.message : "Failed to load image");
    }
    e.target.value = "";
  };

  const runGrading = async () => {
    if (photos.length === 0) return;
    setGrading(true);
    setGradeError(null);
    try {
      const res = await gradeProduceWithGemini({
        images: photos.map((p) => ({
          imageBase64: p.imageBase64,
          mimeType: p.mimeType,
        })),
        crop: selectedProduce.id,
        village: location?.name || "",
        language,
        accessToken: accessToken || undefined,
      });
      setResult(res);
      if (res.certificate) {
        addCertificate(res.certificate);
      }
    } catch (err) {
      setGradeError(err instanceof Error ? err.message : "AI Grading failed");
    } finally {
      setGrading(false);
    }
  };

  const shareCertificate = async () => {
    const cert = result?.certificate;
    if (!cert) return;
    const text =
      `${t.appTitle} - ${t.digitalCert} (${cert.certificate_code})\n` +
      `${t.farmerLabel}: ${farmerName}${cert.village ? ` (${cert.village})` : ""}\n` +
      `${cert.crop}: Grade ${cert.grade} (${cert.confidence} confidence)\n` +
      `${t.sizeUniformityLabel}: ${cert.size_uniformity}\n` +
      `${t.colorUniformityLabel}: ${cert.color_uniformity}\n` +
      `${cert.reason}\n` +
      `Disclaimer: ${cert.disclaimer}`;

    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `${t.digitalCert} - Grade ${cert.grade}`,
          text,
        });
        return;
      } catch {}
    }

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  return (
    <div className="bg-transparent text-[#142815] dark:text-[#F1F5F2]">
      <PageHeader title={t.gradeTitle} subtitle={t.gradeHeroSub} />

      <div className="space-y-4 px-4 pt-4 lg:px-0">
        <div>
          <label className="text-xs font-extrabold">{t.selectProduce}:</label>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
            {GRADE_PRODUCE_OPTIONS.map((item) => {
              const active = item.id === selectedProduce.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setSelectedProduce(item);
                    setResult(null);
                  }}
                  className={`flex items-center gap-2 rounded-2xl border p-2 text-left text-xs font-bold transition ${
                    active
                      ? "border-[#1B5E20] bg-[#E8F5E9] text-[#1B5E20] dark:border-[#8BC34A] dark:bg-[#2E7D32]/25 dark:text-[#8BC34A]"
                      : "border-gray-100 bg-[#F5F7F5] text-gray-700 dark:border-[#26382E] dark:bg-[#16221B] dark:text-gray-200"
                  }`}
                >
                  <SafePhoto
                    src={item.samplePhoto}
                    alt={getProduceName(item)}
                    className="h-9 w-9 shrink-0 rounded-xl object-cover"
                  />
                  <span className="line-clamp-1">{getProduceName(item)}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Multi-photo upload (1-3 photos) */}
        <div className="rounded-[24px] border-2 border-dashed border-[#A5D6A7] bg-[#F5F7F5] p-3.5 dark:border-[#26382E] dark:bg-[#16221B]">
          {photos.length === 0 ? (
            <div className="flex h-36 flex-col items-center justify-center text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#E8F5E9] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                <Camera className="h-6 w-6" />
              </div>
              <p className="ios-card-title mt-2">{t.gradePrompt}</p>
              <p className="mt-0.5 text-xs font-normal leading-[1.4] text-gray-500">
                {t.upload1to3Hint}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {photos.map((p, idx) => (
                <div key={idx} className="relative h-24 overflow-hidden rounded-xl">
                  <img
                    src={p.previewUrl}
                    alt={`Produce ${idx + 1}`}
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setPhotos((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="absolute right-1 top-1 rounded-full bg-black/70 p-1 text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            disabled={photos.length >= 3}
            onClick={() => fileInputRef.current?.click()}
            className="ios-btn-primary mt-3 w-full bg-[#1B5E20] px-4 text-white disabled:opacity-50 dark:bg-[#2E7D32]"
          >
            <Upload className="h-4 w-4" />
            {t.choosePhoto} ({photos.length}/3)
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handleFilesSelected}
            className="hidden"
          />
        </div>

        {photos.length > 0 && (
          <button
            onClick={runGrading}
            disabled={grading}
            className="ios-btn-primary w-full bg-gradient-to-r from-[#14532D] via-[#1E6B31] to-[#2E853E] px-4 text-white shadow-card"
          >
            {grading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {grading ? t.gradingBusy : t.generateCert}
          </button>
        )}

        {gradeError && (
          <div className="flex items-center gap-2 rounded-2xl bg-rose-50 p-3 text-xs font-bold text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{gradeError}</span>
          </div>
        )}

        {/* Retake Prompt when unclear or not produce */}
        {result && (!result.grading.is_produce || !result.grading.image_clear) && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            <p className="font-extrabold">{t.retakePhotoMsg}</p>
            <p className="mt-1">{result.grading.reason}</p>
          </div>
        )}

        {/* Real AI Quality Certificate */}
        {result?.certificate && (
          <div className="overflow-hidden rounded-[24px] border-2 border-[#1B5E20] bg-white shadow-card dark:border-[#8BC34A] dark:bg-[#16221B]">
            <div className="bg-gradient-to-r from-[#1B5E20] to-[#2E7D32] px-4 py-3 text-white">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-[#A5D6A7]" />
                  <span className="text-xs font-extrabold">{t.digitalCert}</span>
                </div>
                <span className="rounded-full bg-[#8BC34A] px-3 py-0.5 text-xs font-extrabold text-[#0B120E]">
                  {t.gradeLabel} {result.certificate.grade}
                </span>
              </div>
              <p className="mt-1 text-xs leading-[1.4] text-[#DCEDC8]">
                {t.certNo}: {result.certificate.certificate_code} • {t.dateLabel}:{" "}
                {new Date(result.certificate.created_at).toLocaleDateString()}
              </p>
            </div>

            <div className="space-y-3 p-4 text-xs">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-extrabold">{result.certificate.crop}</p>
                  <p className="text-xs leading-[1.4] text-gray-500">
                    {t.farmerLabel}: {farmerName}
                    {result.certificate.village ? ` • ${result.certificate.village}` : ""}
                  </p>
                </div>
                <span className="rounded-full bg-[#E8F5E9] px-2.5 py-1 text-[11px] font-medium leading-[1.2] uppercase text-[#1B5E20] dark:bg-[#0B120E] dark:text-[#8BC34A]">
                  {result.certificate.confidence} {t.confidenceLabel}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-[#F5F7F5] p-2.5 dark:bg-[#0B120E]">
                  <p className="text-xs leading-[1.4] font-bold text-gray-500">
                    {t.sizeUniformityLabel}
                  </p>
                  <p className="mt-0.5 font-extrabold">
                    {result.certificate.size_uniformity}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F5F7F5] p-2.5 dark:bg-[#0B120E]">
                  <p className="text-xs leading-[1.4] font-bold text-gray-500">
                    {t.colorUniformityLabel}
                  </p>
                  <p className="mt-0.5 font-extrabold">
                    {result.certificate.color_uniformity}
                  </p>
                </div>
              </div>

              {result.certificate.defects?.length > 0 && (
                <div className="rounded-xl bg-[#F5F7F5] p-2.5 dark:bg-[#0B120E]">
                  <p className="text-xs leading-[1.4] font-bold text-gray-500">{t.defectsLabel}</p>
                  <ul className="mt-1 list-disc pl-4">
                    {result.certificate.defects.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                </div>
              )}

              <p className="rounded-xl bg-[#E8F5E9] p-3 font-semibold text-[#142815] dark:bg-[#0B120E] dark:text-gray-200">
                {result.certificate.reason}
              </p>

              <p className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs leading-[1.4] font-bold text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
                ⚠️ {result.certificate.disclaimer}
              </p>

              <p className="text-xs leading-[1.4] text-gray-400">
                {t.sourceLabel}: {result.source} • {t.updatedLabel}:{" "}
                {new Date(result.updated_at).toLocaleString()}
              </p>

              <button
                onClick={shareCertificate}
                className="flex w-full items-center justify-center gap-2 rounded-[12px] bg-[#1B5E20] py-3 text-[15px] sm:text-base font-semibold text-white dark:bg-[#2E7D32] min-h-[48px] leading-[1.2]"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4" />
                    {t.copiedCert}
                  </>
                ) : (
                  <>
                    <Share2 className="h-4 w-4" />
                    <Copy className="h-3.5 w-3.5" />
                    {t.shareCert}
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {certificates.length > 0 && (
          <div className="pt-1">
            <h3 className="ios-card-title">{t.savedCerts}</h3>
            <div className="mt-2 space-y-2">
              {certificates.slice(0, 5).map((c) => (
                <div
                  key={c.certificate_code}
                  className="flex items-center justify-between rounded-2xl border border-gray-100 bg-[#F5F7F5] px-3.5 py-2.5 dark:border-[#26382E] dark:bg-[#16221B]"
                >
                  <div>
                    <p className="text-xs font-bold">{c.crop}</p>
                    <p className="text-xs leading-[1.4] text-gray-500">
                      {c.certificate_code} • {new Date(c.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <span className="rounded-full bg-[#E8F5E9] px-2.5 py-1 text-xs font-extrabold text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                    Grade {c.grade}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

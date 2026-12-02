"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Camera,
  Upload,
  Sparkles,
  ShieldCheck,
  AlertTriangle,
  Leaf,
  FlaskConical,
  Clock,
  RotateCcw,
  ScanLine,
  Sprout,
  BookOpen,
  HelpCircle,
  Droplets,
  ShieldAlert,
  MessageCircle,
  WifiOff,
  RefreshCw,
  Check,
  X,
  Plus,
  Info,
  MapPin,
  Store,
  TrendingUp,
  Navigation,
  Loader2,
} from "lucide-react";
import SafePhoto from "@/components/SafePhoto";
import MedicineAndShopsSection from "@/components/MedicineAndShopsSection";
import { scanLeaf } from "@/utils/smartLeafAnalyzer";
import { CROP_CHIP_LIST, CROP_PROFILES } from "@/data/cropDiseaseDB";
import { useKisan } from "@/context/KisanContext";

export default function DiseaseScanner() {
  const { addScanRecord, scanHistory, t, language, location } = useKisan();
  const fileInputRef = useRef(null);
  const videoRef = useRef(null);
  const imgRefs = useRef([null, null, null]);

  // Up to 3 photos: [wholeLeaf, spotCloseup, underside]
  const [photos, setPhotos] = useState([null, null, null]);
  const [activeSlot, setActiveSlot] = useState(0);
  const [cropCategoryFilter, setCropCategoryFilter] = useState("all");
  const [selectedCrop, setSelectedCrop] = useState("auto");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState(null);

  // Crop confirmation & mismatch states
  const [cropConfirmed, setCropConfirmed] = useState(false);
  const [pickingCorrectionCrop, setPickingCorrectionCrop] = useState(false);
  const [mismatchDismissed, setMismatchDismissed] = useState(false);

  // Ripeness / Bazaar Peth + Saved Scan History states
  const [nearbyBazaars, setNearbyBazaars] = useState({ localMarkets: [], apmcMarkets: [] });
  const [bazaarsLoading, setBazaarsLoading] = useState(false);
  const [showAllScans, setShowAllScans] = useState(false);

  const hasAnyPhoto = photos.some(Boolean);

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject;
      stream.getTracks().forEach((track) => track.stop());
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  const resetScanner = () => {
    stopCamera();
    setPhotos([null, null, null]);
    setActiveSlot(0);
    setResult(null);
    setCameraError(null);
    setAnalyzing(false);
    setCropConfirmed(false);
    setPickingCorrectionCrop(false);
    setMismatchDismissed(false);
  };

  const startCameraForSlot = async (slotIdx) => {
    setActiveSlot(slotIdx);
    setCameraError(null);
    setResult(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 100);
    } catch {
      setCameraError(t.scanSubPrompt);
    }
  };

  const captureFromCamera = () => {
    if (!videoRef.current) return;
    const canvas = document.createElement("canvas");
    canvas.width = videoRef.current.videoWidth || 480;
    canvas.height = videoRef.current.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
    stopCamera();
    setResult(null);
    setCameraError(null);
    setPhotos((prev) => {
      const next = [...prev];
      next[activeSlot] = dataUrl;
      return next;
    });
  };

  const triggerFileForSlot = (slotIdx) => {
    setActiveSlot(slotIdx);
    fileInputRef.current?.click();
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopCamera();
    setResult(null);
    setCameraError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setPhotos((prev) => {
          const next = [...prev];
          next[activeSlot] = reader.result;
          return next;
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const runAnalysisWithCrop = async (cropOverride) => {
    const targetCrop = cropOverride ?? selectedCrop;
    const loadedImgs = imgRefs.current.filter((el, idx) => Boolean(photos[idx] && el));
    if (loadedImgs.length === 0) return;

    setAnalyzing(true);
    setResult(null);
    setCameraError(null);
    setCropConfirmed(false);
    setPickingCorrectionCrop(false);
    setMismatchDismissed(false);

    try {
      await Promise.all(
        loadedImgs.map((el) =>
          el.complete && el.naturalWidth > 0
            ? Promise.resolve()
            : new Promise((resolve) => {
                el.onload = () => resolve(null);
                el.onerror = () => resolve(null);
              })
        )
      );

      const scanRes = await scanLeaf(loadedImgs, targetCrop, language);
      setResult(scanRes);

      if (scanRes.mode === "gemini_vision" && scanRes.isPlantLeaf) {
        addScanRecord({
          cropName: scanRes.cropName,
          scannedPart: scanRes.scannedPart,
          diseaseName: scanRes.diseaseName,
          severity: scanRes.severity,
          confidenceLevel: scanRes.diseaseConfidence,
          thumbnail: scanRes.thumbnailUrl,
          isOfflineFallback: false,
          engine: "Gemini Vision AI",
          fullReport: scanRes,
        });
      }
    } catch {
      setCameraError(t.scanSubPrompt);
    } finally {
      setAnalyzing(false);
    }
  };

  const openSavedScanReport = (item) => {
    stopCamera();
    setCameraError(null);
    setAnalyzing(false);
    setPickingCorrectionCrop(false);
    setMismatchDismissed(true);
    setCropConfirmed(true);
    if (item.thumbnail) {
      setPhotos([item.thumbnail, null, null]);
    } else {
      setPhotos([null, null, null]);
    }

    if (item.fullReport && typeof item.fullReport === "object") {
      setResult(item.fullReport);
    } else {
      // Fallback synthesis for scans cached prior to fullReport storage
      setResult({
        mode: "gemini_vision",
        isPlantLeaf: true,
        scannedPart: item.scannedPart || "leaf",
        imageQuality: "good",
        cropId: String(item.cropName || "crop").toLowerCase(),
        cropName: item.cropName || "-",
        cropCategory: "other",
        scientificName: "",
        detectedCropId: String(item.cropName || "crop").toLowerCase(),
        detectedCropName: item.cropName || "-",
        cropMismatch: false,
        cropConfidence: item.confidenceLevel || "medium",
        isHealthy: false,
        ripenessStatus: "not_applicable",
        ripenessStage: "",
        isHarvestReady: false,
        diseaseName: item.diseaseName,
        diseaseConfidence: item.confidenceLevel || "medium",
        severity: item.severity || "Moderate",
        growthStage: "-",
        visibleSymptoms: [],
        rootCauses: [],
        organicRemedies: [],
        chemicalRemedies: [],
        sprayingProtocol: [],
        safetyNote: t.pesticideDisclaimer,
        alternatives: [],
        medicineReport: {
          cropName: item.cropName || "Crop",
          diseaseName: item.diseaseName,
          isHealthy: false,
          organicMedicine: "Neem Oil 1500 PPM",
          chemicalMedicine: "",
          allRemedyTerms: ["Neem Oil 1500 PPM"],
        },
        thumbnailUrl: item.thumbnail || "",
      });
    }

    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const isProduceOrRipe = Boolean(
    result?.mode === "gemini_vision" &&
      cropConfirmed &&
      (result.scannedPart === "fruit" ||
        result.cropCategory === "fruit" ||
        result.scannedPart === "vegetable" ||
        result.ripenessStatus === "well_ripened" ||
        result.isHarvestReady)
  );

  useEffect(() => {
    if (!isProduceOrRipe || !result) {
      setNearbyBazaars({ localMarkets: [], apmcMarkets: [] });
      return;
    }
    const shouldFetchBazaars =
      result.ripenessStatus === "well_ripened" ||
      result.ripenessStatus === "overripe" ||
      result.isHarvestReady ||
      result.scannedPart === "fruit" ||
      result.cropCategory === "fruit";

    if (!shouldFetchBazaars) return;

    let active = true;
    setBazaarsLoading(true);
    const params = new URLSearchParams();
    if (location?.lat && location?.lon) {
      params.set("lat", String(location.lat));
      params.set("lng", String(location.lon));
    }
    if (location?.district) params.set("district", location.district);
    if (location?.state) params.set("state", location.state);
    if (result.detectedCropName || result.cropId) {
      params.set("commodity", result.detectedCropName || result.cropId);
    }

    fetch(`/api/nearby-bazaars?${params.toString()}`)
      .then((r) => r.json())
      .then((json) => {
        if (!active) return;
        setNearbyBazaars({
          localMarkets: Array.isArray(json?.localMarkets) ? json.localMarkets : [],
          apmcMarkets: Array.isArray(json?.apmcMarkets) ? json.apmcMarkets : [],
        });
      })
      .catch(() => {
        if (active) setNearbyBazaars({ localMarkets: [], apmcMarkets: [] });
      })
      .finally(() => {
        if (active) setBazaarsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isProduceOrRipe, result, location]);

  const getLocalizedErrorTitle = (errType) => {
    switch (errType) {
      case "NO_API_KEY":
        return t.errApiKeyMissing;
      case "BAD_MODEL":
      case "GEMINI_ERROR":
        return t.errModelError;
      case "RATE_LIMIT":
        return t.errRateLimit;
      case "IMAGE_TOO_LARGE":
        return t.errImageTooLarge;
      case "NETWORK_OFFLINE":
      case "NETWORK_ERROR":
        return t.errNetworkOffline;
      default:
        return t.errModelError;
    }
  };

  const getConfidenceBadge = (level) => {
    const l = String(level || "medium").toLowerCase();
    if (l === "high") return { label: t.confHigh, cls: "bg-[#8BC34A] text-[#0B120E]" };
    if (l === "low") return { label: t.confLow, cls: "bg-amber-300 text-amber-950" };
    return { label: t.confMedium, cls: "bg-white/25 text-white" };
  };

  const severityBadgeClass = (sev) => {
    if (sev === "Low")
      return "bg-[#E8F5E9] text-[#1B5E20] border-[#8BC34A] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A] dark:border-[#2E7D32]";
    if (sev === "Moderate")
      return "bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800";
    return "bg-rose-50 text-rose-800 border-rose-300 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800";
  };

  const shareOnWhatsApp = () => {
    if (!result || result.mode !== "gemini_vision") return;
    const locName =
      location
        ? language === "mr" && location.localName
          ? location.localName
          : location.name
        : "";
    const firstOrg = result.organicRemedies?.[0];
    const firstChem = result.chemicalRemedies?.[0];

    const lines = [
      `*${t.appTitle} — Crop Diagnosis Report*`,
      `📍 ${locName}`,
      `🌱 *${t.cropDetectedLabel}:* ${result.cropName} (${result.cropConfidence})`,
      `📅 *${t.cropAgeStageLabel}:* ${result.growthStage}`,
      `🔬 *${t.diseaseDetectedLabel}:* ${result.diseaseName} (${result.diseaseConfidence})`,
      `⚠️ *Severity:* ${result.severity}`,
      firstOrg ? `🌿 *${t.tabOrganic}:* ${firstOrg.name} (${firstOrg.dosage_per_litre})` : "",
      firstChem
        ? `🧪 *${t.tabChemical}:* ${firstChem.technical_name} (${firstChem.dosage_per_litre} / ${firstChem.dosage_per_15L_pump})`
        : "",
      `⚠️ ${t.pesticideDisclaimer}`,
    ].filter(Boolean);

    window.open(
      `https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  const selectedCropLabel =
    selectedCrop === "auto"
      ? t.autoDetectChip
      : CROP_PROFILES[selectedCrop]?.names[language] || selectedCrop;

  const isLowConfidence =
    result?.mode === "gemini_vision" &&
    (result.cropConfidence === "low" || result.diseaseConfidence === "low");

  const getCategoryLabel = (cat) => {
    switch (cat) {
      case "floriculture":
        return `🌸 ${t.catFlowers}`;
      case "fruit":
        return `🍎 ${t.catFruits}`;
      case "medicinal":
        return `🌿 ${t.catMedicinal}`;
      case "vegetable":
        return `🥦 ${t.catVegetables}`;
      case "spice":
        return `🌶️ ${t.catSpices}`;
      case "field":
      case "field_crop":
        return `🌾 ${t.catFieldCrops}`;
      default:
        return `✨ ${t.catAllAtoZ}`;
    }
  };

  const filteredCropChipIds = CROP_CHIP_LIST.filter((cid) => {
    if (cid === "auto") return true;
    if (cropCategoryFilter === "all") return true;
    const cat = CROP_PROFILES[cid]?.category;
    if (cropCategoryFilter === "vegetable") {
      return cat === "vegetable" || cat === "spice";
    }
    return cat === cropCategoryFilter;
  });

  const slotLabels = [t.photoSlot1, t.photoSlot2, t.photoSlot3];

  return (
    <div className="space-y-4 px-4 pt-4 text-[#142815] dark:text-[#F1F5F2] lg:px-0">
      {/* Photo Tips Before Scanning */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-[#A5D6A7] bg-gradient-to-r from-[#E8F5E9] via-[#F2F9F3] to-[#DCEDC8] p-3 text-xs shadow-sm dark:border-[#26382E] dark:from-[#16241C] dark:to-[#101A14]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#1B5E20] dark:text-[#8BC34A]" />
        <div>
          <p className="font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
            {t.photoTipsTitle}
          </p>
          <p className="mt-0.5 text-xs leading-[1.4] leading-relaxed text-gray-700 dark:text-gray-300">
            {t.photoTipsDesc}
          </p>
        </div>
      </div>

      {/* Category Filter + A-Z Crop Selector Pills */}
      <div className="space-y-2">
        <p className="text-xs leading-[1.4] font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
          {t.selectCropOptional}:
        </p>
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
          {[
            { id: "all", label: `✨ ${t.catAllAtoZ}` },
            { id: "floriculture", label: `🌸 ${t.catFlowers}` },
            { id: "fruit", label: `🍎 ${t.catFruits}` },
            { id: "medicinal", label: `🌿 ${t.catMedicinal}` },
            { id: "vegetable", label: `🥦 ${t.catVegetables}` },
            { id: "field", label: `🌾 ${t.catFieldCrops}` },
          ].map((tab) => {
            const active = cropCategoryFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCropCategoryFilter(tab.id)}
                className={`shrink-0 rounded-xl px-2.5 py-1 text-xs leading-[1.4] font-extrabold transition ${
                  active
                    ? "bg-[#8BC34A] text-[#0B120E] shadow-sm"
                    : "border border-[#DCE8D8] bg-white text-gray-600 dark:border-[#26382E] dark:bg-[#16221B] dark:text-gray-300"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {filteredCropChipIds.map((cid) => {
            const active = selectedCrop === cid;
            const profile = CROP_PROFILES[cid];
            const label =
              cid === "auto"
                ? `✨ ${t.autoDetectChip}`
                : `${profile.emoji} ${profile.names[language] || profile.names.en}`;

            return (
              <button
                key={cid}
                type="button"
                onClick={() => setSelectedCrop(cid)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold leading-[1.35] transition ${
                  active
                    ? "bg-[#1B5E20] text-white shadow-sm dark:bg-[#8BC34A] dark:text-[#0B120E]"
                    : "border border-gray-200 bg-[#F5F7F5] text-gray-700 dark:border-[#26382E] dark:bg-[#16221B] dark:text-gray-200"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Primary Scanner Frame */}
      <div className="relative overflow-hidden rounded-[24px] border-2 border-dashed border-[#A5D6A7] bg-[#F5F7F5] p-3 dark:border-[#26382E] dark:bg-[#16221B]">
        {cameraActive ? (
          <div className="relative overflow-hidden rounded-[18px] bg-black">
            <video
              ref={videoRef}
              playsInline
              muted
              className="h-60 w-full object-cover"
            />
            <div className="animate-scanline pointer-events-none absolute inset-x-6 top-0 h-0.5 bg-[#8BC34A] shadow-[0_0_12px_#8BC34A]" />
            <div className="absolute inset-x-0 bottom-3 flex justify-center gap-3">
              <button
                onClick={captureFromCamera}
                className="rounded-full bg-[#8BC34A] px-5 py-2 text-xs font-extrabold text-[#0B120E] shadow-lg"
              >
                {t.capturePhoto}
              </button>
              <button
                onClick={stopCamera}
                className="rounded-full bg-black/70 px-4 py-2 text-xs font-bold text-white"
              >
                {t.cancel}
              </button>
            </div>
          </div>
        ) : photos[0] ? (
          <div className="relative overflow-hidden rounded-[18px] bg-black/5 dark:bg-[#0B120E]">
            <SafePhoto
              imgRef={(el) => {
                imgRefs.current[0] = el;
              }}
              src={photos[0]}
              alt={t.photoSlot1}
              crossOrigin="anonymous"
              className="h-56 w-full object-cover"
            />
            {analyzing && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-[#0B120E]/55 backdrop-blur-[1.5px]">
                <div className="animate-scanline absolute inset-x-4 h-1 rounded-full bg-[#8BC34A] shadow-[0_0_16px_#8BC34A]" />
                <div className="rounded-full bg-[#1B5E20]/95 px-4 py-2 text-xs font-extrabold text-white shadow-lg">
                  {t.analyzing}
                </div>
              </div>
            )}
            <button
              onClick={resetScanner}
              aria-label="Reset"
              className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-white"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div className="flex h-48 flex-col items-center justify-center text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#E8F5E9] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
              <Camera className="h-8 w-8" />
            </div>
            <p className="mt-3 text-sm font-extrabold">{t.scanPrompt}</p>
            <p className="mt-1 max-w-[260px] text-xs text-gray-500 dark:text-gray-400">
              {t.scanSubPrompt}
            </p>
          </div>
        )}

        {/* Up to 3 Photos Strip (Whole Leaf, Close-up of Spot, Leaf Underside) */}
        {photos[0] && !cameraActive && (
          <div className="mt-3 grid grid-cols-3 gap-2">
            {[0, 1, 2].map((idx) => {
              const p = photos[idx];
              return (
                <div
                  key={idx}
                  className="relative overflow-hidden rounded-xl border border-[#DCE8D8] bg-white p-1 text-center dark:border-[#26382E] dark:bg-[#0B120E]"
                >
                  {p ? (
                    <div className="relative">
                      {idx > 0 && (
                        <SafePhoto
                          imgRef={(el) => {
                            imgRefs.current[idx] = el;
                          }}
                          src={p}
                          alt={slotLabels[idx]}
                          crossOrigin="anonymous"
                          className="h-16 w-full rounded-lg object-cover"
                        />
                      )}
                      {idx === 0 && (
                        <img
                          src={p}
                          alt={slotLabels[0]}
                          className="h-16 w-full rounded-lg object-cover"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setPhotos((prev) => {
                            const next = [...prev];
                            next[idx] = null;
                            return next;
                          })
                        }
                        className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-white"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => triggerFileForSlot(idx)}
                      className="flex h-16 w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-[#A5D6A7] text-xs leading-[1.4] font-bold text-[#1B5E20] dark:border-[#26382E] dark:text-[#8BC34A]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span className="line-clamp-1 px-1">{slotLabels[idx]}</span>
                    </button>
                  )}
                  <p className="mt-1 truncate text-xs leading-[1.4] font-bold text-gray-500 dark:text-gray-400">
                    {slotLabels[idx]}
                  </p>
                </div>
              );
            })}
          </div>
        )}

        {cameraError && (
          <p className="mt-2 text-center text-xs font-semibold text-rose-500">
            {cameraError}
          </p>
        )}
      </div>

      {/* Camera / Upload Controls */}
      <div className="grid grid-cols-2 gap-3">
        <button
          onClick={() => startCameraForSlot(photos[0] ? (photos[1] ? 2 : 1) : 0)}
          className="flex items-center justify-center gap-2 rounded-2xl bg-[#1B5E20] py-3 text-xs font-extrabold text-white shadow-sm transition active:scale-[0.98] dark:bg-[#2E7D32]"
        >
          <Camera className="h-4 w-4" />
          {t.startCamera}
        </button>

        <button
          onClick={() => triggerFileForSlot(photos[0] ? (photos[1] ? 2 : 1) : 0)}
          className="flex items-center justify-center gap-2 rounded-2xl border border-[#8BC34A] bg-[#F1F8E9] py-3 text-xs font-extrabold text-[#1B5E20] transition active:scale-[0.98] dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#8BC34A]"
        >
          <Upload className="h-4 w-4" />
          {t.uploadPhoto}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          className="hidden"
        />
      </div>

      {/* Analyze CTA */}
      {hasAnyPhoto && !result && (
        <button
          onClick={() => runAnalysisWithCrop()}
          disabled={analyzing}
          className="flex w-full items-center justify-center gap-2 rounded-[12px] bg-gradient-to-r from-[#14532D] via-[#1E6B31] to-[#2E853E] py-3.5 text-[15px] sm:text-base font-semibold text-white shadow-card transition active:scale-[0.99] disabled:opacity-70 min-h-[48px] leading-[1.2]"
        >
          <Sparkles className="h-4 w-4" />
          {analyzing ? t.analyzing : t.analyzeCta}
        </button>
      )}

      {/* ============================================================
          OFFLINE ONLY MODE (ONLY when navigator.onLine === false)
          Shows ONLY green/yellow/brown percentages — ZERO crop guessing
          ============================================================ */}
      {result?.mode === "offline_only" && (
        <div className="space-y-3 rounded-[24px] border border-amber-300 bg-amber-50 p-4 text-amber-950 dark:border-amber-800 dark:bg-amber-950/35 dark:text-amber-100">
          <div className="flex items-start gap-2.5">
            <WifiOff className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-300" />
            <div>
              <h3 className="ios-card-title">{t.errNetworkOffline}</h3>
              <p className="mt-1 text-xs leading-relaxed">{t.offlineSpotOnlyMsg}</p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-white/85 p-2.5 text-center dark:bg-[#0B120E]">
              <p className="text-xs leading-[1.4] font-bold text-gray-500">{t.chlorophyllLabel}</p>
              <p className="mt-0.5 text-base font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
                {result.spotStats.greenPct}%
              </p>
            </div>
            <div className="rounded-xl bg-white/85 p-2.5 text-center dark:bg-[#0B120E]">
              <p className="text-xs leading-[1.4] font-bold text-gray-500">{t.chlorosisLabel}</p>
              <p className="mt-0.5 text-base font-extrabold text-amber-600">
                {result.spotStats.yellowPct}%
              </p>
            </div>
            <div className="rounded-xl bg-white/85 p-2.5 text-center dark:bg-[#0B120E]">
              <p className="text-xs leading-[1.4] font-bold text-gray-500">{t.necroticLabel}</p>
              <p className="mt-0.5 text-base font-extrabold text-rose-600">
                {result.spotStats.brownPct}%
              </p>
            </div>
          </div>

          <button
            onClick={() => runAnalysisWithCrop()}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-700 py-3 text-xs font-extrabold text-white"
          >
            <RefreshCw className="h-4 w-4" />
            {t.retryBtn}
          </button>
        </div>
      )}

      {/* ============================================================
          REAL SERVER API ERROR DISPLAY (NEVER disguised as offline)
          ============================================================ */}
      {result?.mode === "api_error" && (
        <div className="space-y-3 rounded-[24px] border-2 border-rose-300 bg-rose-50 p-4 text-rose-950 dark:border-rose-800 dark:bg-rose-950/35 dark:text-rose-100">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
            <div>
              <h3 className="ios-card-title">
                {getLocalizedErrorTitle(result.errorType)}
              </h3>
              <p className="mt-1 text-xs leading-relaxed opacity-90">
                {result.errorDetails}
              </p>
            </div>
          </div>
          <button
            onClick={() => runAnalysisWithCrop()}
            className="flex w-full items-center justify-center gap-2 rounded-[12px] bg-rose-600 py-3 text-[15px] sm:text-base font-semibold text-white min-h-[48px] leading-[1.2]"
          >
            <RefreshCw className="h-4 w-4" />
            {t.retryBtn}
          </button>
        </div>
      )}

      {/* ============================================================
          NON-LEAF REJECTION
          ============================================================ */}
      {result?.mode === "gemini_vision" && !result.isPlantLeaf && (
        <div className="space-y-3 rounded-[24px] border-2 border-rose-300 bg-rose-50 p-4 text-rose-950 dark:border-rose-800 dark:bg-rose-950/35 dark:text-rose-100">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
            <div>
              <h3 className="ios-card-title">{t.notAPlantItemMsg || t.notALeafMsg}</h3>
              <p className="mt-1 text-xs opacity-85">{t.photoTipsDesc}</p>
            </div>
          </div>
          <button
            onClick={resetScanner}
            className="flex w-full items-center justify-center gap-2 rounded-[12px] bg-rose-600 py-3 text-[15px] sm:text-base font-semibold text-white min-h-[48px] leading-[1.2]"
          >
            <Camera className="h-4 w-4" />
            {t.scanAnother}
          </button>
        </div>
      )}

      {/* ============================================================
          CROP MISMATCH WARNING (crop_mismatch === true)
          ============================================================ */}
      {result?.mode === "gemini_vision" &&
        result.isPlantLeaf &&
        result.cropMismatch &&
        !mismatchDismissed && (
          <div className="space-y-3 rounded-[22px] border-2 border-amber-400 bg-amber-50 p-4 text-amber-950 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100">
            <p className="text-xs font-extrabold leading-relaxed">
              ⚠️ {t.mismatchYouSelected} <strong>{selectedCropLabel}</strong>{" "}
              {t.mismatchLooksLike} <strong>{result.detectedCropName}</strong>.{" "}
              {t.mismatchQuestion}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => {
                  const nextCrop = result.detectedCropId || "auto";
                  setSelectedCrop(nextCrop);
                  setMismatchDismissed(true);
                  runAnalysisWithCrop(nextCrop);
                }}
                className="flex items-center justify-center gap-1 rounded-xl bg-[#1B5E20] py-2.5 text-xs font-extrabold text-white"
              >
                <Check className="h-4 w-4" />
                {t.cropConfirmYes} ({result.detectedCropName})
              </button>
              <button
                onClick={() => setMismatchDismissed(true)}
                className="flex items-center justify-center gap-1 rounded-xl border border-amber-600 bg-white py-2.5 text-xs font-extrabold text-amber-900 dark:bg-[#0B120E] dark:text-amber-200"
              >
                <X className="h-4 w-4" />
                {t.cropConfirmNo}
              </button>
            </div>
          </div>
        )}

      {/* ============================================================
          CROP CONFIRMATION STEP BEFORE FULL REPORT
          ============================================================ */}
      {result?.mode === "gemini_vision" &&
        result.isPlantLeaf &&
        !cropConfirmed &&
        (!result.cropMismatch || mismatchDismissed) && (
          <div className="space-y-3 rounded-[24px] border-2 border-[#8BC34A] bg-[#F1F8E9] p-4 dark:border-[#2E7D32] dark:bg-[#16221B]">
            <div className="flex items-center gap-2 text-sm font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
              <Sprout className="h-5 w-5" />
              <span>
                {result.cropName}{" "}
                {result.scannedPart && result.scannedPart !== "leaf"
                  ? t.itemConfirmSuffix
                  : t.cropConfirmSuffix}
              </span>
            </div>

            {!pickingCorrectionCrop ? (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  onClick={() => setCropConfirmed(true)}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-[#1B5E20] py-3 text-xs font-extrabold text-white shadow-sm dark:bg-[#8BC34A] dark:text-[#0B120E]"
                >
                  <Check className="h-4 w-4" />
                  ✅ {t.cropConfirmYes}
                </button>
                <button
                  onClick={() => setPickingCorrectionCrop(true)}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-rose-300 bg-white py-3 text-xs font-extrabold text-rose-700 dark:border-rose-800 dark:bg-[#0B120E] dark:text-rose-300"
                >
                  <X className="h-4 w-4" />
                  ❌ {t.cropConfirmNo}
                </button>
              </div>
            ) : (
              <div>
                <p className="text-xs font-bold text-gray-700 dark:text-gray-200">
                  {t.pickCropToRescan}
                </p>
                <div className="mt-2 flex max-h-48 flex-wrap gap-2 overflow-y-auto">
                  {CROP_CHIP_LIST.filter((c) => c !== "auto").map((cid) => {
                    const profile = CROP_PROFILES[cid];
                    return (
                      <button
                        key={cid}
                        onClick={() => {
                          setSelectedCrop(cid);
                          runAnalysisWithCrop(cid);
                        }}
                        className="rounded-full border border-[#8BC34A] bg-white px-3 py-1.5 text-[11px] font-medium leading-[1.2] text-[#1B5E20] dark:border-[#26382E] dark:bg-[#0B120E] dark:text-[#8BC34A]"
                      >
                        {profile.emoji} {profile.names[language] || profile.names.en}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

      {/* ============================================================
          FULL DIAGNOSIS REPORT (AFTER CROP CONFIRMATION)
          ============================================================ */}
      {result?.mode === "gemini_vision" && result.isPlantLeaf && cropConfirmed && (
        <div className="space-y-3.5">
          {result.imageQuality !== "good" && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-amber-950 dark:border-amber-800 dark:bg-amber-950/35 dark:text-amber-100">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-extrabold">
                    {t.qualityRetakeTitle} ({result.imageQuality})
                  </p>
                  <p className="mt-0.5 text-xs leading-[1.4] leading-relaxed opacity-90">
                    {t.qualityRetakeTips}
                  </p>
                </div>
                <button
                  onClick={resetScanner}
                  className="shrink-0 rounded-xl bg-amber-700 px-2.5 py-1.5 text-xs leading-[1.4] font-extrabold text-white"
                >
                  {t.retryBtn}
                </button>
              </div>
            </div>
          )}

          {isLowConfidence && (
            <div className="rounded-2xl border border-yellow-400 bg-yellow-50 p-3.5 text-yellow-950 dark:border-yellow-700 dark:bg-yellow-950/40 dark:text-yellow-100">
              <p className="text-xs font-extrabold">⚠️ {t.lowConfidenceWarn}</p>
            </div>
          )}

          {result.isHealthy && (
            <div className="flex items-center gap-2 rounded-2xl border border-[#8BC34A] bg-[#E8F5E9] p-3 text-xs font-extrabold text-[#1B5E20] dark:border-[#2E7D32] dark:bg-[#16221B] dark:text-[#8BC34A]">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>{t.healthyLeafBanner}</span>
            </div>
          )}

          {/* Identity Header Card */}
          <div className="overflow-hidden rounded-[24px] border border-[#A5D6A7] bg-white shadow-card dark:border-[#26382E] dark:bg-[#16221B]">
            <div className="bg-gradient-to-br from-[#14532D] via-[#226E2F] to-[#4F9A36] p-4 text-white dark:from-[#0F2A1B] dark:to-[#1F5638]">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium leading-[1.2] ${
                    getConfidenceBadge(result.diseaseConfidence).cls
                  }`}
                >
                  <Sprout className="h-3.5 w-3.5" />
                  {t.aiMatchLabel}: {getConfidenceBadge(result.diseaseConfidence).label}
                </span>

                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium leading-[1.2] ${severityBadgeClass(
                    result.severity
                  )}`}
                >
                  {result.severity === "Low" ? (
                    <ShieldCheck className="h-3.5 w-3.5" />
                  ) : (
                    <AlertTriangle className="h-3.5 w-3.5" />
                  )}
                  {result.severity}
                </span>
              </div>

              <div className="mt-3">
                <p className="text-xs leading-[1.4] font-semibold uppercase tracking-wide text-[#A5D6A7]">
                  {t.diseaseDetectedLabel}
                </p>
                <h2 className="ios-section-heading mt-0.5 text-[18px]">
                  {result.diseaseName}
                </h2>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-white/10 p-2.5">
                  <p className="text-xs leading-[1.4] text-[#DCEDC8]">{t.cropDetectedLabel}</p>
                  <p className="mt-0.5 text-xs font-extrabold text-white">
                    {result.cropName}
                  </p>
                  {result.scientificName && (
                    <p className="truncate text-xs leading-[1.4] italic text-[#DCEDC8]">
                      {result.scientificName}
                    </p>
                  )}
                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    {result.cropCategory && (
                      <span className="rounded-full bg-white/15 px-1.5 py-0.5 text-[11px] font-medium leading-[1.2] text-[#DCEDC8]">
                        {getCategoryLabel(result.cropCategory)}
                      </span>
                    )}
                    <span className="text-xs leading-[1.4] text-[#A5D6A7]">
                      {getConfidenceBadge(result.cropConfidence).label}
                    </span>
                  </div>
                </div>
                <div className="rounded-xl bg-white/10 p-2.5">
                  <p className="text-xs leading-[1.4] text-[#DCEDC8]">{t.cropAgeStageLabel}</p>
                  <p className="mt-0.5 text-xs leading-[1.4] font-bold leading-snug text-white">
                    {result.growthStage}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Fruit / Produce Ripeness, Nearby Bazaar Peth & Today's Market Prices */}
          {isProduceOrRipe && (
            <div className="space-y-3 rounded-[22px] border border-[#8BC34A] bg-gradient-to-br from-white via-[#F7FCF6] to-[#E8F5E9] p-4 shadow-card dark:border-[#2E7D32] dark:from-[#16241C] dark:to-[#101A14]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Store className="h-4 w-4 text-[#1B5E20] dark:text-[#8BC34A]" />
                  <h3 className="ios-card-title text-[#1B5E20] dark:text-[#8BC34A]">
                    {t.ripenessHeading}
                  </h3>
                </div>
                {result.ripenessStatus && result.ripenessStatus !== "not_applicable" && (
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium leading-[1.2] ${
                      result.ripenessStatus === "well_ripened"
                        ? "bg-[#1B5E20] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                        : result.ripenessStatus === "overripe"
                        ? "bg-rose-600 text-white"
                        : result.ripenessStatus === "ripening"
                        ? "bg-amber-200 text-amber-950"
                        : "bg-emerald-100 text-[#1B5E20]"
                    }`}
                  >
                    {result.ripenessStatus === "well_ripened"
                      ? t.wellRipenedBadge
                      : result.ripenessStatus === "ripening"
                      ? t.ripeningBadge
                      : result.ripenessStatus === "overripe"
                      ? t.overripeBadge
                      : t.unripeBadge}
                  </span>
                )}
              </div>

              {result.ripenessStage && (
                <p className="ios-body text-[#142815] dark:text-[#F1F5F2]">
                  {result.ripenessStage}
                </p>
              )}

              {/* Show Nearby Bazaar Peths when well-ripened or harvest-ready fruit */}
              {(result.ripenessStatus === "well_ripened" ||
                result.ripenessStatus === "overripe" ||
                result.isHarvestReady) && (
                <div className="space-y-2 rounded-2xl border border-[#DCE8D8] bg-white p-3.5 dark:border-[#26382E] dark:bg-[#0B120E]">
                  <div>
                    <p className="text-xs font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
                      {t.nearbyBazaarpethTitle}
                    </p>
                    <p className="text-xs leading-[1.4] text-gray-500 dark:text-gray-400">
                      {t.nearbyBazaarpethSub}
                    </p>
                  </div>

                  {bazaarsLoading ? (
                    <div className="flex items-center gap-2 py-2 text-xs font-semibold text-gray-500">
                      <Loader2 className="h-4 w-4 animate-spin text-[#1B5E20]" />
                      <span>{t.loadingShopsLabel}</span>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {nearbyBazaars.apmcMarkets.slice(0, 4).map((mkt) => (
                        <div
                          key={mkt.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-[#DCE8D8] bg-[#F8FCF6] px-3 py-2 dark:border-[#26382E] dark:bg-[#16221B]"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-extrabold text-[#142815] dark:text-[#F1F5F2]">
                              🏪 {mkt.market} APMC
                            </p>
                            <p className="text-xs leading-[1.4] text-gray-500 dark:text-gray-400">
                              {mkt.district}
                              {mkt.commodity ? ` • ${mkt.commodity}` : ""}
                            </p>
                          </div>
                          {mkt.modal_price > 0 && (
                            <span className="shrink-0 rounded-full bg-[#E8F5E9] px-2.5 py-0.5 text-xs font-bold text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                              ₹{mkt.modal_price} / qt
                            </span>
                          )}
                        </div>
                      ))}

                      {nearbyBazaars.localMarkets.slice(0, 4).map((locMkt) => (
                        <div
                          key={locMkt.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-[#DCE8D8] bg-[#F8FCF6] px-3 py-2 dark:border-[#26382E] dark:bg-[#16221B]"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-extrabold text-[#142815] dark:text-[#F1F5F2]">
                              📍 {locMkt.market}
                            </p>
                            <p className="text-xs leading-[1.4] text-gray-500 dark:text-gray-400">
                              {locMkt.village || locMkt.district}
                              {locMkt.distanceKm !== null ? ` • ${locMkt.distanceKm} km` : ""}
                            </p>
                          </div>
                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${locMkt.lat},${locMkt.lng}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#E8F5E9] px-2.5 py-1 text-xs font-bold text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]"
                          >
                            <Navigation className="h-3 w-3" />
                            Map
                          </a>
                        </div>
                      ))}

                      {nearbyBazaars.apmcMarkets.length === 0 &&
                        nearbyBazaars.localMarkets.length === 0 && (
                          <p className="text-xs leading-[1.4] text-gray-500">
                            {t.noNearbyMandiHint}
                          </p>
                        )}
                    </div>
                  )}
                </div>
              )}

              {/* Check Today's Market Prices Button */}
              <Link
                href={`/mandi?commodity=${encodeURIComponent(
                  result.detectedCropName || result.cropId || ""
                )}${
                  location?.district
                    ? `&district=${encodeURIComponent(location.district)}`
                    : ""
                }`}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[12px] bg-[#1B5E20] px-4 py-3 text-[15px] sm:text-base font-semibold leading-[1.2] text-white shadow-sm transition hover:bg-[#14532D] dark:bg-[#8BC34A] dark:text-[#0B120E]"
              >
                <TrendingUp className="h-4 w-4 shrink-0" />
                <span>{t.checkTodayMandiBtn}</span>
              </Link>
            </div>
          )}

          {/* Always show Top-3 Candidate Alternatives */}
          {result.alternatives && result.alternatives.length > 0 && (
            <div className="rounded-[22px] border border-amber-200 bg-amber-50/60 p-3.5 dark:border-amber-900 dark:bg-[#16221B]">
              <p className="text-xs font-extrabold text-amber-900 dark:text-amber-300">
                {t.alternativesLabel}:
              </p>
              <div className="mt-2 space-y-1.5">
                {result.alternatives.slice(0, 3).map((alt, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl bg-white p-2.5 text-xs dark:bg-[#0B120E]"
                  >
                    <p className="font-bold">
                      {idx + 1}. {alt.disease_name}
                    </p>
                    <p className="mt-0.5 text-xs leading-[1.4] text-gray-600 dark:text-gray-300">
                      {alt.reason}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Visible Symptoms */}
          {result.visibleSymptoms?.length > 0 && (
            <div className="rounded-[22px] border border-[#DCE8D8] bg-[#F5F7F5] p-4 dark:border-[#26382E] dark:bg-[#16221B]">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
                <BookOpen className="h-4 w-4" />
                <h3>{t.symptomsLabel}</h3>
              </div>
              <ul className="mt-2 space-y-1.5">
                {result.visibleSymptoms.map((sym, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 text-xs leading-relaxed text-[#142815] dark:text-[#F1F5F2]"
                  >
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#2E7D32]" />
                    <span>{sym}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Root Causes */}
          {result.rootCauses?.length > 0 && (
            <div className="rounded-[22px] border border-[#DCE8D8] bg-white p-4 shadow-sm dark:border-[#26382E] dark:bg-[#16221B]">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
                <HelpCircle className="h-4 w-4" />
                <h3>{t.sectionRootCauses}</h3>
              </div>
              <ul className="mt-2.5 space-y-1.5">
                {result.rootCauses.map((cause, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 text-xs leading-relaxed text-gray-700 dark:text-gray-300"
                  >
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#8BC34A]" />
                    <span>{cause}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Dual Treatments (only when disease needs treatment) */}
          {!result.isHealthy &&
            !(
              (result.scannedPart === "fruit" || result.cropCategory === "fruit") &&
              (result.ripenessStatus === "well_ripened" || result.ripenessStatus === "overripe") &&
              result.severity === "Low"
            ) &&
            ((result.organicRemedies?.length || 0) > 0 || (result.chemicalRemedies?.length || 0) > 0) && (
          <div className="space-y-3 rounded-[22px] border border-[#A5D6A7] bg-white p-4 shadow-card dark:border-[#26382E] dark:bg-[#16221B]">
            <h3 className="ios-card-title text-[#1B5E20] dark:text-[#8BC34A]">
              {t.sectionTreatmentPlan}
            </h3>

            {result.organicRemedies?.map((org, idx) => (
              <div
                key={idx}
                className="space-y-1.5 rounded-2xl border border-[#A5D6A7] bg-[#E8F5E9]/70 p-3.5 dark:border-[#2E7D32] dark:bg-[#0B120E]"
              >
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
                  <Leaf className="h-4 w-4" />
                  <span>🌿 {t.tabOrganic}</span>
                </div>
                <p className="text-sm font-extrabold text-[#142815] dark:text-[#F1F5F2]">
                  {org.name}
                </p>
                <p className="text-xs leading-[1.4] font-semibold text-[#1B5E20] dark:text-[#8BC34A]">
                  💧 {org.dosage_per_litre}
                </p>
              </div>
            ))}

            {result.chemicalRemedies?.map((chem, idx) => (
              <div
                key={idx}
                className="space-y-1.5 rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 dark:border-amber-900 dark:bg-[#0B120E]"
              >
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-900 dark:text-amber-300">
                  <FlaskConical className="h-4 w-4" />
                  <span>🧪 {t.tabChemical}</span>
                </div>
                <p className="text-sm font-extrabold text-amber-950 dark:text-[#F1F5F2]">
                  {chem.technical_name}
                </p>
                <p className="text-xs leading-[1.4] text-amber-950 dark:text-gray-200">
                  💧 <strong>{chem.dosage_per_litre}</strong>
                </p>
                <p className="text-xs leading-[1.4] font-semibold text-amber-900 dark:text-amber-300">
                  🎒 {chem.dosage_per_15L_pump}
                </p>
                <div className="flex items-center gap-1.5 rounded-xl bg-white/80 px-2.5 py-1.5 text-xs leading-[1.4] font-semibold text-amber-900 dark:bg-[#16221B] dark:text-amber-200">
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {t.repeatSprayLabel}: {chem.repeat_interval_days} days
                  </span>
                </div>
                <p className="text-xs leading-[1.4] font-bold text-rose-700 dark:text-rose-300">
                  ⚠️ {t.pesticideDisclaimer}
                </p>
              </div>
            ))}
          </div>
          )}

          {/* Spraying Protocol */}
          {result.sprayingProtocol?.length > 0 && (
            <div className="rounded-[22px] border border-[#DCE8D8] bg-[#F5F7F5] p-4 dark:border-[#26382E] dark:bg-[#16221B]">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
                <Droplets className="h-4 w-4" />
                <h3>{t.sectionHowToSpray}</h3>
              </div>
              <ol className="mt-2.5 space-y-2">
                {result.sprayingProtocol.map((step, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 text-xs leading-relaxed text-gray-700 dark:text-gray-300"
                  >
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1B5E20] text-[11px] font-medium leading-[1.2] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]">
                      {idx + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* Safety Note */}
          <div className="rounded-[22px] border-2 border-rose-300 bg-rose-50/85 p-4 dark:border-rose-800 dark:bg-rose-950/30">
            <div className="flex items-center gap-2 text-xs font-extrabold text-rose-800 dark:text-rose-300">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <h3>{t.sectionSafetyNote}</h3>
            </div>
            <p className="mt-2 text-xs leading-[1.4] leading-relaxed text-rose-950 dark:text-rose-100">
              {result.safetyNote}
            </p>
            <p className="mt-1.5 text-xs leading-[1.4] font-extrabold text-rose-800 dark:text-rose-300">
              • {t.pesticideDisclaimer}
            </p>
          </div>

          {/* Medicine Order & Nearby Krushi Seva Kendra (only when a disease is found; skipped for healthy/ripened fruits) */}
          {!result.isHealthy &&
            !(
              (result.scannedPart === "fruit" || result.cropCategory === "fruit") &&
              (result.ripenessStatus === "well_ripened" || result.ripenessStatus === "overripe") &&
              result.severity === "Low"
            ) && (
            <MedicineAndShopsSection
              diagnosisResult={result.medicineReport}
              language={language}
              t={t}
            />
          )}

          {/* WhatsApp Share & Scan Another */}
          <div className="space-y-2.5 pt-1">
            <button
              onClick={shareOnWhatsApp}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#16A34A] py-3.5 text-xs font-extrabold text-white shadow-sm transition active:scale-[0.98]"
            >
              <MessageCircle className="h-4 w-4" />
              {t.shareWhatsApp}
            </button>

            <button
              onClick={resetScanner}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[#1B5E20] bg-white py-3 text-xs font-extrabold text-[#1B5E20] transition active:scale-[0.98] dark:border-[#8BC34A] dark:bg-[#16221B] dark:text-[#8BC34A]"
            >
              <ScanLine className="h-4 w-4" />
              {t.scanAnother}
            </button>
          </div>
        </div>
      )}

      {/* Cached Last 20 Scans with Thumbnails (Multi-Time Readable Reports) */}
      {scanHistory.length > 0 && (
        <div className="pt-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="ios-card-title">
              {t.recentScans} ({scanHistory.length})
            </h3>
            {scanHistory.length > 5 && (
              <button
                type="button"
                onClick={() => setShowAllScans((v) => !v)}
                className="text-xs font-bold text-[#1B5E20] hover:underline dark:text-[#8BC34A]"
              >
                {showAllScans ? t.showLessScansBtn : `${t.showAllScansBtn} (${scanHistory.length})`}
              </button>
            )}
          </div>
          <div className="mt-2 space-y-2">
            {(showAllScans ? scanHistory : scanHistory.slice(0, 5)).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => openSavedScanReport(item)}
                className="flex w-full items-center gap-3 rounded-2xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2.5 text-left transition hover:border-[#8BC34A] hover:bg-[#E8F5E9]/70 active:scale-[0.99] dark:border-[#26382E] dark:bg-[#16221B] dark:hover:bg-[#132419]"
              >
                {item.thumbnail ? (
                  <img
                    src={item.thumbnail}
                    alt={item.diseaseName}
                    className="h-12 w-12 shrink-0 rounded-xl object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#E8F5E9] text-[#1B5E20] dark:bg-[#0B120E] dark:text-[#8BC34A]">
                    <Leaf className="h-5 w-5" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-[#142815] dark:text-[#F1F5F2]">
                    {item.diseaseName}
                  </p>
                  <p className="text-xs leading-[1.4] text-gray-500 dark:text-gray-400">
                    {item.cropName ? `${item.cropName} • ` : ""}
                    {item.date ? new Date(item.date).toLocaleDateString() : ""}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="rounded-full bg-[#E8F5E9] px-2.5 py-0.5 text-[11px] font-medium leading-[1.2] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                    {item.confidenceLevel || item.severity}
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-xs font-bold text-[#1B5E20] dark:text-[#8BC34A]">
                    {t.viewSavedReportBtn}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

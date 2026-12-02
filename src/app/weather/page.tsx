"use client";

import React, { useEffect, useState } from "react";
import {
  CloudRain,
  Sun,
  Wind,
  Droplets,
  RefreshCw,
  MapPin,
  Sprout,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Sparkles,
} from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { useKisan } from "@/context/KisanContext";
import { getWeatherCondition } from "@/lib/weatherUtils";
import { CROP_CHIP_LIST, CROP_PROFILES } from "@/data/cropDiseaseDB";
import LocationModal from "@/components/LocationModal";

interface AiWeatherAdvice {
  spray_ok: boolean;
  spray_best_window: string;
  irrigation_advice: string;
  disease_risk: string[];
  warnings: string[];
}

interface AdviceResponse {
  source: string;
  updated_at: string;
  advice: AiWeatherAdvice;
}

const ADVICE_CACHE_PREFIX = "kisan_weather_advice_v2";
const ADVICE_TTL_MS = 30 * 60 * 1000;

export default function WeatherPage() {
  const {
    location,
    weather,
    weatherLoading,
    weatherError,
    refreshWeather,
    t,
    language,
  } = useKisan();

  const [locOpen, setLocOpen] = useState(false);
  const [selectedCrop, setSelectedCrop] = useState("Chilli");
  const [growthStage, setGrowthStage] = useState("Vegetative");
  const [adviceLoading, setAdviceLoading] = useState(false);
  const [adviceError, setAdviceError] = useState<string | null>(null);
  const [adviceData, setAdviceData] = useState<AdviceResponse | null>(null);

  const condition = weather ? getWeatherCondition(weather.weatherCode, language) : null;

  useEffect(() => {
    if (!location) return;
    const key = `${ADVICE_CACHE_PREFIX}:${location.lat.toFixed(2)}:${location.lon.toFixed(
      2
    )}:${selectedCrop}:${growthStage}:${language}`;
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.data) {
          setAdviceData(parsed.data);
          return;
        }
      }
    } catch {}
    setAdviceData(null);
  }, [location, selectedCrop, growthStage, language]);

  const fetchAiAdvice = async (force = false) => {
    if (!location) {
      setLocOpen(true);
      return;
    }
    const key = `${ADVICE_CACHE_PREFIX}:${location.lat.toFixed(2)}:${location.lon.toFixed(
      2
    )}:${selectedCrop}:${growthStage}:${language}`;

    if (!force) {
      try {
        const raw = localStorage.getItem(key);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Date.now() - Number(parsed.fetchedAt || 0) < ADVICE_TTL_MS && parsed.data) {
            setAdviceData(parsed.data);
            return;
          }
        }
      } catch {}
    }

    setAdviceLoading(true);
    setAdviceError(null);
    try {
      const res = await fetch("/api/weather-advice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lat: location.lat,
          lng: location.lon,
          crop: selectedCrop,
          growthStage,
          language,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || `Failed (${res.status})`);
      const payload: AdviceResponse = {
        source: json.source,
        updated_at: json.updated_at,
        advice: json.advice,
      };
      setAdviceData(payload);
      try {
        localStorage.setItem(key, JSON.stringify({ fetchedAt: Date.now(), data: payload }));
      } catch {}
    } catch (err) {
      setAdviceError(err instanceof Error ? err.message : "Failed to load AI weather advice");
    } finally {
      setAdviceLoading(false);
    }
  };

  return (
    <div className="bg-transparent text-[#142815] dark:text-[#F1F5F2]">
      <PageHeader
        title={t.weatherTitle}
        subtitle={t.weatherSubtitle}
        rightSlot={
          <button
            onClick={() => refreshWeather(true)}
            disabled={weatherLoading}
            aria-label="Refresh weather"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white"
          >
            <RefreshCw className={`h-4 w-4 ${weatherLoading ? "animate-spin" : ""}`} />
          </button>
        }
      />

      <div className="space-y-4 px-4 pt-4 lg:px-0">
        {/* Location Strip */}
        <div className="flex items-center justify-between rounded-2xl bg-[#F5F7F5] px-3.5 py-2.5 text-xs dark:border dark:border-[#26382E] dark:bg-[#16221B]">
          <div className="flex min-w-0 items-center gap-1.5 font-bold">
            <MapPin className="h-4 w-4 shrink-0 text-[#1B5E20] dark:text-[#8BC34A]" />
            <span className="truncate">
              {location ? location.name : t.locationRequiredPrompt}
            </span>
          </div>
          <button
            onClick={() => setLocOpen(true)}
            className="shrink-0 font-bold text-[#2E7D32] underline dark:text-[#8BC34A]"
          >
            {t.changeBtn}
          </button>
        </div>

        {weatherError && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs font-bold text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            {weatherError}
          </div>
        )}

        {/* Empty / Loading / Live Weather Card */}
        {!location ? (
          <div className="rounded-[24px] border border-dashed border-[#A5D6A7] bg-[#F5F7F5] p-6 text-center dark:border-[#26382E] dark:bg-[#16221B]">
            <p className="text-xs font-extrabold">{t.locationRequiredPrompt}</p>
            <button
              onClick={() => setLocOpen(true)}
              className="mt-3 rounded-full bg-[#1B5E20] px-4 py-2 text-xs font-extrabold text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
            >
              {t.changeLocation}
            </button>
          </div>
        ) : weatherLoading && !weather ? (
          <div className="flex items-center justify-center gap-2 rounded-[24px] bg-[#F5F7F5] p-8 text-xs font-bold dark:bg-[#16221B]">
            <Loader2 className="h-5 w-5 animate-spin text-[#1B5E20] dark:text-[#8BC34A]" />
            <span>{t.loadingLabel}</span>
          </div>
        ) : !weather ? (
          <div className="rounded-[24px] bg-[#F5F7F5] p-6 text-center text-xs font-bold text-gray-500 dark:bg-[#16221B]">
            {t.noDataYet}
          </div>
        ) : (
          <>
            <div className="rounded-[24px] bg-gradient-to-br from-[#14532D] via-[#226E2F] to-[#4F9A36] p-4 text-white shadow-card dark:border dark:border-[#26382E] dark:from-[#0F2A1B] dark:via-[#163E28] dark:to-[#1F5638]">
              <div className="flex items-center justify-between">
                <div>
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-medium leading-[1.2] text-[#DCEDC8]">
                    {t.sourceLabel}: {weather.source} •{" "}
                    {weather.isCached ? `${t.offlineEst} (${weather.updatedAt})` : `${t.updatedLabel}: ${weather.updatedAt}`}
                  </span>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="text-4xl font-extrabold">{weather.temperature}°C</span>
                    <span className="text-xs text-[#DCEDC8]">
                      {t.maxLabel} {weather.tempMax}° / {t.minLabel} {weather.tempMin}°
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-bold text-[#A5D6A7]">{condition?.label}</p>
                </div>
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-sm">
                  {condition?.iconType === "rain" || condition?.iconType === "storm" ? (
                    <CloudRain className="h-9 w-9 text-[#A5D6A7]" />
                  ) : (
                    <Sun className="h-9 w-9 text-[#FDD835]" />
                  )}
                </div>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2">
                <div className="rounded-xl bg-white/10 p-2.5 text-center">
                  <Droplets className="mx-auto h-4 w-4 text-[#A5D6A7]" />
                  <p className="mt-1 text-xs font-extrabold">{weather.humidity}%</p>
                  <p className="text-xs leading-[1.4] text-[#DCEDC8]">{t.humidity}</p>
                </div>
                <div className="rounded-xl bg-white/10 p-2.5 text-center">
                  <Wind className="mx-auto h-4 w-4 text-[#A5D6A7]" />
                  <p className="mt-1 text-xs font-extrabold">{weather.windSpeed} km/h</p>
                  <p className="text-xs leading-[1.4] text-[#DCEDC8]">{t.wind}</p>
                </div>
                <div className="rounded-xl bg-white/10 p-2.5 text-center">
                  <CloudRain className="mx-auto h-4 w-4 text-[#A5D6A7]" />
                  <p className="mt-1 text-xs font-extrabold">{weather.rainProbability}%</p>
                  <p className="text-xs leading-[1.4] text-[#DCEDC8]">{t.rainChance}</p>
                </div>
              </div>

              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-white/10 px-3 py-2 text-xs leading-[1.4]">
                  <span className="text-[#DCEDC8]">{t.soilMoistureLabel}: </span>
                  <span className="font-extrabold">
                    {weather.soilMoisture !== null
                      ? `${Number(weather.soilMoisture).toFixed(3)} m³/m³`
                      : t.noDataYet}
                  </span>
                </div>
                <div className="rounded-xl bg-white/10 px-3 py-2 text-xs leading-[1.4]">
                  <span className="text-[#DCEDC8]">{t.et0Label}: </span>
                  <span className="font-extrabold">
                    {weather.et0Today !== null ? `${weather.et0Today} mm` : t.noDataYet}
                  </span>
                </div>
              </div>
            </div>

            {/* AI Weather Advice (/api/weather-advice) */}
            <div className="rounded-[24px] border border-[#DCE8D8] bg-gradient-to-br from-white via-[#F6FBF6] to-[#EAF5EB] p-4 shadow-card dark:border-[#26382E] dark:from-[#16241C] dark:to-[#101A14]">
              <div className="flex items-center gap-2">
                <Sprout className="h-5 w-5 text-[#1B5E20] dark:text-[#8BC34A]" />
                <h2 className="ios-section-heading">{t.aiWeatherAdviceTitle}</h2>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <select
                  value={selectedCrop}
                  onChange={(e) => setSelectedCrop(e.target.value)}
                  className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-bold dark:border-[#26382E] dark:bg-[#0B120E]"
                >
                  {CROP_CHIP_LIST.filter((cid) => cid !== "auto").map((cid) => {
                    const profile = (CROP_PROFILES as Record<string, { names: Record<string, string> }>)[cid];
                    if (!profile) return null;
                    return (
                      <option key={cid} value={profile.names.en}>
                        {profile.names[language] || profile.names.en}
                      </option>
                    );
                  })}
                </select>
                <select
                  value={growthStage}
                  onChange={(e) => setGrowthStage(e.target.value)}
                  className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-bold dark:border-[#26382E] dark:bg-[#0B120E]"
                >
                  <option value="Seedling">{t.stageSeedling}</option>
                  <option value="Vegetative">{t.stageVegetative}</option>
                  <option value="Flowering">{t.stageFlowering}</option>
                  <option value="Fruiting / Pod Filling">{t.stageFruiting}</option>
                  <option value="Harvesting">{t.stageHarvesting}</option>
                </select>
              </div>

              <button
                onClick={() => fetchAiAdvice(true)}
                disabled={adviceLoading}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-[12px] bg-[#1B5E20] py-3.5 text-[15px] sm:text-base font-semibold text-white dark:bg-[#8BC34A] dark:text-[#0B120E] min-h-[48px] leading-[1.2]"
              >
                {adviceLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                {t.getWeatherAdviceBtn}
              </button>

              {adviceError && (
                <p className="mt-2 rounded-xl bg-rose-50 p-2.5 text-xs font-bold text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                  {adviceError}
                </p>
              )}

              {adviceData?.advice && (
                <div className="mt-3 space-y-2.5 rounded-2xl bg-white p-3.5 text-xs dark:bg-[#0B120E]">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium leading-[1.2] ${
                        adviceData.advice.spray_ok
                          ? "bg-[#E8F5E9] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]"
                          : "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300"
                      }`}
                    >
                      {adviceData.advice.spray_ok ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <AlertCircle className="h-3.5 w-3.5" />
                      )}
                      {t.sprayWindowLabel}: {adviceData.advice.spray_best_window}
                    </span>
                  </div>

                  <p className="leading-relaxed">
                    <span className="font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
                      {t.catWeather}:{" "}
                    </span>
                    {adviceData.advice.irrigation_advice}
                  </p>

                  {adviceData.advice.disease_risk?.length > 0 && (
                    <div>
                      <p className="font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
                        {t.diseaseRiskLabel}:
                      </p>
                      <ul className="mt-1 list-disc space-y-1 pl-4">
                        {adviceData.advice.disease_risk.map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {adviceData.advice.warnings?.length > 0 && (
                    <div className="rounded-xl bg-amber-50 p-2.5 text-amber-950 dark:bg-amber-950/40 dark:text-amber-200">
                      <ul className="list-disc space-y-1 pl-4 text-xs leading-[1.4]">
                        {adviceData.advice.warnings.map((w, i) => (
                          <li key={i}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <p className="text-xs leading-[1.4] text-gray-500">
                    {t.sourceLabel}: {adviceData.source} • {t.updatedLabel}:{" "}
                    {new Date(adviceData.updated_at).toLocaleString()}
                  </p>
                </div>
              )}
            </div>

            {/* Hourly Next 24h Strip */}
            {weather.hourly.length > 0 && (
              <div>
                <h3 className="ios-card-title">{t.hourly24hTitle}</h3>
                <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto pb-1">
                  {weather.hourly.slice(0, 12).map((h, i) => (
                    <div
                      key={i}
                      className="w-24 shrink-0 rounded-2xl border border-[#DCE8D8] bg-[#F5F7F5] p-2.5 text-center text-xs leading-[1.4] dark:border-[#26382E] dark:bg-[#16221B]"
                    >
                      <p className="font-extrabold">{h.time.slice(11, 16)}</p>
                      <p className="mt-1 text-sm font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
                        {h.temperature !== null ? `${Math.round(h.temperature)}°C` : "-"}
                      </p>
                      <p className="text-sky-700 dark:text-sky-300">
                        {t.rainLabel} {h.rainProb ?? 0}%
                      </p>
                      <p className="text-gray-500">{h.windSpeed ?? 0} km/h</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 7-Day Forecast */}
            <div>
              <h3 className="ios-card-title">{t.forecast7Day}</h3>
              <div className="no-scrollbar mt-2 flex gap-2.5 overflow-x-auto pb-1">
                {weather.daily.map((d, idx) => (
                  <div
                    key={idx}
                    className="w-24 shrink-0 rounded-2xl border border-[#DCE8D8] bg-[#F5F7F5] p-3 text-center dark:border-[#26382E] dark:bg-[#16221B]"
                  >
                    <p className="text-xs font-extrabold">{d.date.slice(5)}</p>
                    <p className="mt-1.5 text-sm font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
                      {d.tempMax ?? "-"}° / {d.tempMin ?? "-"}°
                    </p>
                    <p className="mt-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-medium leading-[1.2] text-sky-700 dark:bg-[#0B120E] dark:text-sky-300">
                      {t.rainLabel} {d.rainProb ?? 0}%
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>

      <LocationModal open={locOpen} onClose={() => setLocOpen(false)} />
    </div>
  );
}

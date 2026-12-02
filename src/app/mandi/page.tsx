"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import {
  TrendingUp,
  Sparkles,
  RefreshCw,
  Loader2,
  AlertTriangle,
  MapPin,
  Search,
  X,
} from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { MANDI_COMMODITIES } from "@/data/mandi";
import { INDIA_STATES } from "@/data/locations";
import { useKisan } from "@/context/KisanContext";

interface MandiRecord {
  state: string;
  district: string;
  market: string;
  commodity: string;
  variety: string;
  min_price: number;
  max_price: number;
  modal_price: number;
  arrival_date: string;
}

interface PredictResponse {
  sufficient_data: boolean;
  days_available: number;
  message?: string;
  disclaimer: string;
  source: string;
  updated_at?: string;
  stats?: {
    latestPrice: number;
    ma7: number;
    ma30: number;
    minPeriod: number;
    maxPeriod: number;
    pctChange14d: number;
    dailySeries: Array<{ date: string; modal_price: number }>;
  };
  prediction?: {
    action: "sell_now" | "wait" | "sell_in_phases";
    expected_min: number;
    expected_max: number;
    summary: string;
    reasoning: string[];
  };
}

function RealHistoryChart({
  series,
}: {
  series: Array<{ date: string; modal_price: number }>;
}) {
  if (!series || series.length < 2) return null;
  const values = series.map((s) => s.modal_price);
  const min = Math.min(...values) * 0.94;
  const max = Math.max(...values) * 1.04;
  const width = 300;
  const height = 84;
  const padX = 12;
  const padY = 12;

  const points = values.map((v, i) => {
    const x = padX + (i / Math.max(1, values.length - 1)) * (width - padX * 2);
    const y =
      height - padY - ((v - min) / Math.max(1, max - min)) * (height - padY * 2);
    return { x, y };
  });

  const polyline = points.map((p) => `${p.x},${p.y}`).join(" ");

  return (
    <div className="rounded-2xl bg-[#F5F7F5] p-3 dark:bg-[#0B120E]">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-24 w-full overflow-visible">
        <polyline
          fill="none"
          stroke="#2E7D32"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polyline}
        />
        {points.map((p, idx) => (
          <circle
            key={idx}
            cx={p.x}
            cy={p.y}
            r={3}
            fill="#1B5E20"
            stroke="#FFFFFF"
            strokeWidth="1.2"
          />
        ))}
      </svg>
      <div className="mt-1 flex justify-between text-xs leading-[1.4] font-bold text-gray-500">
        <span>{series[0].date}</span>
        <span>{series[series.length - 1].date}</span>
      </div>
    </div>
  );
}

export default function MandiPage() {
  const { location, setLatestMandi, t, language } = useKisan();

  const [selectedCommodity, setSelectedCommodity] = useState(MANDI_COMMODITIES[0]);
  const [searchQuery, setSearchQuery] = useState("");
  const [customCommodity, setCustomCommodity] = useState("");
  const [stateFilter, setStateFilter] = useState(
    location?.state && INDIA_STATES.includes(location.state)
      ? location.state
      : ""
  );
  const [districts, setDistricts] = useState<string[]>([]);
  const [districtsLoading, setDistrictsLoading] = useState(false);
  const [districtFilter, setDistrictFilter] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [records, setRecords] = useState<MandiRecord[]>([]);
  const [sourceLabel, setSourceLabel] = useState<string>("");
  const [lastUpdated, setLastUpdated] = useState<string>("");
  const [isCached, setIsCached] = useState(false);

  const [predictLoading, setPredictLoading] = useState(false);
  const [predictError, setPredictError] = useState<string | null>(null);
  const [predictionData, setPredictionData] = useState<PredictResponse | null>(null);

  const setLatestMandiRef = useRef(setLatestMandi);
  useEffect(() => {
    setLatestMandiRef.current = setLatestMandi;
  }, [setLatestMandi]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const comm = (params.get("commodity") || "").trim();
    const dist = (params.get("district") || "").trim();
    if (comm) {
      const matched = MANDI_COMMODITIES.find(
        (c) =>
          c.id.toLowerCase() === comm.toLowerCase() ||
          c.agmarknet.toLowerCase() === comm.toLowerCase()
      );
      if (matched) {
        setSelectedCommodity(matched);
        setCustomCommodity("");
      } else {
        setCustomCommodity(comm);
        setSearchQuery(comm);
      }
    }
    if (dist) {
      setDistrictFilter(dist);
    }
  }, []);

  useEffect(() => {
    let active = true;
    setDistrictsLoading(true);
    const params = new URLSearchParams();
    if (stateFilter) params.set("state", stateFilter);
    fetch(`/api/mandi/districts?${params.toString()}`)
      .then((r) => r.json())
      .then((json) => {
        if (!active) return;
        const list = Array.isArray(json?.districts) ? json.districts : [];
        setDistricts(list);
      })
      .catch(() => {
        if (active) setDistricts([]);
      })
      .finally(() => {
        if (active) setDistrictsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [stateFilter]);

  const loadMandi = useCallback(async () => {
    setLoading(true);
    setError(null);
    setPredictionData(null);
    setPredictError(null);

    try {
      const params = new URLSearchParams({ limit: "300" });
      const activeCommodity = customCommodity.trim() || selectedCommodity.agmarknet;
      if (activeCommodity) {
        params.set("commodity", activeCommodity);
      }
      if (stateFilter) params.set("state", stateFilter);
      if (districtFilter.trim()) params.set("district", districtFilter.trim());

      const res = await fetch(`/api/mandi?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || `Failed (${res.status})`);
      }

      const recs: MandiRecord[] = Array.isArray(json.records) ? json.records : [];
      setRecords(recs);
      setSourceLabel(json.source || "Agmarknet (data.gov.in)");
      setLastUpdated(json.last_updated || "");
      setIsCached(Boolean(json.cached));

      if (recs.length > 0) {
        setLatestMandiRef.current(
          recs.slice(0, 5).map((r) => ({
            ...r,
            source: json.source || "Agmarknet",
          }))
        );
      }
    } catch (err) {
      setRecords([]);
      setError(err instanceof Error ? err.message : "Failed to load mandi prices");
    } finally {
      setLoading(false);
    }
  }, [selectedCommodity, customCommodity, stateFilter, districtFilter]);

  useEffect(() => {
    loadMandi();
  }, [loadMandi]);

  const runPredictor = async () => {
    const predictCommodity =
      selectedCommodity.agmarknet || records[0]?.commodity || "";
    if (!predictCommodity) {
      setPredictError("Select a crop first to analyze price trend.");
      return;
    }
    setPredictLoading(true);
    setPredictError(null);
    try {
      const res = await fetch("/api/mandi-predict", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          commodity: predictCommodity,
          state: stateFilter,
          district: districtFilter.trim(),
          language,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || `Prediction failed (${res.status})`);
      setPredictionData(json);
    } catch (err) {
      setPredictError(err instanceof Error ? err.message : "Prediction error");
    } finally {
      setPredictLoading(false);
    }
  };

  return (
    <div className="bg-transparent text-[#142815] dark:text-[#F1F5F2]">
      <PageHeader
        title={t.mandiTitle}
        subtitle={t.mandiLiveSubtitle}
        rightSlot={
          <button
            onClick={loadMandi}
            disabled={loading}
            aria-label="Refresh mandi"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        }
      />

      <div className="space-y-4 px-4 pt-4 lg:px-0">
        {/* Mandi Search Bar (Crop, APMC Market, District, Variety) */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const q = searchQuery.trim();
            if (q && !selectedCommodity.agmarknet) {
              setCustomCommodity(q);
            }
          }}
          className="flex items-center gap-2 rounded-2xl border border-[#DCE8D8] bg-[#F5F7F5] px-3.5 py-2.5 dark:border-[#26382E] dark:bg-[#16221B]"
        >
          <Search className="h-4 w-4 shrink-0 text-[#1B5E20] dark:text-[#8BC34A]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              const v = e.target.value;
              setSearchQuery(v);
              if (!v.trim()) setCustomCommodity("");
            }}
            placeholder={t.mandiSearchPlaceholder}
            className="w-full bg-transparent text-xs font-semibold focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setCustomCommodity("");
              }}
              aria-label="Clear search"
              className="rounded-full bg-gray-200 p-1 text-gray-600 dark:bg-[#0B120E] dark:text-gray-300"
            >
              <X className="h-3 w-3" />
            </button>
          )}
          <button
            type="submit"
            className="shrink-0 rounded-xl bg-[#1B5E20] px-3 py-1.5 text-xs leading-[1.4] font-extrabold text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
          >
            {t.searchBtn}
          </button>
        </form>

        {/* Crop Chips */}
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {MANDI_COMMODITIES.map((c) => {
            const label = c.names[language as keyof typeof c.names] || c.names.en;
            const active = selectedCommodity.id === c.id && !customCommodity;
            return (
              <button
                key={c.id}
                onClick={() => {
                  setCustomCommodity("");
                  setSelectedCommodity(c);
                }}
                className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-bold ${
                  active
                    ? "bg-[#1B5E20] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                    : "bg-[#F5F7F5] text-gray-700 dark:border dark:border-[#26382E] dark:bg-[#16221B] dark:text-gray-200"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* State + District Dropdowns */}
        <div className="grid grid-cols-2 gap-2">
          <select
            value={stateFilter}
            onChange={(e) => {
              setStateFilter(e.target.value);
              setDistrictFilter("");
            }}
            className="rounded-2xl border border-[#DCE8D8] bg-white px-3 py-2.5 text-xs font-bold text-[#142815] dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#F1F5F2]"
          >
            <option value="">{t.allStatesLabel} (MH • Goa • Karnataka)</option>
            {INDIA_STATES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={districtFilter}
            onChange={(e) => setDistrictFilter(e.target.value)}
            disabled={districtsLoading}
            className="rounded-2xl border border-[#DCE8D8] bg-white px-3 py-2.5 text-xs font-bold text-[#142815] dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#F1F5F2]"
          >
            <option value="">
              {districtsLoading
                ? t.loadingDistrictsLabel
                : `${t.allDistrictsLabel} (${districts.length})`}
            </option>
            {districts.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        {/* Source + Updated Header */}
        {sourceLabel && (
          <div className="flex items-center justify-between rounded-xl bg-[#E8F5E9] px-3 py-2 text-xs leading-[1.4] font-bold text-[#1B5E20] dark:bg-[#16221B] dark:text-[#8BC34A]">
            <span>
              {t.sourceLabel}: {sourceLabel}
              {isCached ? ` (${t.cachedLabel})` : ""}
            </span>
            <span>{lastUpdated || "-"}</span>
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-bold text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl bg-[#F5F7F5] p-8 text-xs font-bold dark:bg-[#16221B]">
            <Loader2 className="h-5 w-5 animate-spin text-[#1B5E20] dark:text-[#8BC34A]" />
            <span>{t.loadingMandiLabel}</span>
          </div>
        ) : (() => {
          const q = searchQuery.trim().toLowerCase();
          const displayedRecords = !q
            ? records
            : records.filter(
                (r) =>
                  r.commodity.toLowerCase().includes(q) ||
                  r.market.toLowerCase().includes(q) ||
                  r.district.toLowerCase().includes(q) ||
                  r.state.toLowerCase().includes(q) ||
                  r.variety.toLowerCase().includes(q)
              );
          if (displayedRecords.length === 0) {
            return (
              <div className="rounded-2xl border border-dashed border-[#A5D6A7] bg-[#F5F7F5] p-6 text-center text-xs font-bold text-gray-500 dark:border-[#26382E] dark:bg-[#16221B]">
                {t.noDataYet}
              </div>
            );
          }
          const byDistrict = new Map<string, { state: string; items: MandiRecord[] }>();
          for (const rec of displayedRecords) {
            const dist = rec.district || "Other";
            const entry = byDistrict.get(dist) || { state: rec.state, items: [] };
            entry.items.push(rec);
            byDistrict.set(dist, entry);
          }
          const sortedDistricts = Array.from(byDistrict.entries()).sort((a, b) =>
            a[0].localeCompare(b[0])
          );

          return (
            <div className="space-y-4">
              {sortedDistricts.length > 1 && (
                <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
                  {sortedDistricts.map(([distName, group]) => (
                    <button
                      key={distName}
                      type="button"
                      onClick={() => setDistrictFilter(distName)}
                      className="shrink-0 rounded-full border border-[#CBE0C4] bg-[#F1F8E9] px-3 py-1 text-xs font-semibold leading-[1.35] text-[#1B5E20] hover:bg-[#DCEDC8] dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#8BC34A]"
                    >
                      📍 {distName} ({group.items.length})
                    </button>
                  ))}
                </div>
              )}

              {sortedDistricts.map(([distName, group]) => (
                <div key={distName} className="space-y-2.5">
                  <div className="flex items-center justify-between rounded-2xl bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] px-3.5 py-2 text-white shadow-sm dark:from-[#0F2A1B] dark:to-[#1F5638]">
                    <span className="flex items-center gap-1.5 text-xs font-extrabold">
                      <MapPin className="h-3.5 w-3.5 text-[#FDD835]" />
                      {distName}, {group.state}
                    </span>
                    <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-medium leading-[1.2]">
                      {group.items.length} Markets
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                    {group.items.map((r, idx) => (
                      <div
                        key={`${r.market}-${r.commodity}-${r.variety}-${idx}`}
                        className="rounded-[20px] border border-[#DCE8D8] bg-gradient-to-br from-white via-[#F7FCF7] to-[#EAF5EB] p-3.5 shadow-card dark:border-[#26382E] dark:from-[#16241C] dark:to-[#101A14]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="inline-block rounded-full bg-[#E8F5E9] px-2 py-0.5 text-[11px] font-medium leading-[1.2] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                              {r.commodity}
                            </span>
                            <h3 className="ios-card-title mt-1">{r.market}</h3>
                            <p className="mt-0.5 flex items-center gap-1 text-xs leading-[1.4] text-gray-500 dark:text-gray-400">
                              <MapPin className="h-3 w-3" />
                              {r.district}, {r.state} • {r.variety}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-base font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
                              ₹{r.modal_price}
                            </p>
                            <p className="text-xs leading-[1.4] text-gray-500">{t.modalPerQtlLabel}</p>
                          </div>
                        </div>

                        <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-xl bg-[#F5F7F5] p-2 text-center text-xs leading-[1.4] dark:bg-[#0B120E]">
                          <div>
                            <p className="text-xs leading-[1.4] text-gray-500">{t.minLabel}</p>
                            <p className="font-extrabold">₹{r.min_price}</p>
                          </div>
                          <div>
                            <p className="text-xs leading-[1.4] text-gray-500">Modal</p>
                            <p className="font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
                              ₹{r.modal_price}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs leading-[1.4] text-gray-500">{t.maxLabel}</p>
                            <p className="font-extrabold">₹{r.max_price}</p>
                          </div>
                        </div>

                        <p className="mt-2 text-xs leading-[1.4] text-gray-400">
                          {t.sourceLabel}: Agmarknet • {r.arrival_date}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          );
        })()}

        {/* AI Predictor Section */}
        <div className="rounded-[24px] border border-[#A5D6A7] bg-gradient-to-br from-white via-[#F4FBF4] to-[#E5F4E7] p-4 shadow-card dark:border-[#26382E] dark:from-[#16241C] dark:to-[#101A14]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-[#1B5E20] dark:text-[#8BC34A]" />
              <h2 className="ios-section-heading">{t.mandiPredictorTitle}</h2>
            </div>
            <button
              onClick={runPredictor}
              disabled={predictLoading}
              className="inline-flex items-center gap-1 rounded-full bg-[#1B5E20] px-3 py-1.5 text-xs font-semibold leading-[1.35] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
            >
              {predictLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              {t.analyzeTrendBtn}
            </button>
          </div>

          <p className="mt-1 text-xs leading-[1.4] font-semibold text-amber-700 dark:text-amber-300">
            ⚠️ {t.predictDisclaimer}
          </p>

          {predictError && (
            <p className="mt-2 rounded-xl bg-rose-50 p-2.5 text-xs font-bold text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
              {predictError}
            </p>
          )}

          {predictionData && (
            <div className="mt-3 space-y-3">
              {predictionData.stats?.dailySeries &&
                predictionData.stats.dailySeries.length >= 2 && (
                  <RealHistoryChart series={predictionData.stats.dailySeries} />
                )}

              {!predictionData.sufficient_data ? (
                <div className="rounded-xl bg-[#F5F7F5] p-3 text-xs font-bold text-gray-600 dark:bg-[#0B120E] dark:text-gray-300">
                  {t.notEnoughHistory} ({predictionData.days_available}/14 days recorded)
                </div>
              ) : (
                predictionData.prediction && (
                  <div className="space-y-2 rounded-2xl bg-[#E8F5E9] p-3 text-xs dark:bg-[#0B120E]">
                    <div className="flex items-center justify-between">
                      <span className="rounded-full bg-[#1B5E20] px-3 py-1 text-[11px] font-medium leading-[1.2] uppercase text-white dark:bg-[#8BC34A] dark:text-[#0B120E]">
                        {predictionData.prediction.action.replaceAll("_", " ")}
                      </span>
                      <span className="font-extrabold">
                        ₹{predictionData.prediction.expected_min} – ₹
                        {predictionData.prediction.expected_max}/qtl
                      </span>
                    </div>
                    <p className="font-bold">{predictionData.prediction.summary}</p>
                    <ul className="list-disc space-y-1 pl-4 text-xs leading-[1.4]">
                      {predictionData.prediction.reasoning.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                    <p className="text-xs leading-[1.4] opacity-70">
                      {t.sourceLabel}: {predictionData.source} • {t.updatedLabel}:{" "}
                      {predictionData.updated_at}
                    </p>
                  </div>
                )
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

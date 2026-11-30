"use client";

import React, { useState } from "react";
import { MapPin, Navigation, X, Search, Loader2, Check } from "lucide-react";
import { useKisan, LocationItem } from "@/context/KisanContext";

interface LocationModalProps {
  open: boolean;
  onClose: () => void;
}

interface GeoResult {
  id: number;
  name: string;
  admin1?: string;
  admin2?: string;
  admin3?: string;
  country?: string;
  latitude: number;
  longitude: number;
}

export default function LocationModal({ open, onClose }: LocationModalProps) {
  const { location, setLocation, detectGpsLocation, gpsLoading, gpsError, t } =
    useKisan();

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GeoResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  if (!open) return null;

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (q.length < 2) return;
    setSearching(true);
    setSearchError(null);
    try {
      const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
        q
      )}&count=8&language=en&format=json`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Geocoding error (${res.status})`);
      const json = await res.json();
      setResults(Array.isArray(json?.results) ? json.results : []);
      if (!json?.results?.length) {
        setSearchError(t.noLocationsFound);
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : "Failed to search location");
    } finally {
      setSearching(false);
    }
  };

  const selectResult = (item: GeoResult) => {
    const district = item.admin2 || item.admin3 || item.name;
    const state = item.admin1 || "";
    const loc: LocationItem = {
      id: `om-${item.id}`,
      name: state ? `${item.name}, ${state}` : item.name,
      district,
      state,
      lat: item.latitude,
      lon: item.longitude,
      source: "geocoding",
    };
    setLocation(loc);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center">
      <div className="w-full max-w-md rounded-t-[28px] bg-white p-5 text-[#142815] shadow-2xl dark:border dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#F1F5F2] sm:rounded-[28px]">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E8F5E9] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
              <MapPin className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold">{t.selectVillageTitle}</h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {t.geocodingSub}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-full bg-gray-100 p-2 text-gray-600 hover:bg-gray-200 dark:bg-[#0B120E] dark:text-gray-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <button
          onClick={() => {
            detectGpsLocation();
            onClose();
          }}
          disabled={gpsLoading}
          className="mb-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-[#8BC34A] bg-[#F1F8E9] px-4 py-3 text-sm font-bold text-[#1B5E20] transition active:scale-[0.99] dark:border-[#2E7D32] dark:bg-[#0B120E] dark:text-[#8BC34A]"
        >
          <Navigation className="h-4 w-4" />
          {gpsLoading ? t.gpsFinding : t.useGps}
        </button>

        {gpsError && (
          <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
            {gpsError}
          </p>
        )}

        <form onSubmit={handleSearch} className="mb-3 flex gap-2">
          <div className="flex flex-1 items-center gap-2 rounded-2xl border border-gray-200 bg-[#F5F7F5] px-3 py-2 dark:border-[#26382E] dark:bg-[#0B120E]">
            <Search className="h-4 w-4 text-gray-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.searchVillagePlaceholder}
              className="w-full bg-transparent text-xs font-semibold focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="rounded-2xl bg-[#1B5E20] px-4 py-2 text-xs font-extrabold text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
          >
            {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : t.searchBtn}
          </button>
        </form>

        {searchError && (
          <p className="mb-2 text-xs font-semibold text-rose-600 dark:text-rose-400">
            {searchError}
          </p>
        )}

        <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
          {results.map((item) => {
            const active = location?.id === `om-${item.id}`;
            return (
              <button
                key={item.id}
                onClick={() => selectResult(item)}
                className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left transition ${
                  active
                    ? "border-[#2E7D32] bg-[#E8F5E9]/70 dark:border-[#8BC34A] dark:bg-[#2E7D32]/25"
                    : "border-gray-100 bg-[#F5F7F5] hover:border-[#A5D6A7] dark:border-[#26382E] dark:bg-[#0B120E]"
                }`}
              >
                <div>
                  <p className="text-sm font-bold">{item.name}</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {[item.admin2, item.admin1, item.country].filter(Boolean).join(" • ")} (
                    {item.latitude.toFixed(2)}, {item.longitude.toFixed(2)})
                  </p>
                </div>
                {active && (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#1B5E20] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

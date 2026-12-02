"use client";

import React, { useState } from "react";
import { Send, Bot, User, Loader2, Sparkles, AlertTriangle } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { useKisan } from "@/context/KisanContext";
import { CROP_CHIP_LIST, CROP_PROFILES } from "@/data/cropDiseaseDB";

interface ChatMsg {
  id: string;
  role: "user" | "assistant";
  content: string;
  source?: string;
  updatedAt?: string;
}

export default function AskAiPage() {
  const { location, weather, scanHistory, latestMandi, language, t } = useKisan();
  const [selectedCrop, setSelectedCrop] = useState("Chilli");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendMessage = async (e?: React.FormEvent, presetQuestion?: string) => {
    e?.preventDefault();
    const text = (presetQuestion ?? input).trim();
    if (!text || loading) return;

    const userMsg: ChatMsg = { id: `u-${Date.now()}`, role: "user", content: text };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!presetQuestion) setInput("");
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/ask-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          language,
          history: nextHistory.slice(-8).map((m) => ({
            role: m.role,
            content: m.content,
          })),
          context: {
            crop: selectedCrop,
            location: location
              ? {
                  name: location.name,
                  district: location.district,
                  state: location.state,
                  lat: location.lat,
                  lon: location.lon,
                }
              : null,
            weather: weather
              ? {
                  temperature: weather.temperature,
                  humidity: weather.humidity,
                  windSpeed: weather.windSpeed,
                  rainProbability: weather.rainProbability,
                  soilMoisture: weather.soilMoisture,
                  et0Today: weather.et0Today,
                  updatedAt: weather.updatedAtIso,
                }
              : null,
            latestScan: scanHistory[0]
              ? {
                  crop: scanHistory[0].cropName,
                  disease: scanHistory[0].diseaseName,
                  severity: scanHistory[0].severity,
                  date: scanHistory[0].date,
                }
              : null,
            latestMandi: latestMandi[0] || null,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || `Request failed (${res.status})`);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: json.reply,
          source: json.source,
          updatedAt: json.updated_at,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reach Ask AI");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-120px)] flex-col bg-transparent pb-24 text-[#142815] dark:text-[#F1F5F2] lg:pb-8">
      <PageHeader title={t.askAiTitle} subtitle={t.askAiSub} />

      <div className="space-y-3 px-4 pt-3 lg:px-0">
        {/* Crop Context Selector */}
        <div className="rounded-2xl border border-[#DCE8D8] bg-[#F5F7F5] p-3 dark:border-[#26382E] dark:bg-[#16221B]">
          <p className="text-xs leading-[1.4] font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
            {t.farmContextLabel}
          </p>
          <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto pb-1">
            {CROP_CHIP_LIST.filter((cid) => cid !== "auto").map((cid) => {
              const profile = (CROP_PROFILES as Record<string, { names: Record<string, string> }>)[cid];
              if (!profile) return null;
              const label = profile.names[language] || profile.names.en;
              const active = selectedCrop === profile.names.en;
              return (
                <button
                  key={cid}
                  type="button"
                  onClick={() => setSelectedCrop(profile.names.en)}
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold leading-[1.35] ${
                    active
                      ? "bg-[#1B5E20] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                      : "bg-white text-gray-700 dark:bg-[#0B120E] dark:text-gray-300"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5 text-xs leading-[1.4] text-gray-600 dark:text-gray-300">
            <span className="rounded-lg bg-white px-2 py-0.5 dark:bg-[#0B120E]">
              📍 {location ? location.name : t.noDataYet}
            </span>
            <span className="rounded-lg bg-white px-2 py-0.5 dark:bg-[#0B120E]">
              🌡️ {weather ? `${weather.temperature}°C, Rain ${weather.rainProbability}%` : t.noDataYet}
            </span>
            {scanHistory[0] && (
              <span className="rounded-lg bg-white px-2 py-0.5 dark:bg-[#0B120E]">
                🔬 {scanHistory[0].diseaseName}
              </span>
            )}
          </div>
        </div>

        {/* Messages */}
        {messages.length === 0 ? (
          <div className="rounded-[22px] border border-dashed border-[#A5D6A7] bg-[#F5F7F5] p-4 text-center dark:border-[#26382E] dark:bg-[#16221B]">
            <Sparkles className="mx-auto h-7 w-7 text-[#1B5E20] dark:text-[#8BC34A]" />
            <p className="ios-card-title mt-2">{t.askAiSub}</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {[t.askPresetSpray, t.askPresetCare].map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendMessage(undefined, q)}
                  className="rounded-[12px] border border-[#DCE8D8] bg-white px-3.5 py-2 text-xs font-semibold leading-[1.4] text-[#1B5E20] dark:border-[#26382E] dark:bg-[#0B120E] dark:text-[#8BC34A]"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`ios-body flex gap-2.5 rounded-2xl p-3.5 ${
                  m.role === "user"
                    ? "ml-6 bg-[#1B5E20] text-white dark:bg-[#2E7D32]"
                    : "mr-4 border border-[#DCE8D8] bg-[#F5F7F5] text-[#142815] dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#F1F5F2]"
                }`}
              >
                <div className="mt-0.5 shrink-0">
                  {m.role === "user" ? (
                    <User className="h-4 w-4" />
                  ) : (
                    <Bot className="h-4 w-4 text-[#1B5E20] dark:text-[#8BC34A]" />
                  )}
                </div>
                <div className="flex-1 whitespace-pre-wrap leading-[1.55]">
                  {m.content}
                  {m.source && (
                    <p className="mt-2 text-xs font-normal leading-[1.4] opacity-75">
                      {t.sourceLabel}: {m.source} • {t.updatedLabel}:{" "}
                      {m.updatedAt ? new Date(m.updatedAt).toLocaleTimeString() : ""}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {error && (
          <div className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium leading-[1.4] text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={sendMessage} className="flex gap-2 pt-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t.askAiPlaceholder}
            className="flex-1 rounded-[12px] border border-[#DCE8D8] bg-[#F5F7F5] px-4 py-3 text-[15px] font-normal leading-[1.45] focus:border-[#2E7D32] focus:outline-none dark:border-[#26382E] dark:bg-[#16221B]"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="ios-btn-primary shrink-0 bg-[#1B5E20] px-5 text-white disabled:opacity-60 dark:bg-[#8BC34A] dark:text-[#0B120E]"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {t.askAiSend}
          </button>
        </form>
      </div>
    </div>
  );
}

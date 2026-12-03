"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Loader2,
  MapPin,
  Navigation,
  Phone,
  User,
  Search,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  LogOut,
  AlertTriangle,
} from "lucide-react";
import { useKisan, LocationItem } from "@/context/KisanContext";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { getDeviceFingerprintId } from "@/lib/deviceFingerprint";
import KisanLogo from "./KisanLogo";
import PolicyTermsModal from "./PolicyTermsModal";
import SupabaseAuthBox from "./SupabaseAuthBox";

interface GeoResult {
  id: number;
  name: string;
  admin1?: string;
  admin2?: string;
  admin3?: string;
  latitude: number;
  longitude: number;
}

const PUBLIC_PATHS = ["/auth/callback", "/privacy-policy", "/terms"];

export default function AuthOnboardingGate({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const {
    supabaseUser,
    supabaseConfigured,
    authLoading,
    onboardingCompleted,
    customFarmerName,
    farmerPhone,
    location,
    setLocation,
    detectGpsLocation,
    gpsLoading,
    gpsError,
    saveFarmerOnboarding,
    signOutSupabase,
    t,
  } = useKisan();

  const [loginBusy, setLoginBusy] = useState(false);
  const [loginErr, setLoginErr] = useState<string | null>(null);

  const [nameInput, setNameInput] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [villageSearch, setVillageSearch] = useState("");
  const [geoResults, setGeoResults] = useState<GeoResult[]>([]);
  const [geoBusy, setGeoBusy] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);
  const [savingForm, setSavingForm] = useState(false);
  const [acceptedBuyerTerms, setAcceptedBuyerTerms] = useState(false);
  const [showBuyerTermsModal, setShowBuyerTermsModal] = useState(false);

  const isPublicPath = PUBLIC_PATHS.some((p) => pathname.startsWith(p));

  useEffect(() => {
    const meta = (supabaseUser?.user_metadata || {}) as Record<string, unknown>;
    const gName =
      typeof meta.full_name === "string"
        ? meta.full_name
        : typeof meta.name === "string"
        ? meta.name
        : "";
    const gPhone =
      typeof meta.farmer_phone === "string"
        ? meta.farmer_phone
        : typeof meta.phone === "string"
        ? meta.phone
        : supabaseUser?.phone || "";
    if (!nameInput && (customFarmerName || gName)) {
      setNameInput(customFarmerName || gName);
    }
    if (!phoneInput && (farmerPhone || gPhone)) {
      setPhoneInput((farmerPhone || gPhone).replace(/\D/g, "").slice(-10));
    }
  }, [supabaseUser, customFarmerName, farmerPhone, nameInput, phoneInput]);

  if (isPublicPath) {
    return <>{children}</>;
  }

  if (authLoading) {
    return (
      <div className="flex min-h-[75vh] items-center justify-center p-6">
        <div className="text-center">
          <KisanLogo className="mx-auto h-24 w-24" alt="MeKisan OS" glow={false} />
          <Loader2 className="mx-auto mt-4 h-6 w-6 animate-spin text-[#1B5E20] dark:text-[#8BC34A]" />
          <p className="mt-2 text-xs font-bold text-gray-500 dark:text-gray-400">
            MeKisan OS...
          </p>
        </div>
      </div>
    );
  }

  // Step 1: Mandatory Google Login Screen
  if (supabaseConfigured && !supabaseUser) {
    const startGoogleLogin = async () => {
      const sb = getSupabaseBrowserClient();
      if (!sb) return;
      setLoginBusy(true);
      setLoginErr(null);
      const { error } = await sb.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?app=buyer_seller`,
          queryParams: { prompt: "select_account" },
        },
      });
      if (error) {
        setLoginErr(error.message);
        setLoginBusy(false);
      }
    };

    return (
      <div className="flex min-h-[82vh] items-center justify-center px-4 py-8">
        <div className="w-full max-w-md overflow-hidden rounded-[28px] border border-[#DCE8D8] bg-white shadow-xl dark:border-[#26382E] dark:bg-[#15241C]">
          <div className="bg-gradient-to-br from-[#14532D] via-[#226E2F] to-[#4F9A36] px-6 py-7 text-center text-white dark:from-[#0F2A1B] dark:via-[#163E28] dark:to-[#1F5638]">
            <KisanLogo
              className="mx-auto h-24 w-24"
              alt="MeKisan OS"
              glow={false}
            />
            <span className="mt-3 inline-block rounded-full bg-[#FDD835] px-3 py-0.5 text-[11px] font-medium leading-[1.2] font-medium uppercase leading-[1.2] tracking-wider text-[#142815]">
              Buyer &amp; Seller App Login
            </span>
            <h1 className="ios-page-title mt-2 text-white">MeKisan OS</h1>
            <p className="mt-1 text-xs font-medium leading-[1.4] text-[#DCEDC8]">
              {t.welcomeTagline}
            </p>
          </div>

          <div className="space-y-4 p-6">
            <div className="space-y-2.5 rounded-2xl border border-[#DCE8D8] bg-[#F5F7F5] p-4 text-[15px] leading-[1.55] dark:border-[#26382E] dark:bg-[#0B120E]">
              <p className="flex items-center gap-2 font-semibold text-[#1B5E20] dark:text-[#8BC34A]">
                <Sparkles className="h-4 w-4 shrink-0" />
                {t.loginFeatureLine1}
              </p>
              <p className="flex items-center gap-2 font-normal text-gray-700 dark:text-gray-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2E7D32] dark:text-[#8BC34A]" />
                {t.loginFeatureLine2}
              </p>
              <p className="flex items-center gap-2 font-normal text-gray-700 dark:text-gray-300">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#2E7D32] dark:text-[#8BC34A]" />
                {t.loginFeatureLine3}
              </p>
            </div>

            {loginErr && (
              <div className="flex items-center gap-2 rounded-xl bg-rose-50 p-3 text-xs font-medium leading-[1.4] text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{loginErr}</span>
              </div>
            )}

            <button
              type="button"
              onClick={startGoogleLogin}
              disabled={loginBusy}
              className="ios-btn-primary w-full border border-gray-200 bg-white px-4 text-[#142815] shadow-md transition hover:bg-gray-50 active:scale-[0.99] disabled:opacity-60 dark:border-[#26382E] dark:bg-[#0B120E] dark:text-white dark:hover:bg-[#101A14]"
            >
              {loginBusy ? (
                <Loader2 className="h-5 w-5 animate-spin text-[#1B5E20]" />
              ) : (
                <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
              )}
              <span>{t.continueGoogleBtn}</span>
            </button>

            <div className="relative flex items-center justify-center">
              <span className="h-px w-full bg-gray-200 dark:bg-[#26382E]" />
              <span className="bg-white px-3 text-xs font-medium uppercase leading-[1.4] text-gray-400 dark:bg-[#15241C]">
                OR
              </span>
              <span className="h-px w-full bg-gray-200 dark:bg-[#26382E]" />
            </div>

            <SupabaseAuthBox compact />

            <p className="text-center text-xs font-normal leading-[1.4] text-gray-500 dark:text-gray-400">
              {t.privacyConsentPrefix}{" "}
              <Link
                href="/privacy-policy"
                className="font-bold text-[#1B5E20] underline dark:text-[#8BC34A]"
              >
                {t.privacyPolicyTitle}
              </Link>{" "}
              &{" "}
              <Link
                href="/terms"
                className="font-bold text-[#1B5E20] underline dark:text-[#8BC34A]"
              >
                {t.termsTitle}
              </Link>
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Step 2: Farmer Profile Onboarding Form (after Google Login)
  const needsOnboarding =
    supabaseUser &&
    (!onboardingCompleted ||
      !farmerPhone ||
      farmerPhone.replace(/\D/g, "").length < 10 ||
      !location);

  if (needsOnboarding) {
    const searchVillage = async () => {
      const q = villageSearch.trim();
      if (q.length < 2) return;
      setGeoBusy(true);
      setFormErr(null);
      try {
        const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
          q
        )}&count=6&language=en&format=json`;
        const res = await fetch(url);
        const json = await res.json();
        setGeoResults(Array.isArray(json?.results) ? json.results : []);
        if (!json?.results?.length) {
          setFormErr(t.noLocationsFound);
        }
      } catch {
        setFormErr(t.noLocationsFound);
      } finally {
        setGeoBusy(false);
      }
    };

    const pickGeoResult = (item: GeoResult) => {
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
      setGeoResults([]);
      setVillageSearch("");
      setFormErr(null);
    };

    const handleOnboardingSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setFormErr(null);
      const cleanName = nameInput.trim();
      const digits = phoneInput.replace(/\D/g, "");

      if (cleanName.length < 2) {
        setFormErr(t.onboardingNameReq);
        return;
      }
      if (digits.length < 10) {
        setFormErr(t.invalidMobileMsg);
        return;
      }

      let finalLoc = location;
      if (!finalLoc && villageSearch.trim().length >= 2) {
        try {
          const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
            villageSearch.trim()
          )}&count=1&language=en&format=json`;
          const res = await fetch(url);
          const json = await res.json();
          const item = json?.results?.[0] as GeoResult | undefined;
          if (item) {
            finalLoc = {
              id: `om-${item.id}`,
              name: item.admin1 ? `${item.name}, ${item.admin1}` : item.name,
              district: item.admin2 || item.admin3 || item.name,
              state: item.admin1 || "",
              lat: item.latitude,
              lon: item.longitude,
              source: "geocoding",
            };
          }
        } catch {}
      }

      if (!finalLoc) {
        setFormErr(t.onboardingLocationReq);
        return;
      }
      if (!acceptedBuyerTerms) {
        setFormErr("Please read and accept the Buyer Terms & Anti-Fraud Policy to continue.");
        return;
      }

      setSavingForm(true);
      try {
        await saveFarmerOnboarding({
          name: cleanName,
          phone: digits.slice(-10),
          loc: finalLoc,
        });
        const sb = getSupabaseBrowserClient();
        const sess = sb ? await sb.auth.getSession().catch(() => null) : null;
        const tok = sess?.data?.session?.access_token;
        if (tok) {
          const deviceId = getDeviceFingerprintId();
          await fetch("/api/security-profile", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${tok}`,
              "x-device-id": deviceId,
            },
            body: JSON.stringify({
              phone: digits.slice(-10),
              device_fingerprint_id: deviceId,
              buyer_terms_accepted: true,
            }),
          }).catch(() => {});
        }
      } finally {
        setSavingForm(false);
      }
    };

    return (
      <div className="flex min-h-[82vh] items-center justify-center px-4 py-6">
        <div className="w-full max-w-lg overflow-hidden rounded-[28px] border border-[#DCE8D8] bg-white shadow-xl dark:border-[#26382E] dark:bg-[#15241C]">
          <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] px-5 py-4 text-white dark:from-[#0F2A1B] dark:via-[#163E28] dark:to-[#1F5638]">
            <div className="flex min-w-0 items-center gap-3">
              <KisanLogo
                className="h-11 w-11 shrink-0"
                alt="MeKisan OS"
                glow={false}
              />
              <div className="min-w-0">
                <h1 className="ios-page-title truncate text-white">{t.onboardingTitle}</h1>
                <p className="truncate text-xs font-medium leading-[1.4] text-[#DCEDC8]">{t.onboardingSubtitle}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={signOutSupabase}
              title={t.signOutBtn}
              className="flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold leading-[1.2] text-white hover:bg-white/25"
            >
              <LogOut className="h-3.5 w-3.5" />
              {t.signOutBtn}
            </button>
          </div>

          <form onSubmit={handleOnboardingSubmit} className="space-y-4 p-5">
            {supabaseUser.email && (
              <div className="flex items-center gap-2 rounded-xl bg-[#E8F5E9] px-3 py-2 text-xs font-medium leading-[1.4] text-[#1B5E20] dark:bg-[#0B120E] dark:text-[#8BC34A]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span className="truncate">
                  {t.loggedInAsLabel}: {supabaseUser.email}
                </span>
              </div>
            )}

            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs font-medium leading-[1.4]">
                <User className="h-3.5 w-3.5 text-[#1B5E20] dark:text-[#8BC34A]" />
                {t.farmerNameFieldLabel}
              </label>
              <input
                type="text"
                required
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder={t.farmerNamePlaceholder}
                className="w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3.5 py-2.5 text-[15px] font-normal leading-[1.45] focus:border-[#2E7D32] focus:outline-none dark:border-[#26382E] dark:bg-[#0B120E]"
              />
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs font-medium leading-[1.4]">
                <Phone className="h-3.5 w-3.5 text-[#1B5E20] dark:text-[#8BC34A]" />
                {t.mobileLabel}
              </label>
              <input
                type="tel"
                required
                maxLength={10}
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value.replace(/\D/g, "").slice(0, 10))}
                placeholder="98XXXXXXXX"
                className="w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3.5 py-2.5 text-[15px] font-normal leading-[1.45] focus:border-[#2E7D32] focus:outline-none dark:border-[#26382E] dark:bg-[#0B120E]"
              />
            </div>

            <div className="space-y-2.5 rounded-2xl border border-[#DCE8D8] bg-[#F5F7F5] p-3.5 dark:border-[#26382E] dark:bg-[#0B120E]">
              <label className="flex items-center gap-1.5 text-xs font-medium leading-[1.4] text-[#1B5E20] dark:text-[#8BC34A]">
                <MapPin className="h-4 w-4" />
                {t.villageGpsLabel}
              </label>

              <button
                type="button"
                onClick={detectGpsLocation}
                disabled={gpsLoading}
                className="ios-btn-primary w-full bg-[#1B5E20] px-4 text-white transition hover:bg-[#2E7D32] disabled:opacity-60 dark:bg-[#8BC34A] dark:text-[#0B120E]"
              >
                {gpsLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Navigation className="h-4 w-4" />
                )}
                {gpsLoading ? t.detectingGps : t.useGps}
              </button>

              {location && (
                <div className="rounded-xl border border-[#A5D6A7] bg-[#E8F5E9] px-3 py-2 text-xs font-medium leading-[1.4] text-[#1B5E20] dark:border-[#2E7D32] dark:bg-[#16221B] dark:text-[#8BC34A]">
                  <p>📍 {location.name}</p>
                  <p className="text-xs opacity-80">
                    GPS: {location.lat.toFixed(4)}, {location.lon.toFixed(4)}
                  </p>
                </div>
              )}

              {gpsError && (
                <p className="text-xs font-medium leading-[1.4] text-amber-700 dark:text-amber-300">
                  {gpsError}
                </p>
              )}

              <div className="flex gap-2">
                <input
                  type="text"
                  value={villageSearch}
                  onChange={(e) => setVillageSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      searchVillage();
                    }
                  }}
                  placeholder={t.searchVillagePlaceholder}
                  className="flex-1 rounded-xl border border-gray-200 bg-white px-3 py-2 text-[15px] font-normal leading-[1.45] focus:border-[#2E7D32] focus:outline-none dark:border-[#26382E] dark:bg-[#16221B]"
                />
                <button
                  type="button"
                  onClick={searchVillage}
                  disabled={geoBusy}
                  className="flex min-h-[44px] items-center gap-1 rounded-[12px] border border-[#DCE8D8] bg-white px-3.5 py-2 text-[15px] font-semibold leading-[1.2] text-[#1B5E20] dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#8BC34A]"
                >
                  {geoBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                  {t.searchBtn}
                </button>
              </div>

              {geoResults.length > 0 && (
                <div className="max-h-40 space-y-1.5 overflow-y-auto pt-1">
                  {geoResults.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => pickGeoResult(item)}
                      className="flex w-full items-center justify-between rounded-xl bg-white px-3 py-2.5 text-left text-[15px] font-medium leading-[1.4] hover:bg-[#E8F5E9] dark:bg-[#16221B]"
                    >
                      <span>
                        {item.name}
                        {item.admin2 ? `, ${item.admin2}` : ""}
                        {item.admin1 ? ` (${item.admin1})` : ""}
                      </span>
                      <span className="text-xs font-semibold text-[#1B5E20] dark:text-[#8BC34A]">
                        Select
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Mandatory Buyer Terms & Anti-Fraud Policy Acceptance */}
            <div className="rounded-2xl border border-[#DCE8D8] bg-[#F8FCF6] p-3 text-xs dark:border-[#26382E] dark:bg-[#0B120E]">
              <label className="flex cursor-pointer items-start gap-2.5 font-semibold text-[#142815] dark:text-[#F1F5F2]">
                <input
                  type="checkbox"
                  checked={acceptedBuyerTerms}
                  onChange={(e) => setAcceptedBuyerTerms(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#1B5E20]"
                />
                <span className="leading-[1.45]">
                  I agree to the{" "}
                  <button
                    type="button"
                    onClick={() => setShowBuyerTermsModal(true)}
                    className="font-extrabold text-[#1B5E20] underline dark:text-[#8BC34A]"
                  >
                    MeKisan OS Buyer Policy, Cancellation Lock &amp; Anti-Fraud Terms (EN / मराठी)
                  </button>
                  .
                </span>
              </label>
            </div>

            {formErr && (
              <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium leading-[1.4] text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                {formErr}
              </p>
            )}

            <button
              type="submit"
              disabled={savingForm || !acceptedBuyerTerms}
              className="ios-btn-primary w-full bg-gradient-to-r from-[#14532D] via-[#1E6B31] to-[#2E853E] px-4 text-white shadow-card transition hover:brightness-95 disabled:opacity-60"
            >
              {savingForm && <Loader2 className="h-4 w-4 animate-spin" />}
              {t.completeOnboardingBtn}
            </button>
          </form>
        </div>

        <PolicyTermsModal
          open={showBuyerTermsModal}
          role="buyer"
          requireAcceptButton
          onClose={() => setShowBuyerTermsModal(false)}
          onAccept={() => {
            setAcceptedBuyerTerms(true);
            setShowBuyerTermsModal(false);
          }}
        />
      </div>
    );
  }

  return <>{children}</>;
}

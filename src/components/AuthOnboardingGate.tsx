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
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  LogOut,
  AlertTriangle,
  X,
} from "lucide-react";
import { useKisan } from "@/context/KisanContext";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { getDeviceFingerprintId } from "@/lib/deviceFingerprint";
import KisanLogo from "./KisanLogo";
import PolicyTermsModal from "./PolicyTermsModal";
import PublicWebsiteLanding from "./PublicWebsiteLanding";
import SupabaseAuthBox from "./SupabaseAuthBox";

const PUBLIC_PATHS = [
  "/auth/callback",
  "/login",
  "/website",
  "/about",
  "/pricing",
  "/contact",
  "/privacy-policy",
  "/terms",
  "/refund-policy",
  "/shipping-policy",
];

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
    detectGpsLocation,
    gpsLoading,
    gpsError,
    saveFarmerOnboarding,
    signOutSupabase,
    t,
  } = useKisan();

  const [loginBusy, setLoginBusy] = useState(false);
  const [loginErr, setLoginErr] = useState<string | null>(null);
  const [showPublicLoginModal, setShowPublicLoginModal] = useState(false);

  const [nameInput, setNameInput] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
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

  const hasVerifiedGps = Boolean(
    location &&
      location.source === "gps" &&
      typeof location.lat === "number" &&
      typeof location.lon === "number" &&
      Number.isFinite(location.lat) &&
      Number.isFinite(location.lon) &&
      !(location.lat === 0 && location.lon === 0)
  );

  // Sync newly captured live GPS into Supabase user_metadata for returning users
  useEffect(() => {
    if (!supabaseUser || !hasVerifiedGps || !location) return;
    const meta = (supabaseUser.user_metadata || {}) as Record<string, unknown>;
    if (meta.farmer_location_source === "gps" && typeof meta.farmer_lat === "number") return;
    const sb = getSupabaseBrowserClient();
    if (!sb) return;
    void sb.auth
      .updateUser({
        data: {
          farmer_village: location.name,
          farmer_district: location.district || "",
          farmer_state: location.state || "",
          farmer_lat: location.lat,
          farmer_lon: location.lon,
          farmer_location_source: "gps",
        },
      })
      .catch(() => {});
  }, [supabaseUser, hasVerifiedGps, location]);

  if (isPublicPath) {
    return <>{children}</>;
  }

  if (authLoading && pathname !== "/") {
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

  // Step 1: Public Showcase Website on "/" or Login Screen for gated routes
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

    const loginCard = (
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
            <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 border-t border-[#EDF4EB] pt-3 text-[11px] font-bold text-gray-500 dark:border-[#26382E] dark:text-gray-400">
              <Link href="/" className="hover:text-[#1B5E20] dark:hover:text-[#8BC34A]">
                Website
              </Link>
              <Link href="/pricing" className="hover:text-[#1B5E20] dark:hover:text-[#8BC34A]">
                Pricing
              </Link>
              <Link href="/about" className="hover:text-[#1B5E20] dark:hover:text-[#8BC34A]">
                About Us
              </Link>
              <Link href="/refund-policy" className="hover:text-[#1B5E20] dark:hover:text-[#8BC34A]">
                Refunds
              </Link>
              <Link href="/shipping-policy" className="hover:text-[#1B5E20] dark:hover:text-[#8BC34A]">
                Shipping
              </Link>
              <Link href="/contact" className="hover:text-[#1B5E20] dark:hover:text-[#8BC34A]">
                Contact
              </Link>
            </div>
          </div>
        </div>
    );

    if (pathname === "/") {
      return (
        <>
          <PublicWebsiteLanding onOpenLogin={() => setShowPublicLoginModal(true)} />
          {showPublicLoginModal && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
              onClick={() => setShowPublicLoginModal(false)}
            >
              <div
                className="relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-[28px]"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => setShowPublicLoginModal(false)}
                  aria-label="Close login modal"
                  className="absolute right-3.5 top-3.5 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/30 text-white hover:bg-black/50"
                >
                  <X className="h-4 w-4" />
                </button>
                {loginCard}
              </div>
            </div>
          )}
        </>
      );
    }

    return (
      <div className="flex min-h-[82vh] items-center justify-center px-4 py-8">
        {loginCard}
      </div>
    );
  }

  // Step 2: Farmer & Seller Profile Onboarding + Compulsory Live GPS Gate
  const needsProfileOnboarding =
    supabaseUser &&
    (!onboardingCompleted ||
      !farmerPhone ||
      farmerPhone.replace(/\D/g, "").length < 10);

  if (needsProfileOnboarding || (supabaseUser && !hasVerifiedGps)) {
    // Returning user whose profile is complete but live GPS hasn't been captured yet
    if (!needsProfileOnboarding && supabaseUser && !hasVerifiedGps) {
      return (
        <div className="flex min-h-[82vh] items-center justify-center px-4 py-6">
          <div className="w-full max-w-md overflow-hidden rounded-[28px] border border-[#DCE8D8] bg-white shadow-xl dark:border-[#26382E] dark:bg-[#15241C]">
            <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] px-5 py-4 text-white">
              <div className="flex min-w-0 items-center gap-3">
                <KisanLogo className="h-10 w-10 shrink-0" alt="MeKisan OS" glow={false} />
                <div className="min-w-0">
                  <h1 className="truncate text-base font-extrabold text-white">
                    Live GPS Required
                  </h1>
                  <p className="truncate text-xs text-[#DCEDC8]">
                    Mandatory for Buyers &amp; Sellers
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={signOutSupabase}
                className="flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/25"
              >
                <LogOut className="h-3.5 w-3.5" />
                {t.signOutBtn}
              </button>
            </div>
            <div className="space-y-4 p-5">
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs font-semibold leading-relaxed text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                📍 लॅटिट्यूड/लॉन्गिट्यूड GPS लोकेशन घेतल्याशिवाय तुम्ही Buyer म्हणून ऑर्डर करू शकणार नाही किंवा Seller म्हणून दुकान/उत्पादने लिस्ट करू शकणार नाही.
              </div>
              {gpsError && (
                <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                  {gpsError}
                </p>
              )}
              <button
                type="button"
                onClick={detectGpsLocation}
                disabled={gpsLoading}
                className="ios-btn-primary w-full bg-[#1B5E20] px-4 text-white shadow-card transition hover:bg-[#2E7D32] disabled:opacity-60 dark:bg-[#8BC34A] dark:text-[#0B120E]"
              >
                {gpsLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Navigation className="h-4 w-4" />
                )}
                <span>{gpsLoading ? t.detectingGps : t.useGps}</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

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

      if (!hasVerifiedGps || !location) {
        setFormErr(
          "Compulsory: Capture live GPS location using the button above before continuing. Buyers cannot order and Sellers cannot list without GPS."
        );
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
          loc: location,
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
                {t.villageGpsLabel} (Mandatory Live GPS)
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

              {hasVerifiedGps && location ? (
                <div className="rounded-xl border border-[#A5D6A7] bg-[#E8F5E9] px-3 py-2 text-xs font-medium leading-[1.4] text-[#1B5E20] dark:border-[#2E7D32] dark:bg-[#16221B] dark:text-[#8BC34A]">
                  <p>📍 {location.name}</p>
                  <p className="text-xs opacity-80">
                    Live GPS Verified: {location.lat.toFixed(4)}, {location.lon.toFixed(4)}
                  </p>
                </div>
              ) : (
                <p className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
                  ⚠️ GPS लोकेशन आवश्यक: खरेदी (Order) किंवा Seller लिस्टिंगसाठी थेट GPS लोकेशन घेणे बंधनकारक आहे.
                </p>
              )}

              {gpsError && (
                <p className="text-xs font-medium leading-[1.4] text-rose-700 dark:text-rose-300">
                  {gpsError}
                </p>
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
              disabled={savingForm || !acceptedBuyerTerms || !hasVerifiedGps}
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

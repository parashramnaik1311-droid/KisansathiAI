"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  Phone,
  LogOut,
  Loader2,
  KeyRound,
  Mail,
  Lock,
  User,
} from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { useKisan } from "@/context/KisanContext";

export default function SupabaseAuthBox({ compact = false }: { compact?: boolean }) {
  const { supabaseUser, supabaseConfigured, signOutSupabase, t } = useKisan();

  const [authTab, setAuthTab] = useState<"email" | "phone">("email");
  const [isSignUp, setIsSignUp] = useState(false);
  const [fullName, setFullName] = useState("");
  const [signupPhone, setSignupPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  if (!supabaseConfigured) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-[1.4] text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
        <p className="text-base font-semibold leading-[1.4]">{t.supabaseNotConfiguredTitle}</p>
        <p className="mt-1 text-xs font-normal leading-[1.4] opacity-90">{t.supabaseNotConfiguredDesc}</p>
      </div>
    );
  }

  if (supabaseUser) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#A5D6A7] bg-[#E8F5E9] px-3.5 py-3 text-xs leading-[1.4] dark:border-[#2E7D32] dark:bg-[#16221B]">
        <div className="flex min-w-0 items-center gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#1B5E20] dark:text-[#8BC34A]" />
          <div className="min-w-0">
            <p className="text-xs font-medium leading-[1.4] text-gray-500 dark:text-gray-400">
              {t.loggedInAsLabel}
            </p>
            <p className="truncate text-[15px] font-semibold leading-[1.4] text-[#1B5E20] dark:text-[#F1F5F2]">
              {supabaseUser.phone || supabaseUser.email || "MeKisan OS User"}
            </p>
          </div>
        </div>
        <button
          onClick={signOutSupabase}
          className="inline-flex shrink-0 items-center gap-1 rounded-[12px] bg-rose-600 px-3.5 py-2 text-xs font-semibold leading-[1.2] text-white shadow-sm"
        >
          <LogOut className="h-3.5 w-3.5" />
          {t.signOutBtn}
        </button>
      </div>
    );
  }

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = getSupabaseBrowserClient();
    if (!sb) return;
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      if (isSignUp) {
        const cleanName = fullName.trim();
        const phoneDigits = signupPhone.replace(/\D/g, "");
        if (cleanName.length < 2) {
          setErr(t.onboardingNameReq);
          setBusy(false);
          return;
        }
        if (phoneDigits.length < 10) {
          setErr(t.invalidMobileMsg);
          setBusy(false);
          return;
        }
        const cleanPhone10 = phoneDigits.slice(-10);
        const { data, error } = await sb.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback?app=buyer_seller`,
            data: {
              app_name: "kisan_os",
              app_role: "buyer_seller",
              full_name: cleanName,
              name: cleanName,
              farmer_phone: cleanPhone10,
              phone: cleanPhone10,
            },
          },
        });
        if (error) throw error;
        if (!data.session) {
          setMsg(t.accountCreatedMsg);
        }
      } else {
        const { error } = await sb.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
      }
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Authentication failed");
    } finally {
      setBusy(false);
    }
  };

  const sendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = getSupabaseBrowserClient();
    if (!sb) return;
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10) {
      setErr(t.invalidMobileMsg);
      return;
    }
    setBusy(true);
    setErr(null);
    setMsg(null);
    const formatted = digits.startsWith("91") ? `+${digits}` : `+91${digits.slice(-10)}`;
    const { error } = await sb.auth.signInWithOtp({
      phone: formatted,
      options: { data: { app_name: "kisan_os" } },
    });
    setBusy(false);
    if (error) setErr(error.message);
    else {
      setOtpSent(true);
      setMsg(t.otpSentMsg);
    }
  };

  const verifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = getSupabaseBrowserClient();
    if (!sb) return;
    const digits = phone.replace(/\D/g, "");
    const formatted = digits.startsWith("91") ? `+${digits}` : `+91${digits.slice(-10)}`;
    setBusy(true);
    setErr(null);
    const { error } = await sb.auth.verifyOtp({
      phone: formatted,
      token: otp.trim(),
      type: "sms",
    });
    setBusy(false);
    if (error) setErr(error.message);
  };

  const signInGoogle = async () => {
    const sb = getSupabaseBrowserClient();
    if (!sb) return;
    setBusy(true);
    setErr(null);
    const { error } = await sb.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?app=buyer_seller`,
        queryParams: { prompt: "select_account" },
      },
    });
    if (error) {
      setErr(error.message);
      setBusy(false);
    }
  };

  return (
    <div
      className={`rounded-2xl border border-[#DCE8D8] bg-[#F5F7F5] ${
        compact ? "p-3" : "p-4"
      } dark:border-[#26382E] dark:bg-[#16221B]`}
    >
      <p className="text-base font-semibold leading-[1.4] text-[#1B5E20] dark:text-[#8BC34A]">
        {t.signInTitle}
      </p>

      {/* Dedicated In-App Tabs: Email/Password (Independent of photoos.in) & Mobile OTP */}
      <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-xl bg-white p-1 dark:bg-[#0B120E]">
        <button
          type="button"
          onClick={() => {
            setAuthTab("email");
            setErr(null);
            setMsg(null);
          }}
          className={`rounded-lg py-2 text-xs font-semibold leading-[1.2] ${
            authTab === "email"
              ? "bg-[#1B5E20] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
              : "text-gray-600 dark:text-gray-300"
          }`}
        >
          {t.authTabEmail}
        </button>
        <button
          type="button"
          onClick={() => {
            setAuthTab("phone");
            setErr(null);
            setMsg(null);
          }}
          className={`rounded-lg py-2 text-xs font-semibold leading-[1.2] ${
            authTab === "phone"
              ? "bg-[#1B5E20] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
              : "text-gray-600 dark:text-gray-300"
          }`}
        >
          {t.authTabPhone}
        </button>
      </div>

      {authTab === "email" ? (
        <form onSubmit={handleEmailAuth} className="mt-2.5 space-y-2.5">
          {isSignUp && (
            <>
              <div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 dark:border-[#26382E] dark:bg-[#0B120E]">
                <User className="h-4 w-4 text-gray-500" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={t.farmerNamePlaceholder}
                  className="w-full bg-transparent text-[15px] font-normal leading-[1.45] focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 dark:border-[#26382E] dark:bg-[#0B120E]">
                <Phone className="h-4 w-4 text-gray-500" />
                <input
                  type="tel"
                  required
                  maxLength={10}
                  value={signupPhone}
                  onChange={(e) =>
                    setSignupPhone(e.target.value.replace(/\D/g, "").slice(0, 10))
                  }
                  placeholder={`${t.mobileLabel} (10)`}
                  className="w-full bg-transparent text-[15px] font-normal leading-[1.45] focus:outline-none"
                />
              </div>
            </>
          )}
          <div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 dark:border-[#26382E] dark:bg-[#0B120E]">
            <Mail className="h-4 w-4 text-gray-500" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t.emailLabel}
              className="w-full bg-transparent text-[15px] font-normal leading-[1.45] focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 dark:border-[#26382E] dark:bg-[#0B120E]">
            <Lock className="h-4 w-4 text-gray-500" />
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t.passwordLabel}
              className="w-full bg-transparent text-[15px] font-normal leading-[1.45] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="ios-btn-primary w-full bg-[#1B5E20] px-4 text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
          >
            {busy
              ? t.loadingLabel
              : isSignUp
              ? t.createAccountBtn
              : t.signInBtn}
          </button>
          <button
            type="button"
            onClick={() => {
              setIsSignUp((v) => !v);
              setErr(null);
              setMsg(null);
            }}
            className="w-full py-1 text-center text-xs font-medium leading-[1.4] text-[#2E7D32] underline dark:text-[#8BC34A]"
          >
            {isSignUp ? t.switchToSignIn : t.switchToSignUp}
          </button>
        </form>
      ) : !otpSent ? (
        <form onSubmit={sendOtp} className="mt-2.5 flex gap-2">
          <div className="flex flex-1 items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 dark:border-[#26382E] dark:bg-[#0B120E]">
            <Phone className="h-4 w-4 text-gray-500" />
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98XXXXXXXX"
              className="w-full bg-transparent text-[15px] font-normal leading-[1.45] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="ios-btn-primary shrink-0 bg-[#1B5E20] px-4 text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : t.otpSendBtn}
          </button>
        </form>
      ) : (
        <form onSubmit={verifyOtp} className="mt-2.5 flex gap-2">
          <div className="flex flex-1 items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 dark:border-[#26382E] dark:bg-[#0B120E]">
            <KeyRound className="h-4 w-4 text-gray-500" />
            <input
              type="text"
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              placeholder={t.otpPlaceholder}
              className="w-full bg-transparent text-[15px] font-normal leading-[1.45] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="ios-btn-primary shrink-0 bg-[#1B5E20] px-4 text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
          >
            {t.otpVerifyBtn}
          </button>
        </form>
      )}

      {!compact && (
        <div className="mt-3 border-t border-gray-200 pt-2.5 dark:border-[#26382E]">
          <button
            type="button"
            onClick={signInGoogle}
            disabled={busy}
            className="ios-btn-primary w-full border border-gray-200 bg-white px-4 text-gray-700 dark:border-[#26382E] dark:bg-[#0B120E] dark:text-gray-200"
          >
            {t.googleSignInBtn}
          </button>
          <p className="mt-1.5 text-xs font-normal leading-[1.4] text-gray-500 dark:text-gray-400">
            {t.googleOauthNote}
          </p>
        </div>
      )}

      {msg && (
        <p className="mt-2 text-xs font-medium leading-[1.4] text-emerald-700 dark:text-emerald-300">
          {msg}
        </p>
      )}
      {err && (
        <p className="mt-2 text-xs font-medium leading-[1.4] text-rose-600 dark:text-rose-400">
          {err}
        </p>
      )}

      {!compact && (
        <p className="mt-2.5 text-xs font-normal leading-[1.4] text-gray-500 dark:text-gray-400">
          {t.privacyConsentPrefix}{" "}
          <Link href="/privacy-policy" className="font-bold underline">
            {t.privacyPolicyTitle}
          </Link>{" "}
          &{" "}
          <Link href="/terms" className="font-bold underline">
            {t.termsTitle}
          </Link>
          .
        </p>
      )}
    </div>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Loader2, ShieldCheck, Sparkles } from "lucide-react";
import KisanLogo from "@/components/KisanLogo";
import PublicSiteHeader from "@/components/PublicSiteHeader";
import PublicSiteFooter from "@/components/PublicSiteFooter";
import SupabaseAuthBox from "@/components/SupabaseAuthBox";
import { useKisan } from "@/context/KisanContext";
import { getSupabaseBrowserClient } from "@/lib/supabase";

export default function LoginPage() {
  const router = useRouter();
  const { supabaseUser, supabaseConfigured, authLoading, t } = useKisan();
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginErr, setLoginErr] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && supabaseUser) {
      router.replace("/");
    }
  }, [authLoading, supabaseUser, router]);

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
    <div className="min-h-screen bg-[#F7FAF5] text-[#142815] dark:bg-[#060D09] dark:text-[#F1F5F2]">
      <PublicSiteHeader backToApp />

      <main className="mx-auto flex max-w-md flex-col items-center justify-center px-4 py-10">
        {!supabaseConfigured ? (
          <div className="w-full rounded-2xl border border-amber-300 bg-amber-50 p-6 text-center text-sm font-semibold text-amber-900">
            Authentication service is not configured yet.{" "}
            <Link href="/" className="underline font-black">
              Return to Website
            </Link>
          </div>
        ) : (
          <div className="w-full overflow-hidden rounded-[28px] border border-[#DCE8D8] bg-white shadow-xl dark:border-[#26382E] dark:bg-[#15241C]">
            <div className="bg-gradient-to-br from-[#14532D] via-[#226E2F] to-[#4F9A36] px-6 py-7 text-center text-white dark:from-[#0F2A1B] dark:via-[#163E28] dark:to-[#1F5638]">
              <KisanLogo className="mx-auto h-20 w-20" alt="MeKisan OS" glow={false} />
              <span className="mt-3 inline-block rounded-full bg-[#FDD835] px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#142815]">
                Buyer &amp; Seller App Sign In
              </span>
              <h1 className="mt-2 text-2xl font-black text-white">Me-Kisan OS</h1>
              <p className="mt-1 text-xs font-medium text-[#DCEDC8]">
                {t.welcomeTagline}
              </p>
            </div>

            <div className="space-y-4 p-6">
              <div className="space-y-2 rounded-2xl border border-[#DCE8D8] bg-[#F5F7F5] p-4 text-xs leading-relaxed dark:border-[#26382E] dark:bg-[#0B120E]">
                <p className="flex items-center gap-2 font-semibold text-[#1B5E20] dark:text-[#8BC34A]">
                  <Sparkles className="h-4 w-4 shrink-0" />
                  {t.loginFeatureLine1}
                </p>
                <p className="flex items-center gap-2 text-gray-700 dark:text-gray-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2E7D32] dark:text-[#8BC34A]" />
                  {t.loginFeatureLine2}
                </p>
                <p className="flex items-center gap-2 text-gray-700 dark:text-gray-300">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#2E7D32] dark:text-[#8BC34A]" />
                  {t.loginFeatureLine3}
                </p>
              </div>

              {loginErr && (
                <div className="flex items-center gap-2 rounded-xl bg-rose-50 p-3 text-xs font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{loginErr}</span>
                </div>
              )}

              <button
                type="button"
                onClick={startGoogleLogin}
                disabled={loginBusy}
                className="ios-btn-primary w-full border border-gray-200 bg-white px-4 text-[#142815] shadow-md transition hover:bg-gray-50 disabled:opacity-60 dark:border-[#26382E] dark:bg-[#0B120E] dark:text-white"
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
                <span className="bg-white px-3 text-xs font-medium uppercase text-gray-400 dark:bg-[#15241C]">
                  OR
                </span>
                <span className="h-px w-full bg-gray-200 dark:bg-[#26382E]" />
              </div>

              <SupabaseAuthBox compact />

              <p className="text-center text-xs text-gray-500 dark:text-gray-400">
                {t.privacyConsentPrefix}{" "}
                <Link href="/privacy-policy" className="font-bold text-[#1B5E20] underline dark:text-[#8BC34A]">
                  {t.privacyPolicyTitle}
                </Link>
                ,{" "}
                <Link href="/terms" className="font-bold text-[#1B5E20] underline dark:text-[#8BC34A]">
                  {t.termsTitle}
                </Link>
                {" & "}
                <Link href="/refund-policy" className="font-bold text-[#1B5E20] underline dark:text-[#8BC34A]">
                  Refund Policy
                </Link>
              </p>
            </div>
          </div>
        )}
      </main>

      <PublicSiteFooter />
    </div>
  );
}

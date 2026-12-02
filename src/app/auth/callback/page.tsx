"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, CheckCircle2, AlertTriangle } from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import KisanLogo from "@/components/KisanLogo";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [status, setStatus] = useState<"loading" | "done" | "error">("loading");
  const [message, setMessage] = useState("Completing MeKisan OS sign-in...");

  useEffect(() => {
    const sb = getSupabaseBrowserClient();
    if (!sb) {
      setStatus("error");
      setMessage("Supabase is not configured.");
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const errDesc = params.get("error_description");
    const appTarget = params.get("app");

    if (appTarget === "delivery_partner") {
      setStatus("error");
      setMessage("This login originated from Delivery Partner app. Please sign in on the Partner app directly.");
      return;
    }

    if (errDesc) {
      setStatus("error");
      setMessage(errDesc);
      return;
    }

    let active = true;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

    const { data: sub } = sb.auth.onAuthStateChange((_event: unknown, session: unknown) => {
      if (session && active) {
        if (fallbackTimer) clearTimeout(fallbackTimer);
        setStatus("done");
        setMessage("Signed in to MeKisan OS! Redirecting...");
        setTimeout(() => router.replace("/"), 300);
      }
    });

    const finish = async () => {
      try {
        const { data: initialData } = await sb.auth.getSession();
        if (initialData?.session && active) {
          setStatus("done");
          setMessage("Signed in to MeKisan OS! Redirecting...");
          setTimeout(() => router.replace("/"), 300);
          return;
        }

        if (code) {
          const { error } = await sb.auth.exchangeCodeForSession(code);
          if (error) {
            const { data: retryData } = await sb.auth.getSession();
            if (retryData?.session && active) {
              setStatus("done");
              setMessage("Signed in to MeKisan OS! Redirecting...");
              setTimeout(() => router.replace("/"), 300);
              return;
            }
            throw error;
          }
          if (active) {
            setStatus("done");
            setMessage("Signed in to MeKisan OS! Redirecting...");
            setTimeout(() => router.replace("/"), 300);
          }
          return;
        }

        fallbackTimer = setTimeout(async () => {
          const { data } = await sb.auth.getSession();
          if (data?.session && active) {
            setStatus("done");
            setMessage("Signed in to MeKisan OS! Redirecting...");
            setTimeout(() => router.replace("/"), 300);
          } else if (active) {
            setStatus("error");
            setMessage("Session not found. Please return and sign in again.");
          }
        }, 2500);
      } catch (err) {
        if (active) {
          setStatus("error");
          setMessage(err instanceof Error ? err.message : "Authentication callback failed");
        }
      }
    };

    finish();

    return () => {
      active = false;
      if (fallbackTimer) clearTimeout(fallbackTimer);
      sub.subscription.unsubscribe();
    };
  }, [router]);

  return (
    <div className="flex min-h-[70vh] items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-[24px] border border-[#DCE8D8] bg-[#F5F7F5] p-6 text-center dark:border-[#26382E] dark:bg-[#16221B]">
        <KisanLogo className="mx-auto mb-3 h-20 w-20" alt="MeKisan OS" glow={false} />
        {status === "loading" && (
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#1B5E20] dark:text-[#8BC34A]" />
        )}
        {status === "done" && (
          <CheckCircle2 className="mx-auto h-8 w-8 text-[#1B5E20] dark:text-[#8BC34A]" />
        )}
        {status === "error" && (
          <AlertTriangle className="mx-auto h-8 w-8 text-rose-600" />
        )}
        <p className="mt-3 text-xs font-extrabold">{message}</p>
        {status === "error" && (
          <button
            type="button"
            onClick={() => router.replace("/")}
            className="mt-4 w-full rounded-[12px] bg-[#1B5E20] py-3.5 text-[15px] sm:text-base font-semibold text-white dark:bg-[#8BC34A] dark:text-[#0B120E] min-h-[48px] leading-[1.2]"
          >
            Back to MeKisan OS Login
          </button>
        )}
      </div>
    </div>
  );
}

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

    const finish = async () => {
      try {
        if (code) {
          const { error } = await sb.auth.exchangeCodeForSession(code);
          if (error) throw error;
        } else {
          await sb.auth.getSession();
        }
        setStatus("done");
        setMessage("Signed in to MeKisan OS! Redirecting...");
        setTimeout(() => router.replace("/"), 500);
      } catch (err) {
        setStatus("error");
        setMessage(err instanceof Error ? err.message : "Authentication callback failed");
      }
    };

    finish();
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
      </div>
    </div>
  );
}

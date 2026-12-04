import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

let browserClient = null;

function cleanEnv(value) {
  if (!value) return "";
  return String(value)
    .replace(/\\n/g, "")
    .replace(/^['"\s]+|['"\s]+$/g, "")
    .trim();
}

export function getSupabaseEnv() {
  const url = cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const anonKey = cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const serviceKey = cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const validUrl =
    url.startsWith("https://") &&
    !url.includes("your-project") &&
    url.length > 15;
  const validAnon =
    Boolean(anonKey) && !anonKey.includes("your_supabase") && anonKey.length > 20;
  const validService =
    Boolean(serviceKey) &&
    !serviceKey.includes("your_supabase") &&
    serviceKey.length > 20;

  return {
    url,
    anonKey,
    serviceKey,
    isPublicConfigured: validUrl && validAnon,
    isAdminConfigured: validUrl && (validService || validAnon),
    hasServiceRole: validUrl && validService,
  };
}

export function getSupabaseBrowserClient() {
  if (typeof window === "undefined") return null;
  const { url, anonKey, isPublicConfigured } = getSupabaseEnv();
  if (!isPublicConfigured) return null;
  if (!browserClient) {
    browserClient = createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: "implicit",
        storageKey: "mekisan-buyer-seller-auth",
      },
    });
  }
  return browserClient;
}

export function getSupabaseAdminClient() {
  const { url, anonKey, serviceKey, hasServiceRole, isPublicConfigured } =
    getSupabaseEnv();
  if (hasServiceRole) {
    return createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  if (isPublicConfigured) {
    return createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return null;
}

export function getSupabaseUserClient(accessToken) {
  const { url, anonKey, isPublicConfigured } = getSupabaseEnv();
  if (!isPublicConfigured || !accessToken) return null;
  return createClient(url, anonKey, {
    global: {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function getAuthUserFromRequest(request) {
  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";
  if (!token) return { user: null, token: null };
  const client = getSupabaseUserClient(token);
  if (!client) return { user: null, token: null };
  try {
    const { data, error } = await client.auth.getUser(token);
    if (error || !data?.user) return { user: null, token: null };
    return { user: data.user, token };
  } catch {
    return { user: null, token: null };
  }
}

export function missingSupabaseResponse(context = "Database") {
  return NextResponse.json(
    {
      error: `${context} requires Supabase configuration.`,
      code: "NO_SUPABASE",
      details:
        "Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY in .env.local or Vercel Environment Variables, then run supabase/migrations/001_kisan_schema.sql.",
    },
    { status: 503 }
  );
}

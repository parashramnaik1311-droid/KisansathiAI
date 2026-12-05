import { NextResponse } from "next/server";
import { CURRENT_KISAN_APP_VERSION, evaluateAppSettingsRows } from "@/lib/appConfig";
import { getSupabaseAdminClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const rawApp = (searchParams.get("app") || "buyer").toLowerCase();
  const appKey = rawApp === "seller" ? "seller" : "buyer";
  const platform = searchParams.get("platform")?.toLowerCase() === "ios" ? "ios" : "android";
  const version = searchParams.get("version") || CURRENT_KISAN_APP_VERSION;
  const userId = searchParams.get("userId");
  const phone = searchParams.get("phone");
  const email = searchParams.get("email");

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      evaluateAppSettingsRows({
        appKey,
        appRow: null,
        defaultRow: null,
        platform,
        currentVersion: version,
        userId,
        phone,
        email,
      }),
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  try {
    const { data, error } = await supabase
      .from("app_system_settings")
      .select("*")
      .in("setting_key", ["default", appKey]);

    if (error) {
      return NextResponse.json(
        evaluateAppSettingsRows({
          appKey,
          appRow: null,
          defaultRow: null,
          platform,
          currentVersion: version,
          userId,
          phone,
          email,
        }),
        { headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    }

    const byKey = new Map();
    for (const row of data || []) {
      if (row?.setting_key) byKey.set(String(row.setting_key), row);
    }

    const evaluated = evaluateAppSettingsRows({
      appKey,
      appRow: byKey.get(appKey) || null,
      defaultRow: byKey.get("default") || null,
      platform,
      currentVersion: version,
      userId,
      phone,
      email,
    });

    return NextResponse.json(evaluated, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch {
    return NextResponse.json(
      evaluateAppSettingsRows({
        appKey,
        appRow: null,
        defaultRow: null,
        platform,
        currentVersion: version,
        userId,
        phone,
        email,
      }),
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }
}

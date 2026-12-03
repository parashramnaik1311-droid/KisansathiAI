import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import { syncUserSecurityProfile } from "@/lib/antiFraud";
import {
  getAuthUserFromRequest,
  getSupabaseAdminClient,
  missingSupabaseResponse,
} from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function POST(request) {
  const limit = checkRateLimit(request, { keyPrefix: "sec-profile-post", max: 30 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Security Profile");

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required.", code: "UNAUTHORIZED" }, { status: 401 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const deviceId = String(
      body?.device_fingerprint_id || request.headers.get("x-device-id") || ""
    ).trim();

    await syncUserSecurityProfile(supabase, {
      userId: user.id,
      phone: body?.phone || user.user_metadata?.farmer_phone || user.phone || "",
      email: user.email || body?.email || "",
      deviceId: deviceId || null,
      upiId: body?.upi_id || null,
      buyerTermsAccepted: Boolean(body?.buyer_terms_accepted),
      sellerTermsAccepted: Boolean(body?.seller_terms_accepted),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to sync security profile" },
      { status: 400 }
    );
  }
}

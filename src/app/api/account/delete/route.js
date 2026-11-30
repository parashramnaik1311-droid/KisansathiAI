import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import {
  getAuthUserFromRequest,
  getSupabaseAdminClient,
  getSupabaseEnv,
  missingSupabaseResponse,
} from "@/lib/supabase";

export async function POST(request) {
  const limit = checkRateLimit(request, { keyPrefix: "account-delete", max: 5 });
  if (limit.response) return limit.response;

  const { hasServiceRole } = getSupabaseEnv();
  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Account deletion");

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json(
      { error: "Sign in required to delete account.", code: "UNAUTHORIZED" },
      { status: 401 }
    );
  }

  try {
    // Delete/clean user-owned records safely
    await supabase.from("shop_reviews").delete().eq("farmer_user_id", user.id);
    await supabase.from("grade_certificates").delete().eq("farmer_user_id", user.id);
    await supabase.from("orders").delete().eq("farmer_user_id", user.id);
    await supabase.from("bookings").delete().eq("farmer_user_id", user.id);
    await supabase.from("agro_shops").delete().eq("owner_user_id", user.id);
    await supabase.from("providers").delete().eq("user_id", user.id);

    let authDeleted = false;
    if (hasServiceRole) {
      const { error: delErr } = await supabase.auth.admin.deleteUser(user.id);
      if (!delErr) authDeleted = true;
    }

    return NextResponse.json({
      ok: true,
      authDeleted,
      message: "User data and account deleted.",
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "Failed to delete account data.",
        code: "DELETE_ERROR",
        details: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    );
  }
}

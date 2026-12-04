import { NextResponse } from "next/server";
import {
  getAuthUserFromRequest,
  getSupabaseAdminClient,
  getSupabaseEnv,
  getSupabaseUserClient,
} from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const { user, token } = await getAuthUserFromRequest(request);
  const { hasServiceRole } = getSupabaseEnv();
  const supabase = hasServiceRole
    ? getSupabaseAdminClient()
    : token
    ? getSupabaseUserClient(token)
    : getSupabaseAdminClient();

  if (!supabase) {
    return NextResponse.json({ notifications: [] });
  }

  const { searchParams } = new URL(request.url);
  const role = searchParams.get("role") || "all";

  try {
    let q = supabase
      .from("app_notifications")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(40);

    if (user?.id) {
      q = q.or(`target_user_id.eq.${user.id},target_user_id.is.null`);
    } else {
      q = q.is("target_user_id", null).in("target_role", ["all", "buyer"]);
    }

    const { data, error } = await q;
    if (error) {
      return NextResponse.json({ notifications: [] });
    }

    const rows = (Array.isArray(data) ? data : []).filter((n) => {
      if (n.target_user_id && user?.id && n.target_user_id === user.id) return true;
      if (n.target_role === "all") return true;
      if (role === "seller") return n.target_role === "seller" || n.target_role === "buyer";
      if (role === "buyer") return n.target_role === "buyer";
      return n.target_role !== "partner";
    });

    return NextResponse.json({ notifications: rows });
  } catch {
    return NextResponse.json({ notifications: [] });
  }
}

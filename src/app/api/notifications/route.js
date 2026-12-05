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

    const [notifRes, readsRes] = await Promise.all([
      q,
      user?.id
        ? supabase
            .from("app_notification_reads")
            .select("notification_id, read_at")
            .eq("user_id", user.id)
        : Promise.resolve({ data: [], error: null }),
    ]);

    const { data, error } = notifRes;
    if (error) {
      return NextResponse.json({ notifications: [] });
    }

    const readMap = new Map();
    if (!readsRes.error && Array.isArray(readsRes.data)) {
      for (const r of readsRes.data) {
        if (r?.notification_id) {
          readMap.set(String(r.notification_id), String(r.read_at || ""));
        }
      }
    }

    const rows = (Array.isArray(data) ? data : [])
      .filter((n) => {
        if (n.target_user_id && user?.id && n.target_user_id === user.id) return true;
        if (n.target_role === "all") return true;
        if (role === "seller") return n.target_role === "seller" || n.target_role === "buyer";
        if (role === "buyer") return n.target_role === "buyer";
        return n.target_role !== "partner";
      })
      .map((n) => {
        const nid = String(n.id);
        const readAt = readMap.get(nid) || null;
        const directRead = Boolean(n.target_user_id && user?.id && n.target_user_id === user.id && n.is_read);
        return {
          ...n,
          is_read: Boolean(readAt || directRead),
          read_at: readAt || (directRead ? n.read_at || null : null),
        };
      });

    return NextResponse.json({ notifications: rows });
  } catch {
    return NextResponse.json({ notifications: [] });
  }
}

export async function POST(request) {
  const { user, token } = await getAuthUserFromRequest(request);
  if (!user?.id) {
    return NextResponse.json({ ok: true, localOnly: true });
  }

  const { hasServiceRole } = getSupabaseEnv();
  const supabase = hasServiceRole
    ? getSupabaseAdminClient()
    : token
    ? getSupabaseUserClient(token)
    : getSupabaseAdminClient();

  if (!supabase) {
    return NextResponse.json({ ok: true, localOnly: true });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const action = body?.action === "mark_all_read" ? "mark_all_read" : "mark_read";
    const role = String(body?.role || "all");
    const now = new Date().toISOString();

    if (action === "mark_all_read") {
      let q = supabase
        .from("app_notifications")
        .select("id, target_user_id, target_role")
        .or(`target_user_id.is.null,target_user_id.eq.${user.id}`)
        .order("created_at", { ascending: false })
        .limit(120);

      const { data: rows } = await q;
      const matching = (Array.isArray(rows) ? rows : []).filter((n) => {
        if (n.target_user_id === user.id) return true;
        if (n.target_role === "all") return true;
        if (role === "seller") return n.target_role === "seller" || n.target_role === "buyer";
        if (role === "buyer") return n.target_role === "buyer";
        return n.target_role !== "partner";
      });

      const ids = matching.map((r) => String(r.id)).filter(Boolean);
      if (ids.length > 0) {
        await supabase
          .from("app_notification_reads")
          .upsert(
            ids.map((nid) => ({
              notification_id: nid,
              user_id: user.id,
              read_at: now,
            })),
            { onConflict: "notification_id,user_id" }
          )
          .catch(() => {});
      }

      await supabase
        .from("app_notifications")
        .update({ is_read: true, read_at: now, read_by: user.id })
        .eq("target_user_id", user.id)
        .catch(() => {});

      return NextResponse.json({ ok: true, markedCount: ids.length });
    }

    const rawId = String(body?.notificationId || "").replace(/^adm:/, "").trim();
    if (!rawId) {
      return NextResponse.json({ ok: true });
    }

    await supabase
      .from("app_notification_reads")
      .upsert(
        { notification_id: rawId, user_id: user.id, read_at: now },
        { onConflict: "notification_id,user_id" }
      )
      .catch(() => {});

    await supabase
      .from("app_notifications")
      .update({ is_read: true, read_at: now, read_by: user.id })
      .eq("id", rawId)
      .eq("target_user_id", user.id)
      .catch(() => {});

    return NextResponse.json({ ok: true, id: rawId });
  } catch {
    return NextResponse.json({ ok: true });
  }
}

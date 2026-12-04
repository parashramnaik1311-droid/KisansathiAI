import { NextResponse } from "next/server";

function formatBlockMessage(params) {
  const { strikeCount, blockedUntil, permanent, reason } = params;
  const why = reason ? ` Reason: ${reason}.` : "";
  if (permanent || strikeCount >= 3) {
    return `Me-Kisan OS Lifetime Block (Strike 3/3): Your account is permanently blocked due to repeated fraud / suspicious activity.${why}`;
  }
  const untilLabel = blockedUntil
    ? new Date(blockedUntil).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : strikeCount >= 2
    ? "7 days"
    : "1 day";
  const durationLabel = strikeCount >= 2 ? "7 Days" : "1 Day";
  return `Me-Kisan OS Warning ${Math.max(1, strikeCount)}/3: Account temporarily blocked for ${durationLabel} (until ${untilLabel}) due to suspicious / fraud activity.${why}`;
}

export async function checkAccountSuspension({ supabase, user, shopId = null }) {
  let strikeCount = 0;
  let blockedUntil = null;
  let permanent = false;
  let reason = null;

  const meta = user?.user_metadata || {};
  if (meta) {
    strikeCount = Math.max(strikeCount, Number(meta.fraud_strike_count || 0));
    if (meta.blocked_until) blockedUntil = String(meta.blocked_until);
    if (meta.is_permanently_blocked) permanent = true;
    if (meta.suspension_reason) reason = String(meta.suspension_reason);
  }

  if (supabase && user?.id) {
    try {
      const { data: sec } = await supabase
        .from("user_security_profiles")
        .select("fraud_strike_count, blocked_until, is_permanently_blocked, suspension_reason")
        .eq("user_id", user.id)
        .maybeSingle();
      if (sec) {
        strikeCount = Math.max(strikeCount, Number(sec.fraud_strike_count || 0));
        if (sec.blocked_until && (!blockedUntil || sec.blocked_until > blockedUntil)) {
          blockedUntil = sec.blocked_until;
        }
        if (sec.is_permanently_blocked) permanent = true;
        if (sec.suspension_reason) reason = sec.suspension_reason;
      }
    } catch {
      // Ignore before 019 migration runs
    }
  }

  if (supabase && shopId) {
    try {
      const { data: shop } = await supabase
        .from("agro_shops")
        .select("fraud_strike_count, blocked_until, is_permanently_blocked, suspension_reason")
        .eq("id", shopId)
        .maybeSingle();
      if (shop) {
        strikeCount = Math.max(strikeCount, Number(shop.fraud_strike_count || 0));
        if (shop.blocked_until && (!blockedUntil || shop.blocked_until > blockedUntil)) {
          blockedUntil = shop.blocked_until;
        }
        if (shop.is_permanently_blocked) permanent = true;
        if (shop.suspension_reason) reason = shop.suspension_reason;
      }
    } catch {
      // Ignore before 019 migration runs
    }
  }

  const activeTemp = Boolean(blockedUntil && new Date(blockedUntil).getTime() > Date.now());
  if (!permanent && !activeTemp) {
    return { blocked: false, strikeCount, blockedUntil, permanent: false, reason };
  }

  const message = formatBlockMessage({ strikeCount, blockedUntil, permanent, reason });
  return {
    blocked: true,
    strikeCount,
    blockedUntil,
    permanent,
    reason,
    response: NextResponse.json(
      {
        error: message,
        code: "ACCOUNT_SUSPENDED",
        strikeCount,
        blockedUntil,
        permanent,
        reason,
      },
      { status: 403 }
    ),
  };
}

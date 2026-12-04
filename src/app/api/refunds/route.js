import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import { decryptSensitiveValue, encryptSensitiveValue } from "@/lib/crypto";
import {
  getAuthUserFromRequest,
  getSupabaseAdminClient,
  missingSupabaseResponse,
} from "@/lib/supabase";

export const dynamic = "force-dynamic";

const ALLOWED_REASONS = new Set(["DAMAGED_ITEM", "WRONG_ITEM", "MISSING_ITEM"]);
const RETURN_WINDOW_DAYS = 7;
const RETURN_WINDOW_MS = RETURN_WINDOW_DAYS * 24 * 60 * 60 * 1000;

function isMissingTable(err) {
  if (!err) return false;
  const code = String(err.code || "").toUpperCase();
  if (code === "PGRST205" || code === "42P01") return true;
  const msg = String(err.message || "").toLowerCase();
  return msg.includes("does not exist") || msg.includes("schema cache") || msg.includes("could not find");
}

async function readFallbackRefunds(supabase, userId) {
  try {
    const { data } = await supabase.auth.admin.getUserById(userId);
    const enc = data?.user?.app_metadata?.buyer_refunds_enc;
    if (typeof enc !== "string" || !enc) return [];
    const dec = decryptSensitiveValue(enc);
    const parsed = dec ? JSON.parse(dec) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeFallbackRefunds(supabase, userId, items) {
  try {
    const { data } = await supabase.auth.admin.getUserById(userId);
    const existingMeta =
      data?.user?.app_metadata && typeof data.user.app_metadata === "object"
        ? data.user.app_metadata
        : {};
    await supabase.auth.admin.updateUserById(userId, {
      app_metadata: {
        ...existingMeta,
        buyer_refunds_enc: encryptSensitiveValue(JSON.stringify(items.slice(0, 40))),
      },
    });
  } catch {}
}

export async function GET(request) {
  const limit = checkRateLimit(request, { keyPrefix: "refunds-get", max: 60 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Refunds");

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required.", code: "UNAUTHORIZED" }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("order_refund_requests")
    .select("*")
    .eq("buyer_user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error && isMissingTable(error)) {
    const fallback = await readFallbackRefunds(supabase, user.id);
    return NextResponse.json({ refunds: fallback });
  }
  if (error) {
    return NextResponse.json({ error: error.message, refunds: [] }, { status: 500 });
  }

  return NextResponse.json({ refunds: Array.isArray(data) ? data : [] });
}

export async function POST(request) {
  const limit = checkRateLimit(request, { keyPrefix: "refunds-post", max: 15 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Refunds");

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required.", code: "UNAUTHORIZED" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const orderId = String(body?.order_id || "").trim();
    const reasonCode = String(body?.reason_code || "").trim().toUpperCase();
    const description = String(body?.description || "").trim();
    const proofPhotoUrl = String(body?.proof_photo_url || "").trim();

    if (!orderId) {
      return NextResponse.json({ error: "order_id is required.", code: "VALIDATION_ERROR" }, { status: 400 });
    }
    if (!ALLOWED_REASONS.has(reasonCode)) {
      return NextResponse.json(
        {
          error:
            "Refunds are strictly restricted to DAMAGED_ITEM, WRONG_ITEM, or MISSING_ITEM.",
          code: "INVALID_REFUND_REASON",
        },
        { status: 400 }
      );
    }
    if (
      !proofPhotoUrl ||
      (!proofPhotoUrl.startsWith("data:image/") && !proofPhotoUrl.startsWith("http"))
    ) {
      return NextResponse.json(
        {
          error: "Mandatory photo proof upload is required for refund/return requests.",
          code: "PROOF_PHOTO_REQUIRED",
        },
        { status: 400 }
      );
    }

    const { data: order, error: ordErr } = await supabase
      .from("orders")
      .select("id, order_code, farmer_user_id, total_amount, status, delivery_status, order_status, delivered_at, updated_at, created_at")
      .eq("id", orderId)
      .single();

    if (ordErr || !order) {
      return NextResponse.json({ error: "Order not found.", code: "NOT_FOUND" }, { status: 404 });
    }
    if (order.farmer_user_id && order.farmer_user_id !== user.id) {
      return NextResponse.json({ error: "Forbidden.", code: "FORBIDDEN" }, { status: 403 });
    }

    const isDelivered =
      order.status === "delivered" ||
      order.delivery_status === "delivered" ||
      order.order_status === "delivered";
    if (!isDelivered) {
      return NextResponse.json(
        {
          error: "Photo-proof refund requests can only be submitted after order delivery.",
          code: "ORDER_NOT_DELIVERED",
        },
        { status: 409 }
      );
    }

    const deliveredRef = order.delivered_at || order.updated_at || order.created_at;
    const deliveredMs = deliveredRef ? new Date(deliveredRef).getTime() : 0;
    if (Number.isFinite(deliveredMs) && deliveredMs > 0 && Date.now() - deliveredMs > RETURN_WINDOW_MS) {
      return NextResponse.json(
        {
          error: `Return & Refund Policy allows requests strictly within ${RETURN_WINDOW_DAYS} days of delivery.`,
          code: "RETURN_WINDOW_EXPIRED",
        },
        { status: 409 }
      );
    }

    const refundPayload = {
      order_id: order.id,
      buyer_user_id: user.id,
      reason_code: reasonCode,
      description: description || null,
      proof_photo_url: proofPhotoUrl,
      refund_amount: Number(order.total_amount || 0),
      status: "pending",
    };

    const { data: inserted, error: insErr } = await supabase
      .from("order_refund_requests")
      .insert(refundPayload)
      .select("*")
      .single();

    if (insErr && isMissingTable(insErr)) {
      const prev = await readFallbackRefunds(supabase, user.id);
      if (prev.some((r) => r.order_id === order.id && r.status !== "rejected")) {
        return NextResponse.json(
          { error: "A refund request already exists for this order.", code: "DUPLICATE_REFUND" },
          { status: 409 }
        );
      }
      const row = {
        id: `ref-${Date.now().toString(36)}`,
        ...refundPayload,
        created_at: new Date().toISOString(),
      };
      await writeFallbackRefunds(supabase, user.id, [row, ...prev]);
      return NextResponse.json({ ok: true, refund: row }, { status: 201 });
    }

    if (insErr) {
      return NextResponse.json(
        { error: insErr.message || "Failed to create refund request.", code: "DB_ERROR" },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, refund: inserted }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid refund payload" },
      { status: 400 }
    );
  }
}

import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import {
  getAuthUserFromRequest,
  getSupabaseAdminClient,
  missingSupabaseResponse,
} from "@/lib/supabase";

export async function POST(request) {
  const limit = checkRateLimit(request, { keyPrefix: "shop-reviews", max: 10 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Shop reviews");

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json(
      { error: "Sign in required to submit a verified shop review.", code: "UNAUTHORIZED" },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    const shop_id = String(body?.shop_id || "").trim();
    const order_id = body?.order_id ? String(body.order_id).trim() : null;
    const contact_logged = Boolean(body?.contact_logged);
    const rating = Number(body?.rating);
    const comment = String(body?.comment || "").trim().slice(0, 400);

    if (!shop_id || !Number.isInteger(rating) || rating < 1 || rating > 5) {
      return NextResponse.json(
        { error: "Valid shop_id and integer rating 1-5 are required.", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    if (!order_id && !contact_logged) {
      return NextResponse.json(
        {
          error: "Reviews are only allowed after placing an order or contacting the shop.",
          code: "REVIEW_NOT_ELIGIBLE",
        },
        { status: 403 }
      );
    }

    if (order_id) {
      const { data: ord } = await supabase
        .from("orders")
        .select("id, farmer_user_id, shop_id")
        .eq("id", order_id)
        .single();
      if (!ord || ord.shop_id !== shop_id || (ord.farmer_user_id && ord.farmer_user_id !== user.id)) {
        return NextResponse.json(
          { error: "Order does not match farmer/shop.", code: "FORBIDDEN" },
          { status: 403 }
        );
      }
    }

    const { data, error } = await supabase
      .from("shop_reviews")
      .insert({
        shop_id,
        farmer_user_id: user.id,
        order_id,
        contact_logged,
        rating,
        comment,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json(
        { error: "Failed to save review", code: "DB_ERROR", details: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, review: data }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: "Invalid review payload", code: "BAD_REQUEST", details: String(err) },
      { status: 400 }
    );
  }
}

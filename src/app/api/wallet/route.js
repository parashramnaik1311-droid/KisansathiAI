import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import {
  getAuthUserFromRequest,
  getSupabaseAdminClient,
  missingSupabaseResponse,
} from "@/lib/supabase";
import { getBuyerWalletState } from "@/lib/walletStore";
import { getRazorpayConfig } from "@/lib/razorpay";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const limit = checkRateLimit(request, { keyPrefix: "buyer-wallet-get", max: 60 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Buyer Wallet");

  const rzpCfg = getRazorpayConfig();
  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json({
      balance: 0,
      transactions: [],
      withdrawable: false,
      razorpayConfigured: rzpCfg.configured,
      razorpayMode: rzpCfg.mode,
    });
  }

  const wallet = await getBuyerWalletState(supabase, user.id);
  return NextResponse.json({
    balance: wallet.balance,
    transactions: wallet.transactions,
    withdrawable: false,
    razorpayConfigured: rzpCfg.configured,
    razorpayMode: rzpCfg.mode,
  });
}

export async function POST(request) {
  const limit = checkRateLimit(request, { keyPrefix: "buyer-wallet-post", max: 20 });
  if (!limit.allowed) return limit.response;

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required.", code: "UNAUTHORIZED" }, { status: 401 });
  }

  return NextResponse.json(
    {
      error:
        "Buyer Wallet only receives automatic order refunds and cannot be manually topped up or withdrawn. Use your balance directly on your next Market order.",
      code: "BUYER_WALLET_REFUND_ONLY",
    },
    { status: 403 }
  );
}

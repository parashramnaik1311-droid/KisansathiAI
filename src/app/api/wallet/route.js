import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import {
  getAuthUserFromRequest,
  getSupabaseAdminClient,
  missingSupabaseResponse,
} from "@/lib/supabase";
import { getBuyerWalletState } from "@/lib/walletStore";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const limit = checkRateLimit(request, { keyPrefix: "buyer-wallet-get", max: 60 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Buyer Wallet");

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ balance: 0, transactions: [], withdrawable: false });
  }

  const wallet = await getBuyerWalletState(supabase, user.id);
  return NextResponse.json({
    balance: wallet.balance,
    transactions: wallet.transactions,
    withdrawable: false,
  });
}

export async function POST() {
  return NextResponse.json(
    {
      error: "Buyer wallet balance cannot be withdrawn. Use it to pay for your next Market order.",
      code: "WITHDRAWAL_NOT_ALLOWED",
    },
    { status: 403 }
  );
}

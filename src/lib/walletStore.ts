import type { SupabaseClient } from "@supabase/supabase-js";
import {
  decryptSensitiveValue,
  encryptSensitiveValue,
  maskBankAccountNumber,
  maskBankIfsc,
} from "./crypto";
import { hashBankAccountNumber, syncUserSecurityProfile } from "./antiFraud";

export interface BuyerWalletTransaction {
  id: string;
  order_id: string | null;
  tx_type: "refund_credit" | "order_debit" | "referral_credit";
  amount: number;
  note: string | null;
  created_at: string;
}

export interface SellerBankEncryptedRecord {
  account_holder_enc: string;
  account_number_enc: string;
  ifsc_enc: string;
  bank_name_enc: string | null;
  updated_at: string;
}

export interface SellerWithdrawalRecord {
  id: string;
  amount: number;
  bank_account_holder: string;
  bank_account_number_masked: string;
  bank_ifsc_masked: string;
  bank_name: string | null;
  reference_id: string;
  status: "pending" | "processing" | "completed" | "failed";
  created_at: string;
  transferred_at: string | null;
}

function isMissingTableErr(err?: { message?: string; code?: string } | null): boolean {
  if (!err) return false;
  const code = String(err.code || "").toUpperCase();
  if (code === "PGRST205" || code === "42P01") return true;
  const msg = String(err.message || "").toLowerCase();
  return msg.includes("does not exist") || msg.includes("schema cache") || msg.includes("could not find");
}

function decodeEncryptedJson<T>(encStr: unknown, fallback: T): T {
  if (typeof encStr !== "string" || !encStr.trim()) return fallback;
  try {
    const plain = decryptSensitiveValue(encStr);
    if (!plain) return fallback;
    return JSON.parse(plain) as T;
  } catch {
    return fallback;
  }
}

function encodeEncryptedJson(val: unknown): string | null {
  return encryptSensitiveValue(JSON.stringify(val));
}

async function getAdminAppMeta(supabase: SupabaseClient, userId: string): Promise<Record<string, unknown>> {
  try {
    const { data } = await supabase.auth.admin.getUserById(userId);
    return (data?.user?.app_metadata && typeof data.user.app_metadata === "object"
      ? data.user.app_metadata
      : {}) as Record<string, unknown>;
  } catch {
    return {};
  }
}

async function patchAdminAppMeta(
  supabase: SupabaseClient,
  userId: string,
  patch: Record<string, unknown>
) {
  try {
    const existing = await getAdminAppMeta(supabase, userId);
    await supabase.auth.admin.updateUserById(userId, {
      app_metadata: {
        ...existing,
        ...patch,
      },
    });
  } catch {}
}

/** Reconciles any cancelled prepaid orders into buyer wallet idempotently, then returns balance + history. */
export async function getBuyerWalletState(
  supabase: SupabaseClient,
  userId: string
): Promise<{ balance: number; transactions: BuyerWalletTransaction[] }> {
  let useMetaFallback = false;
  let txs: BuyerWalletTransaction[] = [];

  const { data: rows, error } = await supabase
    .from("buyer_wallet_transactions")
    .select("id, order_id, tx_type, amount, note, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error && isMissingTableErr(error)) {
    useMetaFallback = true;
    const meta = await getAdminAppMeta(supabase, userId);
    txs = decodeEncryptedJson<BuyerWalletTransaction[]>(meta.buyer_wallet_enc, []);
  } else if (!error && Array.isArray(rows)) {
    txs = rows.map((r) => ({
      id: String(r.id),
      order_id: r.order_id ? String(r.order_id) : null,
      tx_type:
        r.tx_type === "order_debit"
          ? "order_debit"
          : r.tx_type === "referral_credit"
          ? "referral_credit"
          : "refund_credit",
      amount: Number(r.amount || 0),
      note: r.note ? String(r.note) : null,
      created_at: String(r.created_at),
    }));
  }

  // Reconcile any cancelled/rejected prepaid orders that have not yet been refunded to wallet
  try {
    let cancelledPrepaid: Array<Record<string, unknown>> = [];
    const primaryRes = await supabase
      .from("orders")
      .select("id, order_code, total_amount, cancellation_fee, payment_collected, status")
      .eq("farmer_user_id", userId)
      .in("status", ["cancelled", "rejected"])
      .eq("payment_collected", true);
    if (!primaryRes.error && Array.isArray(primaryRes.data)) {
      cancelledPrepaid = primaryRes.data;
    } else {
      const fallbackRes = await supabase
        .from("orders")
        .select("id, order_code, total_amount, payment_collected, status")
        .eq("farmer_user_id", userId)
        .in("status", ["cancelled", "rejected"])
        .eq("payment_collected", true);
      cancelledPrepaid = Array.isArray(fallbackRes.data) ? fallbackRes.data : [];
    }

    const creditedOrderIds = new Set(
      txs.filter((t) => t.tx_type === "refund_credit" && t.order_id).map((t) => t.order_id)
    );

    for (const ord of cancelledPrepaid || []) {
      const rawAmt = Number(ord.total_amount || 0);
      const feeAmt = Math.max(0, Number(ord.cancellation_fee || 0));
      const amt = Math.max(0, Math.round((rawAmt - feeAmt) * 100) / 100);
      const ordId = String(ord.id || "");
      if (amt <= 0 || !ordId || creditedOrderIds.has(ordId)) continue;
      const inserted = await creditBuyerWalletRefund(supabase, {
        userId,
        orderId: ordId,
        amount: amt,
        note: `Refund for cancelled order #${String(ord.order_code || ordId.slice(0, 6))}`,
      });
      if (inserted) {
        txs = [inserted, ...txs];
      }
    }
  } catch {}

  let balance = 0;
  for (const tx of txs) {
    if (tx.tx_type === "refund_credit" || tx.tx_type === "referral_credit") balance += Number(tx.amount || 0);
    else if (tx.tx_type === "order_debit") balance -= Number(tx.amount || 0);
  }
  balance = Math.max(0, Math.round(balance * 100) / 100);

  if (useMetaFallback && txs.length > 0) {
    txs.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }

  return { balance, transactions: txs };
}

export async function creditBuyerWalletRefund(
  supabase: SupabaseClient,
  params: { userId: string; orderId: string; amount: number; note: string }
): Promise<BuyerWalletTransaction | null> {
  const amt = Math.round(Number(params.amount || 0) * 100) / 100;
  if (!params.userId || !params.orderId || amt <= 0) return null;

  const { data: existing } = await supabase
    .from("buyer_wallet_transactions")
    .select("id")
    .eq("order_id", params.orderId)
    .eq("tx_type", "refund_credit")
    .maybeSingle();

  if (existing) return null;

  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from("buyer_wallet_transactions")
    .insert({
      user_id: params.userId,
      order_id: params.orderId,
      tx_type: "refund_credit",
      amount: amt,
      note: params.note,
      created_at: nowIso,
    })
    .select("id, order_id, tx_type, amount, note, created_at")
    .single();

  if (!error && data) {
    return {
      id: String(data.id),
      order_id: data.order_id ? String(data.order_id) : null,
      tx_type: "refund_credit",
      amount: Number(data.amount),
      note: data.note || null,
      created_at: String(data.created_at),
    };
  }

  if (isMissingTableErr(error)) {
    const meta = await getAdminAppMeta(supabase, params.userId);
    const prev = decodeEncryptedJson<BuyerWalletTransaction[]>(meta.buyer_wallet_enc, []);
    if (prev.some((t) => t.order_id === params.orderId && t.tx_type === "refund_credit")) {
      return null;
    }
    const tx: BuyerWalletTransaction = {
      id: `bw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      order_id: params.orderId,
      tx_type: "refund_credit",
      amount: amt,
      note: params.note,
      created_at: nowIso,
    };
    await patchAdminAppMeta(supabase, params.userId, {
      buyer_wallet_enc: encodeEncryptedJson([tx, ...prev].slice(0, 60)),
    });
    return tx;
  }

  return null;
}

export async function debitBuyerWalletForOrder(
  supabase: SupabaseClient,
  params: { userId: string; orderId?: string | null; amount: number; note: string }
): Promise<{ ok: boolean; balanceAfter: number; error?: string }> {
  const amt = Math.round(Number(params.amount || 0) * 100) / 100;
  if (!params.userId || amt <= 0) {
    return { ok: false, balanceAfter: 0, error: "Invalid wallet payment amount." };
  }

  const state = await getBuyerWalletState(supabase, params.userId);
  if (state.balance < amt) {
    return {
      ok: false,
      balanceAfter: state.balance,
      error: `Insufficient wallet balance (₹${state.balance} available, ₹${amt} required).`,
    };
  }

  const nowIso = new Date().toISOString();
  const { error } = await supabase.from("buyer_wallet_transactions").insert({
    user_id: params.userId,
    order_id: params.orderId || null,
    tx_type: "order_debit",
    amount: amt,
    note: params.note,
    created_at: nowIso,
  });

  if (!error) {
    return { ok: true, balanceAfter: Math.max(0, Math.round((state.balance - amt) * 100) / 100) };
  }

  if (isMissingTableErr(error)) {
    const meta = await getAdminAppMeta(supabase, params.userId);
    const prev = decodeEncryptedJson<BuyerWalletTransaction[]>(meta.buyer_wallet_enc, []);
    const tx: BuyerWalletTransaction = {
      id: `bw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      order_id: params.orderId || null,
      tx_type: "order_debit",
      amount: amt,
      note: params.note,
      created_at: nowIso,
    };
    await patchAdminAppMeta(supabase, params.userId, {
      buyer_wallet_enc: encodeEncryptedJson([tx, ...prev].slice(0, 60)),
    });
    return { ok: true, balanceAfter: Math.max(0, Math.round((state.balance - amt) * 100) / 100) };
  }

  return { ok: false, balanceAfter: state.balance, error: error.message };
}

export async function creditBuyerWalletTopup(
  supabase: SupabaseClient,
  params: { userId: string; amount: number; paymentId: string; orderId?: string }
): Promise<BuyerWalletTransaction | null> {
  const amt = Math.round(Number(params.amount || 0) * 100) / 100;
  const pid = String(params.paymentId || "").trim();
  if (!params.userId || !pid || !Number.isFinite(amt) || amt <= 0) return null;

  const note = `Razorpay Wallet Top-up • ${pid}`;
  const state = await getBuyerWalletState(supabase, params.userId);
  if (state.transactions.some((t) => t.note?.includes(pid))) {
    return null;
  }

  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from("buyer_wallet_transactions")
    .insert({
      user_id: params.userId,
      order_id: null,
      tx_type: "refund_credit",
      amount: amt,
      note,
      created_at: nowIso,
    })
    .select("id, order_id, tx_type, amount, note, created_at")
    .single();

  if (!error && data) {
    return {
      id: String(data.id),
      order_id: null,
      tx_type: "refund_credit",
      amount: Number(data.amount),
      note: data.note || note,
      created_at: String(data.created_at),
    };
  }

  if (isMissingTableErr(error)) {
    const meta = await getAdminAppMeta(supabase, params.userId);
    const prev = decodeEncryptedJson<BuyerWalletTransaction[]>(meta.buyer_wallet_enc, []);
    if (prev.some((t) => t.note?.includes(pid))) return null;
    const tx: BuyerWalletTransaction = {
      id: `bw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      order_id: null,
      tx_type: "refund_credit",
      amount: amt,
      note,
      created_at: nowIso,
    };
    await patchAdminAppMeta(supabase, params.userId, {
      buyer_wallet_enc: encodeEncryptedJson([tx, ...prev].slice(0, 60)),
    });
    return tx;
  }

  return null;
}

export async function getSellerBankDetails(
  supabase: SupabaseClient,
  userId: string
): Promise<{
  bankConfigured: boolean;
  bankSummary: {
    account_holder: string;
    account_number_masked: string;
    ifsc_masked: string;
    bank_name: string | null;
  } | null;
}> {
  let rec: SellerBankEncryptedRecord | null = null;
  const { data, error } = await supabase
    .from("seller_bank_accounts")
    .select("account_holder_enc, account_number_enc, ifsc_enc, bank_name_enc, updated_at")
    .eq("user_id", userId)
    .maybeSingle();

  if (error && isMissingTableErr(error)) {
    const meta = await getAdminAppMeta(supabase, userId);
    rec = decodeEncryptedJson<SellerBankEncryptedRecord | null>(meta.seller_bank_enc, null);
  } else if (!error && data) {
    rec = data as SellerBankEncryptedRecord;
  }

  if (!rec) {
    return { bankConfigured: false, bankSummary: null };
  }

  const holder = decryptSensitiveValue(rec.account_holder_enc);
  const accMasked = maskBankAccountNumber(rec.account_number_enc);
  const ifscMasked = maskBankIfsc(rec.ifsc_enc);
  const bankName = decryptSensitiveValue(rec.bank_name_enc);

  if (!holder || !accMasked || !ifscMasked) {
    return { bankConfigured: false, bankSummary: null };
  }

  return {
    bankConfigured: true,
    bankSummary: {
      account_holder: holder,
      account_number_masked: accMasked,
      ifsc_masked: ifscMasked,
      bank_name: bankName || null,
    },
  };
}

export async function getSellerBankPlainForPayout(
  supabase: SupabaseClient,
  userId: string
): Promise<{
  account_holder: string;
  account_number: string;
  ifsc: string;
} | null> {
  let rec: SellerBankEncryptedRecord | null = null;
  const { data, error } = await supabase
    .from("seller_bank_accounts")
    .select("account_holder_enc, account_number_enc, ifsc_enc, bank_name_enc, updated_at")
    .eq("user_id", userId)
    .maybeSingle();

  if (error && isMissingTableErr(error)) {
    const meta = await getAdminAppMeta(supabase, userId);
    rec = decodeEncryptedJson<SellerBankEncryptedRecord | null>(meta.seller_bank_enc, null);
  } else if (!error && data) {
    rec = data as SellerBankEncryptedRecord;
  }

  if (!rec) return null;
  const account_holder = decryptSensitiveValue(rec.account_holder_enc);
  const account_number = decryptSensitiveValue(rec.account_number_enc).replace(/\D/g, "");
  const ifsc = decryptSensitiveValue(rec.ifsc_enc).trim().toUpperCase();
  if (!account_holder || account_number.length < 6 || ifsc.length < 6) return null;
  return { account_holder, account_number, ifsc };
}

export async function saveSellerBankDetails(
  supabase: SupabaseClient,
  userId: string,
  input: { accountHolder: string; accountNumber: string; ifsc: string; bankName?: string }
) {
  const nowIso = new Date().toISOString();
  const encryptedRow: SellerBankEncryptedRecord = {
    account_holder_enc: encryptSensitiveValue(input.accountHolder) || "",
    account_number_enc: encryptSensitiveValue(input.accountNumber) || "",
    ifsc_enc: encryptSensitiveValue(input.ifsc.toUpperCase()) || "",
    bank_name_enc: encryptSensitiveValue(input.bankName || ""),
    updated_at: nowIso,
  };

  const { error } = await supabase
    .from("seller_bank_accounts")
    .upsert(
      {
        user_id: userId,
        ...encryptedRow,
      },
      { onConflict: "user_id" }
    );

  if (error && isMissingTableErr(error)) {
    await patchAdminAppMeta(supabase, userId, {
      seller_bank_enc: encodeEncryptedJson(encryptedRow),
    });
  } else if (error) {
    throw new Error(error.message);
  }

  // Sync deterministic SHA-256 bank hash for anti-fraud role separation checks
  const bankHash = hashBankAccountNumber(input.accountNumber);
  if (bankHash) {
    await syncUserSecurityProfile(supabase, { userId, bankAccountHash: bankHash });
    try {
      await supabase
        .from("agro_shops")
        .update({ bank_account_hash: bankHash })
        .eq("owner_user_id", userId);
    } catch {}
  }
}

export async function listSellerWithdrawals(
  supabase: SupabaseClient,
  userId: string
): Promise<SellerWithdrawalRecord[]> {
  const { data, error } = await supabase
    .from("seller_withdrawals")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error && isMissingTableErr(error)) {
    const meta = await getAdminAppMeta(supabase, userId);
    return decodeEncryptedJson<SellerWithdrawalRecord[]>(meta.seller_withdrawals_enc, []);
  }
  return Array.isArray(data)
    ? data.map((w) => ({
        id: String(w.id),
        amount: Number(w.amount || 0),
        bank_account_holder: String(w.bank_account_holder || ""),
        bank_account_number_masked: String(w.bank_account_number_masked || ""),
        bank_ifsc_masked: String(w.bank_ifsc_masked || ""),
        bank_name: w.bank_name ? String(w.bank_name) : null,
        reference_id: String(w.reference_id || ""),
        status: (w.status as SellerWithdrawalRecord["status"]) || "completed",
        created_at: String(w.created_at),
        transferred_at: w.transferred_at ? String(w.transferred_at) : null,
      }))
    : [];
}

export async function insertSellerWithdrawal(
  supabase: SupabaseClient,
  userId: string,
  record: {
    amount: number;
    bank_account_holder: string;
    bank_account_number_masked: string;
    bank_ifsc_masked: string;
    bank_name: string | null;
    reference_id: string;
  }
): Promise<SellerWithdrawalRecord> {
  const nowIso = new Date().toISOString();
  const payload = {
    user_id: userId,
    amount: record.amount,
    bank_account_holder: record.bank_account_holder,
    bank_account_number_masked: record.bank_account_number_masked,
    bank_ifsc_masked: record.bank_ifsc_masked,
    bank_name: record.bank_name,
    reference_id: record.reference_id,
    status: "completed" as const,
    created_at: nowIso,
    transferred_at: nowIso,
  };

  const { data, error } = await supabase
    .from("seller_withdrawals")
    .insert(payload)
    .select("*")
    .single();

  if (!error && data) {
    return {
      id: String(data.id),
      amount: Number(data.amount),
      bank_account_holder: String(data.bank_account_holder),
      bank_account_number_masked: String(data.bank_account_number_masked),
      bank_ifsc_masked: String(data.bank_ifsc_masked),
      bank_name: data.bank_name ? String(data.bank_name) : null,
      reference_id: String(data.reference_id),
      status: "completed",
      created_at: String(data.created_at),
      transferred_at: data.transferred_at ? String(data.transferred_at) : nowIso,
    };
  }

  if (isMissingTableErr(error)) {
    const meta = await getAdminAppMeta(supabase, userId);
    const prev = decodeEncryptedJson<SellerWithdrawalRecord[]>(meta.seller_withdrawals_enc, []);
    const row: SellerWithdrawalRecord = {
      id: `swd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ...record,
      status: "completed",
      created_at: nowIso,
      transferred_at: nowIso,
    };
    await patchAdminAppMeta(supabase, userId, {
      seller_withdrawals_enc: encodeEncryptedJson([row, ...prev].slice(0, 60)),
    });
    return row;
  }

  throw new Error(error?.message || "Failed to record seller withdrawal");
}

export interface SellerSettlementPenaltyRecord {
  id: string;
  order_id: string | null;
  entry_type: string;
  amount: number;
  reason: string | null;
  status: string;
  created_at: string;
}

export async function recordSellerSettlementPenalty(
  supabase: SupabaseClient,
  params: {
    sellerUserId: string;
    shopId: string;
    orderId: string;
    amount: number;
    reason: string;
  }
): Promise<void> {
  const amt = Math.max(0, Math.round(Number(params.amount || 0) * 100) / 100);
  if (!params.sellerUserId || amt <= 0) return;

  const nowIso = new Date().toISOString();
  const payload = {
    seller_user_id: params.sellerUserId,
    shop_id: params.shopId,
    order_id: params.orderId,
    entry_type: "rejection_penalty",
    amount: amt,
    reason: params.reason,
    status: "applied",
    created_at: nowIso,
  };

  const { error } = await supabase.from("seller_settlements").insert(payload);
  if (error && isMissingTableErr(error)) {
    const meta = await getAdminAppMeta(supabase, params.sellerUserId);
    const prev = decodeEncryptedJson<SellerSettlementPenaltyRecord[]>(meta.seller_penalties_enc, []);
    if (prev.some((p) => p.order_id === params.orderId && p.entry_type === "rejection_penalty")) {
      return;
    }
    const row: SellerSettlementPenaltyRecord = {
      id: `spen-${Date.now().toString(36)}`,
      order_id: params.orderId,
      entry_type: "rejection_penalty",
      amount: amt,
      reason: params.reason,
      status: "applied",
      created_at: nowIso,
    };
    await patchAdminAppMeta(supabase, params.sellerUserId, {
      seller_penalties_enc: encodeEncryptedJson([row, ...prev].slice(0, 60)),
    });
  }
}

export async function getSellerRejectionPenalties(
  supabase: SupabaseClient,
  userId: string
): Promise<{ totalPenalties: number; penalties: SellerSettlementPenaltyRecord[] }> {
  const { data, error } = await supabase
    .from("seller_settlements")
    .select("id, order_id, entry_type, amount, reason, status, created_at")
    .eq("seller_user_id", userId)
    .eq("entry_type", "rejection_penalty")
    .order("created_at", { ascending: false })
    .limit(50);

  let rows: SellerSettlementPenaltyRecord[] = [];
  if (error && isMissingTableErr(error)) {
    const meta = await getAdminAppMeta(supabase, userId);
    rows = decodeEncryptedJson<SellerSettlementPenaltyRecord[]>(meta.seller_penalties_enc, []);
  } else if (!error && Array.isArray(data)) {
    rows = data.map((r) => ({
      id: String(r.id),
      order_id: r.order_id ? String(r.order_id) : null,
      entry_type: String(r.entry_type || "rejection_penalty"),
      amount: Number(r.amount || 0),
      reason: r.reason ? String(r.reason) : null,
      status: String(r.status || "applied"),
      created_at: String(r.created_at),
    }));
  }

  const totalPenalties =
    Math.round(
      rows
        .filter((p) => p.status !== "waived")
        .reduce((sum, p) => sum + Number(p.amount || 0), 0) * 100
    ) / 100;

  return { totalPenalties, penalties: rows };
}

import { createHmac, timingSafeEqual } from "crypto";

export interface RazorpayConfig {
  configured: boolean;
  keyId: string | null;
  keySecretConfigured: boolean;
  webhookSecretConfigured: boolean;
  payoutsConfigured: boolean;
  mode: "live" | "test" | "unconfigured";
}

function cleanEnvVal(value: string | undefined): string {
  if (!value) return "";
  return value.replace(/\\n/g, "").replace(/^['"\s]+|['"\s]+$/g, "").trim();
}

export function getRazorpayConfig(): RazorpayConfig {
  const keyId =
    cleanEnvVal(process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID) ||
    null;
  const keySecret = cleanEnvVal(process.env.RAZORPAY_KEY_SECRET);
  const webhookSecret = cleanEnvVal(process.env.RAZORPAY_WEBHOOK_SECRET);
  const payoutAccount = cleanEnvVal(process.env.RAZORPAYX_ACCOUNT_NUMBER);

  const configured = Boolean(keyId && keySecret);
  const mode = !configured
    ? "unconfigured"
    : keyId!.startsWith("rzp_live_")
    ? "live"
    : "test";

  return {
    configured,
    keyId,
    keySecretConfigured: Boolean(keySecret),
    webhookSecretConfigured: Boolean(webhookSecret),
    payoutsConfigured: Boolean(configured && payoutAccount),
    mode,
  };
}

export async function createRazorpayOrder(params: {
  amountInr: number;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<{
  configured: boolean;
  mode: RazorpayConfig["mode"];
  keyId: string | null;
  order: {
    id: string;
    amount: number;
    currency: string;
    receipt: string;
    status: string;
  };
}> {
  const cfg = getRazorpayConfig();
  const amountPaise = Math.max(100, Math.round(Number(params.amountInr) * 100));
  const cleanReceipt = String(params.receipt || `rcpt_${Date.now()}`).slice(0, 40);

  if (!cfg.configured || !cfg.keyId) {
    return {
      configured: false,
      mode: "unconfigured",
      keyId: null,
      order: {
        id: `order_pending_setup_${Date.now()}`,
        amount: amountPaise,
        currency: "INR",
        receipt: cleanReceipt,
        status: "pre_live_ready",
      },
    };
  }

  const keySecret = (process.env.RAZORPAY_KEY_SECRET || "").trim();
  const authHeader = `Basic ${Buffer.from(`${cfg.keyId}:${keySecret}`).toString("base64")}`;

  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: authHeader,
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: "INR",
      receipt: cleanReceipt,
      notes: params.notes || {},
    }),
    signal: AbortSignal.timeout(10000),
  });

  const data = (await res.json().catch(() => ({}))) as {
    id?: string;
    amount?: number;
    currency?: string;
    receipt?: string;
    status?: string;
    error?: { description?: string };
  };

  if (!res.ok || !data?.id) {
    throw new Error(data?.error?.description || `Razorpay order creation failed (${res.status})`);
  }

  return {
    configured: true,
    mode: cfg.mode,
    keyId: cfg.keyId,
    order: {
      id: data.id,
      amount: Number(data.amount || amountPaise),
      currency: data.currency || "INR",
      receipt: data.receipt || cleanReceipt,
      status: data.status || "created",
    },
  };
}

export function verifyRazorpaySignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || "").trim();
  if (!keySecret) return false;

  const orderId = String(params.orderId || "").trim();
  const paymentId = String(params.paymentId || "").trim();
  const signature = String(params.signature || "").trim();
  if (!orderId || !paymentId || !signature) return false;

  const expected = createHmac("sha256", keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signature, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function verifyRazorpayWebhookSignature(
  rawBody: string,
  headerSignature: string | null | undefined
): boolean {
  const secret = (process.env.RAZORPAY_WEBHOOK_SECRET || "").trim();
  const sig = String(headerSignature || "").trim();
  if (!secret || !sig || !rawBody) return false;

  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(sig, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function initiateRazorpayXPayout(params: {
  accountHolder: string;
  accountNumber: string;
  ifsc: string;
  amountInr: number;
  referenceId: string;
  purpose: "payout" | "vendor bill";
}): Promise<{
  mode: "razorpayx_imps" | "queued_pre_live";
  payoutId: string | null;
  status: string;
}> {
  const cfg = getRazorpayConfig();
  const sourceAccount = (process.env.RAZORPAYX_ACCOUNT_NUMBER || "").trim();
  if (!cfg.payoutsConfigured || !cfg.keyId || !sourceAccount) {
    return {
      mode: "queued_pre_live",
      payoutId: null,
      status: "queued_until_razorpayx_live",
    };
  }

  const keySecret = (process.env.RAZORPAY_KEY_SECRET || "").trim();
  const authHeader = `Basic ${Buffer.from(`${cfg.keyId}:${keySecret}`).toString("base64")}`;
  const amountPaise = Math.max(100, Math.round(Number(params.amountInr) * 100));

  const res = await fetch("https://api.razorpay.com/v1/payouts", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: authHeader,
    },
    body: JSON.stringify({
      account_number: sourceAccount,
      amount: amountPaise,
      currency: "INR",
      mode: "IMPS",
      purpose: params.purpose,
      reference_id: params.referenceId,
      narration: `MeKisan ${params.referenceId}`.slice(0, 30),
      fund_account: {
        account_type: "bank_account",
        bank_account: {
          name: params.accountHolder,
          ifsc: params.ifsc,
          account_number: params.accountNumber,
        },
        contact: {
          name: params.accountHolder,
          type: "vendor",
          reference_id: params.referenceId,
        },
      },
      queue_if_low_balance: true,
    }),
    signal: AbortSignal.timeout(10000),
  });

  const data = (await res.json().catch(() => ({}))) as {
    id?: string;
    status?: string;
    error?: { description?: string };
  };

  if (!res.ok || !data?.id) {
    throw new Error(data?.error?.description || `RazorpayX payout failed (${res.status})`);
  }

  return {
    mode: "razorpayx_imps",
    payoutId: data.id,
    status: data.status || "processing",
  };
}

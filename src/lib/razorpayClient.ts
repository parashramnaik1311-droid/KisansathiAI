"use client";

export interface RazorpaySuccessResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (resp: unknown) => void) => void;
    };
  }
}

export function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(Boolean(window.Razorpay)));
      existing.addEventListener("error", () => resolve(false));
      return;
    }

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export async function openRazorpayCheckout(params: {
  keyId: string;
  orderId: string;
  amountPaise: number;
  name?: string;
  description: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
    method?: "netbanking" | "upi" | "card" | "wallet";
    bank?: string;
    vpa?: string;
  };
  notes?: Record<string, string>;
}): Promise<RazorpaySuccessResponse> {
  const loaded = await loadRazorpayCheckoutScript();
  if (!loaded || !window.Razorpay) {
    throw new Error("Could not load Razorpay Checkout SDK. Check your internet connection.");
  }

  return new Promise((resolve, reject) => {
    const RazorpayCtor = window.Razorpay!;
    const instance = new RazorpayCtor({
      key: params.keyId,
      amount: params.amountPaise,
      currency: "INR",
      name: params.name || "MeKisan OS",
      description: params.description,
      order_id: params.orderId,
      prefill: params.prefill || {},
      notes: params.notes || {},
      theme: {
        color: "#1B5E20",
      },
      handler: (resp: RazorpaySuccessResponse) => {
        resolve(resp);
      },
      modal: {
        ondismiss: () => {
          reject(new Error("Payment window closed before completion."));
        },
      },
    });
    instance.on("payment.failed", (resp: unknown) => {
      const errObj = resp as { error?: { description?: string } };
      reject(new Error(errObj?.error?.description || "Razorpay payment failed."));
    });
    instance.open();
  });
}

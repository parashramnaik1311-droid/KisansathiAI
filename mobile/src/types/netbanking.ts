export interface BankOption {
  code: string;
  shortName: string;
  name: string;
  marathiName: string;
  category: "public" | "private" | "regional";
  accentBg: string;
  accentText: string;
  popular?: boolean;
}

export interface CartCheckoutItem {
  product_id: string;
  name: string;
  quantity: number;
  price: number;
}

export interface BuyerProfileInput {
  name: string;
  contact: string;
  email?: string;
  village: string;
  lat?: number | null;
  lng?: number | null;
}

export interface CreateNetBankingOrderResponse {
  ok: boolean;
  order_id: string;
  order_code: string;
  razorpay_order_id: string;
  amount: number;
  amount_inr: number;
  currency: string;
  key_id: string;
  bank_code?: string;
  selected_bank_code: string;
  error?: string;
}

export interface VerifyNetBankingPaymentResponse {
  ok: boolean;
  verified: boolean;
  order?: {
    id: string;
    order_code: string;
    payment_status: "paid" | "pending" | "failed";
    selected_bank_code: string;
    total_amount: number;
    razorpay_order_id: string;
    razorpay_payment_id: string;
  };
  error?: string;
}

export type NetBankingFlowStage =
  | "select_bank"
  | "connecting_bank"
  | "verifying_payment"
  | "delayed_polling"
  | "pending_receipt"
  | "failed_sheet";

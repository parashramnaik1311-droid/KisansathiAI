"use client";

import React, { useState } from "react";
import QRCode from "qrcode";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  MapPin,
  Package,
  Phone,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Truck,
  User,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import SafePhoto from "@/components/SafePhoto";
import QuantityStepper from "./QuantityStepper";
import UpiCheckoutPanel from "@/components/UpiCheckoutPanel";
import { openRazorpayCheckout } from "@/lib/razorpayClient";
import {
  getLocalizedOrderStatus,
  type BuyerMarketOrder,
  type MarketCartItem,
} from "@/lib/marketTypes";

interface MarketCartDrawerProps {
  open: boolean;
  onClose: () => void;
  cartItems: MarketCartItem[];
  activeOrders: BuyerMarketOrder[];
  defaultAddress: string;
  buyerName: string;
  buyerPhone: string;
  lat: number | null;
  lng: number | null;
  accessToken: string | null;
  language?: string;
  t: Record<string, string>;
  onUpdateQty: (masterProductId: string, nextQty: number) => void;
  onOrderPlaced: (order: BuyerMarketOrder) => void;
  onCancelOrder: (orderId: string) => Promise<void>;
}

function getStatusColor(status: string) {
  switch (status) {
    case "delivered":
      return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300";
    case "accepted":
    case "packed":
    case "out_for_delivery":
      return "bg-[#E8F5E9] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]";
    case "cancelled":
    case "unfulfilled":
      return "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300";
    default:
      return "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300";
  }
}

export default function MarketCartDrawer({
  open,
  onClose,
  cartItems,
  activeOrders,
  defaultAddress,
  buyerName,
  buyerPhone,
  lat,
  lng,
  accessToken,
  language = "mr",
  t,
  onUpdateQty,
  onOrderPlaced,
  onCancelOrder,
}: MarketCartDrawerProps) {
  const [address, setAddress] = useState(defaultAddress);
  const [receiverName, setReceiverName] = useState(buyerName);
  const [receiverPhone, setReceiverPhone] = useState(buyerPhone);
  const [paymentMethod, setPaymentMethod] = useState<
    "cod" | "upi_qr" | "wallet" | "razorpay"
  >("cod");
  const [checkoutStep, setCheckoutStep] = useState<"summary" | "payment" | "upi_panel">(
    "summary"
  );
  const [upiQrDataUrl, setUpiQrDataUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [justPlacedCode, setJustPlacedCode] = useState<string | null>(null);
  const [tab, setTab] = useState<"cart" | "orders">(
    cartItems.length > 0 ? "cart" : "orders"
  );

  React.useEffect(() => {
    if (defaultAddress && !address) setAddress(defaultAddress);
  }, [defaultAddress, address]);

  React.useEffect(() => {
    if (buyerName && !receiverName) setReceiverName(buyerName);
  }, [buyerName, receiverName]);

  React.useEffect(() => {
    if (buyerPhone && !receiverPhone) setReceiverPhone(buyerPhone);
  }, [buyerPhone, receiverPhone]);

  React.useEffect(() => {
    if (open) {
      setTab(cartItems.length > 0 ? "cart" : "orders");
      setCheckoutStep("summary");
      setErrorMsg(null);
      setJustPlacedCode(null);
    }
  }, [open, cartItems.length]);

  if (!open) return null;

  const subtotal = cartItems.reduce(
    (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0),
    0
  );

  const handleContinueToPayment = () => {
    setErrorMsg(null);
    if (!accessToken) {
      setErrorMsg(t.marketSignInOrderErr);
      return;
    }
    if (!lat || !lng || !address.trim()) {
      setErrorMsg(t.marketAddressRequiredErr);
      return;
    }
    setCheckoutStep("payment");
  };

  const openUpiPanel = async () => {
    setErrorMsg(null);
    setPaymentMethod("upi_qr");
    try {
      const upiUri = `upi://pay?pa=mekisan.pay@okaxis&pn=${encodeURIComponent(
        "MeKisan OS"
      )}&am=${subtotal.toFixed(2)}&cu=INR&tn=${encodeURIComponent(
        "MeKisan OS Market Order"
      )}`;
      const qr = await QRCode.toDataURL(upiUri, { width: 220, margin: 1 });
      setUpiQrDataUrl(qr);
    } catch {
      setUpiQrDataUrl("");
    }
    setCheckoutStep("upi_panel");
  };

  const submitOrder = async (
    method: "cod" | "upi_qr" | "wallet" | "razorpay",
    extra?: { upiId?: string; vpaApp?: string }
  ) => {
    if (!accessToken) {
      setErrorMsg(t.marketSignInOrderErr);
      return;
    }
    if (!lat || !lng || !address.trim()) {
      setErrorMsg(t.marketAddressRequiredErr);
      return;
    }
    if (cartItems.length === 0) return;

    setSubmitting(true);
    setErrorMsg(null);

    try {
      let razorpayPayload: Record<string, string> = {};

      if (method === "razorpay" || (method === "upi_qr" && extra?.vpaApp)) {
        const orderRes = await fetch("/api/razorpay/create-order", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            amount: subtotal,
            receipt: `MKT-${Date.now()}`,
            notes: { flow: "kisan_market" },
          }),
        });
        const orderJson = await orderRes.json();
        if (orderRes.ok && orderJson?.orderId && orderJson?.keyId) {
          const rzpResp = await openRazorpayCheckout({
            keyId: orderJson.keyId,
            orderId: orderJson.orderId,
            amountPaise: Math.round(subtotal * 100),
            description: "MeKisan OS Market Order",
            prefill: {
              name: receiverName.trim() || buyerName,
              contact: receiverPhone.trim() || buyerPhone,
              ...(method === "upi_qr"
                ? { method: "upi" as const, vpa: extra?.upiId }
                : {}),
            },
          });
          razorpayPayload = {
            razorpay_order_id: rzpResp.razorpay_order_id,
            razorpay_payment_id: rzpResp.razorpay_payment_id,
            razorpay_signature: rzpResp.razorpay_signature,
          };
        } else if (method === "razorpay") {
          throw new Error(orderJson?.error || "Could not initialize online payment");
        }
      }

      const finalMethod =
        method === "upi_qr" && razorpayPayload.razorpay_payment_id
          ? "razorpay"
          : method;

      const res = await fetch("/api/market/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          buyer_name: receiverName.trim() || buyerName,
          buyer_phone: receiverPhone.trim() || buyerPhone,
          delivery_lat: lat,
          delivery_lng: lng,
          delivery_address: address.trim(),
          payment_method: finalMethod,
          items: cartItems.map((it) => ({
            master_product_id: it.master_product_id,
            quantity: it.quantity,
          })),
          ...razorpayPayload,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json?.order) {
        throw new Error(json?.error || "Failed to place order");
      }

      onOrderPlaced(json.order);
      setJustPlacedCode(json.order.order_code || null);
      setCheckoutStep("summary");
      setTab("orders");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Order failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-[28px] bg-white text-[#142815] shadow-2xl dark:border dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#F1F5F2] sm:rounded-[28px]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E2EDE0] px-5 py-4 dark:border-[#26382E]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab("cart")}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                tab === "cart"
                  ? "bg-[#2E7D32] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                  : "bg-[#F5F7F5] text-gray-600 dark:bg-[#0B120E] dark:text-gray-300"
              }`}
            >
              {t.marketCartTitle} ({cartItems.reduce((s, i) => s + i.quantity, 0)})
            </button>
            <button
              type="button"
              onClick={() => setTab("orders")}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                tab === "orders"
                  ? "bg-[#2E7D32] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                  : "bg-[#F5F7F5] text-gray-600 dark:bg-[#0B120E] dark:text-gray-300"
              }`}
            >
              {t.marketActiveOrdersTitle} ({activeOrders.length})
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F5F7F5] text-gray-600 dark:bg-[#0B120E] dark:text-gray-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {tab === "cart" ? (
            cartItems.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <ShoppingBag className="mx-auto h-10 w-10 text-[#2E7D32]/50 dark:text-[#8BC34A]/50" />
                <p className="text-base font-bold">{t.marketCartEmpty}</p>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {t.marketCartEmptySub}
                </p>
              </div>
            ) : checkoutStep === "upi_panel" ? (
              <UpiCheckoutPanel
                payableAmountInr={subtotal}
                payeeName="MeKisan OS"
                orderNote="MeKisan OS Market Order"
                qrDataUrl={upiQrDataUrl}
                language={language}
                busy={submitting}
                errorText={errorMsg}
                onBack={() => setCheckoutStep("payment")}
                onPayWithRazorpayUpi={({ app, upiId }) =>
                  submitOrder("upi_qr", { vpaApp: app.id, upiId })
                }
                onConfirmDirectUpi={() => submitOrder("upi_qr")}
              />
            ) : checkoutStep === "payment" ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setCheckoutStep("summary")}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2E7D32] dark:text-[#8BC34A]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>{t.marketBackToCartBtn}</span>
                  </button>
                  <span className="rounded-full bg-[#E8F5E9] px-3 py-1 text-xs font-extrabold text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                    {t.marketTotalLabel}: ₹{subtotal.toFixed(0)}
                  </span>
                </div>

                {/* Bill Breakdown */}
                <div className="rounded-2xl border border-[#E2EDE0] bg-[#F5FAF3] p-3.5 text-xs space-y-1.5 dark:border-[#26382E] dark:bg-[#0B120E]">
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-400">
                      {t.marketItemTotalLabel}
                    </span>
                    <span className="font-bold">₹{subtotal.toFixed(0)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-400">
                      {t.marketDeliveryFeeLabel}
                    </span>
                    <span className="font-bold text-[#2E7D32] dark:text-[#8BC34A]">
                      {t.marketFreeLabel}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-[#DCE8D8] pt-1.5 text-sm font-extrabold dark:border-[#26382E]">
                    <span>{t.marketTotalLabel}</span>
                    <span>₹{subtotal.toFixed(0)}</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-bold text-gray-600 dark:text-gray-300">
                    {t.marketPaymentMethodLabel}
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    {[
                      { id: "cod" as const, label: t.marketPayCod, icon: Package },
                      { id: "upi_qr" as const, label: t.marketPayUpiQr, icon: QrCode },
                      { id: "wallet" as const, label: t.marketPayWallet, icon: Wallet },
                      { id: "razorpay" as const, label: t.marketPayRazorpay, icon: CreditCard },
                    ].map((opt) => {
                      const Icon = opt.icon;
                      const active = paymentMethod === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            if (opt.id === "upi_qr") {
                              void openUpiPanel();
                            } else {
                              setPaymentMethod(opt.id);
                            }
                          }}
                          className={`flex items-center gap-2.5 rounded-2xl border p-3 text-left text-xs font-bold transition ${
                            active
                              ? "border-[#2E7D32] bg-[#E8F5E9] text-[#1B5E20] dark:border-[#8BC34A] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]"
                              : "border-[#E2EDE0] bg-[#F5F7F5] text-gray-700 dark:border-[#26382E] dark:bg-[#0B120E] dark:text-gray-300"
                          }`}
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-2 rounded-xl bg-[#F5FAF3] px-3 py-2 text-xs font-semibold text-[#1B5E20] dark:bg-[#0B120E] dark:text-[#A5D6A7]">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>{t.marketPartnerLabel}</span>
                </div>

                {errorMsg && (
                  <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                    {errorMsg}
                  </p>
                )}
              </div>
            ) : (
              <>
                <div className="space-y-2.5">
                  {cartItems.map((item) => (
                    <div
                      key={item.master_product_id}
                      className="flex items-center justify-between gap-2.5 rounded-2xl border border-[#E2EDE0] bg-[#F5FAF3] p-3 dark:border-[#26382E] dark:bg-[#0B120E]"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <SafePhoto
                          src={item.image_url || "/images/carousel/seed.jpg"}
                          alt={item.name}
                          className="h-12 w-12 shrink-0 rounded-xl bg-white object-contain p-1"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold">{item.name}</p>
                          <p className="text-xs text-gray-500 dark:text-gray-400">
                            {item.unit} • ₹{Number(item.price).toFixed(0)} × {item.quantity} ={" "}
                            <span className="font-bold text-[#142815] dark:text-[#F1F5F2]">
                              ₹{(Number(item.price) * item.quantity).toFixed(0)}
                            </span>
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <QuantityStepper
                          quantity={item.quantity}
                          onIncrement={() => onUpdateQty(item.master_product_id, item.quantity + 1)}
                          onDecrement={() => onUpdateQty(item.master_product_id, item.quantity - 1)}
                        />
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.master_product_id, 0)}
                          aria-label="Remove item"
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-rose-50 text-rose-600 transition hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Receiver & Delivery Details */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="flex items-center gap-1 text-[11px] font-bold text-gray-600 dark:text-gray-300">
                      <User className="h-3 w-3 text-[#2E7D32] dark:text-[#8BC34A]" />
                      <span>{t.marketReceiverNameLabel}</span>
                    </label>
                    <input
                      type="text"
                      value={receiverName}
                      onChange={(e) => setReceiverName(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2 text-xs focus:border-[#2E7D32] focus:outline-none dark:border-[#26382E] dark:bg-[#0B120E]"
                    />
                  </div>
                  <div>
                    <label className="flex items-center gap-1 text-[11px] font-bold text-gray-600 dark:text-gray-300">
                      <Phone className="h-3 w-3 text-[#2E7D32] dark:text-[#8BC34A]" />
                      <span>{t.marketReceiverPhoneLabel}</span>
                    </label>
                    <input
                      type="tel"
                      value={receiverPhone}
                      onChange={(e) => setReceiverPhone(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2 text-xs focus:border-[#2E7D32] focus:outline-none dark:border-[#26382E] dark:bg-[#0B120E]"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="flex items-center gap-1.5 text-xs font-bold text-gray-600 dark:text-gray-300">
                    <MapPin className="h-3.5 w-3.5 text-[#2E7D32] dark:text-[#8BC34A]" />
                    <span>{t.marketDeliveryAddressLabel}</span>
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder={t.marketAddressPlaceholder}
                    className="w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3.5 py-2.5 text-sm focus:border-[#2E7D32] focus:outline-none dark:border-[#26382E] dark:bg-[#0B120E]"
                  />
                </div>

                {/* Bill Preview */}
                <div className="rounded-2xl border border-[#E2EDE0] bg-[#F5FAF3] p-3 text-xs space-y-1 dark:border-[#26382E] dark:bg-[#0B120E]">
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-400">
                      {t.marketItemTotalLabel}
                    </span>
                    <span className="font-bold">₹{subtotal.toFixed(0)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-400">
                      {t.marketDeliveryFeeLabel}
                    </span>
                    <span className="font-bold text-[#2E7D32] dark:text-[#8BC34A]">
                      {t.marketFreeLabel}
                    </span>
                  </div>
                </div>

                {errorMsg && (
                  <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                    {errorMsg}
                  </p>
                )}
              </>
            )
          ) : (
            <>
              {justPlacedCode && (
                <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>
                    #{justPlacedCode} — {t.marketOrderConfirmedBanner}
                  </span>
                </div>
              )}

              {activeOrders.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <Truck className="mx-auto h-10 w-10 text-[#2E7D32]/50 dark:text-[#8BC34A]/50" />
                  <p className="text-sm font-bold text-gray-600 dark:text-gray-300">
                    {t.marketNoRecentOrders}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {activeOrders.map((ord) => (
                    <div
                      key={ord.id}
                      className="rounded-2xl border border-[#E2EDE0] bg-[#F5FAF3] p-3.5 space-y-2 dark:border-[#26382E] dark:bg-[#0B120E]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-extrabold">#{ord.order_code}</p>
                          <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
                            {t.marketTrackAnonymousNote}
                          </p>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase ${getStatusColor(
                            ord.status
                          )}`}
                        >
                          {getLocalizedOrderStatus(ord.status, t)}
                        </span>
                      </div>

                      <div className="space-y-1 text-xs">
                        {ord.items.map((it) => (
                          <div key={it.id} className="flex justify-between">
                            <span className="truncate pr-2">
                              {it.quantity}× {it.product_name} ({it.unit})
                            </span>
                            <span className="font-bold">₹{Number(it.line_total).toFixed(0)}</span>
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center justify-between border-t border-[#DCE8D8] pt-2 text-xs dark:border-[#26382E]">
                        <span className="flex items-center gap-1 font-semibold text-[#2E7D32] dark:text-[#8BC34A]">
                          {ord.status === "delivered" ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : ord.status === "unfulfilled" || ord.status === "cancelled" ? (
                            <XCircle className="h-3.5 w-3.5 text-rose-500" />
                          ) : (
                            <Clock className="h-3.5 w-3.5" />
                          )}
                          {ord.status === "routing"
                            ? t.marketMatchingPartner
                            : `${t.marketEtaPrefix} ${ord.eta_minutes} ${t.marketEtaMinsUnit}`}
                        </span>
                        <span className="font-extrabold">
                          {t.marketTotalLabel} ₹{Number(ord.total).toFixed(0)}
                        </span>
                      </div>

                      {["placed", "routing", "accepted"].includes(ord.status) && (
                        <button
                          type="button"
                          onClick={() => void onCancelOrder(ord.id)}
                          className="w-full rounded-xl border border-rose-200 py-1.5 text-xs font-bold text-rose-700 transition hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-300"
                        >
                          {t.marketCancelOrder}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer CTA */}
        {tab === "cart" && cartItems.length > 0 && checkoutStep !== "upi_panel" && (
          <div className="border-t border-[#E2EDE0] p-4 dark:border-[#26382E]">
            {checkoutStep === "summary" ? (
              <button
                type="button"
                onClick={handleContinueToPayment}
                className="ios-btn-primary w-full bg-[#2E7D32] px-5 text-white shadow-md transition hover:bg-[#1B5E20] active:scale-[0.99] dark:bg-[#8BC34A] dark:text-[#0B120E]"
              >
                <span>
                  {t.marketContinueToPaymentBtn} • ₹{subtotal.toFixed(0)}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void submitOrder(paymentMethod)}
                className="ios-btn-primary w-full bg-[#2E7D32] px-5 text-white shadow-md transition hover:bg-[#1B5E20] active:scale-[0.99] disabled:opacity-60 dark:bg-[#8BC34A] dark:text-[#0B120E]"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{t.marketPlacingOrder}</span>
                  </>
                ) : (
                  <span>
                    {t.marketCheckoutBtn} • ₹{subtotal.toFixed(0)}
                  </span>
                )}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

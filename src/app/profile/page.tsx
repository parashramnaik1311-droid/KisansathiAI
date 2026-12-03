"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bell,
  BellOff,
  Check,
  ChevronRight,
  Copy,
  FileText,
  Gift,
  HelpCircle,
  LogOut,
  Mail,
  MapPin,
  Package,
  ScanLine,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Store,
  Trash2,
  UserCog,
  Wallet,
  IndianRupee,
  ArrowDownLeft,
  ArrowUpRight,
  CreditCard,
  Loader2,
} from "lucide-react";
import PageHeader from "@/components/PageHeader";
import SafePhoto from "@/components/SafePhoto";
import { useKisan } from "@/context/KisanContext";
import LocationModal from "@/components/LocationModal";
import SupabaseAuthBox from "@/components/SupabaseAuthBox";
import KisanLogo from "@/components/KisanLogo";
import SellerHubPanel from "@/components/SellerHubPanel";
import SellerWalletPanel from "@/components/SellerWalletPanel";
import { openRazorpayCheckout } from "@/lib/razorpayClient";

const FARMER_PHOTO =
  "https://images.unsplash.com/photo-1673538064334-72dcb3cbf181?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=NHwxMjA3fDA&ixlib=rb-4.1.0&q=80&w=800";

const SUPPORT_EMAIL = "support@mekisan.in";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type ActivePanel =
  | null
  | "edit"
  | "seller_listings"
  | "seller_wallet"
  | "buyer_wallet"
  | "activity"
  | "notifications"
  | "refer"
  | "help"
  | "legal";

interface BuyerWalletTx {
  id: string;
  order_id: string | null;
  tx_type: "refund_credit" | "order_debit";
  amount: number;
  note: string | null;
  created_at: string;
}

export default function ProfilePage() {
  const {
    language,
    farmerName,
    customFarmerName,
    setFarmerName,
    farmerPhone,
    location,
    scanHistory,
    certificates,
    supabaseUser,
    accessToken,
    signOutSupabase,
    isSeller,
    appMode,
    setAppMode,
    notificationPermission,
    notificationsEnabled,
    toggleNotificationsEnabled,
    t,
  } = useKisan();

  const [activePanel, setActivePanel] = useState<ActivePanel>(null);
  const [nameDraft, setNameDraft] = useState(customFarmerName || farmerName);
  const [savedNotice, setSavedNotice] = useState(false);
  const [locOpen, setLocOpen] = useState(false);
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteMsg, setDeleteMsg] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(
    null
  );
  const [installedMsg, setInstalledMsg] = useState(false);
  const [buyerWalletBalance, setBuyerWalletBalance] = useState<number>(0);
  const [buyerWalletTxs, setBuyerWalletTxs] = useState<BuyerWalletTx[]>([]);
  const [walletTopupAmt, setWalletTopupAmt] = useState("500");
  const [walletTopupBusy, setWalletTopupBusy] = useState(false);
  const [walletTopupMsg, setWalletTopupMsg] = useState<string | null>(null);
  const [sellerWalletBal, setSellerWalletBal] = useState<number | null>(null);

  const handleBuyerWalletTopup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;
    const amt = Math.round(Number(walletTopupAmt) * 100) / 100;
    if (!Number.isFinite(amt) || amt < 1) return;
    setWalletTopupBusy(true);
    setWalletTopupMsg(null);
    try {
      const orderRes = await fetch("/api/razorpay/create-order", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ amount: amt, purpose: "buyer_wallet_topup" }),
      });
      const orderJson = await orderRes.json();
      if (!orderRes.ok || !orderJson.keyId) {
        throw new Error(orderJson?.error || "Could not start Razorpay payment");
      }

      const rzpResp = await openRazorpayCheckout({
        keyId: orderJson.keyId,
        orderId: orderJson.order.id,
        amountPaise: orderJson.order.amount,
        description: `Add ₹${amt} to MeKisan Buyer Wallet`,
        prefill: {
          name: customFarmerName || farmerName,
          email: supabaseUser?.email || undefined,
          contact: farmerPhone.replace(/\D/g, "").slice(-10),
        },
      });

      const creditRes = await fetch("/api/wallet", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          action: "topup_razorpay",
          amount: amt,
          ...rzpResp,
        }),
      });
      const creditJson = await creditRes.json();
      if (!creditRes.ok) {
        throw new Error(creditJson?.error || "Failed to credit wallet");
      }
      if (typeof creditJson.balance === "number") {
        setBuyerWalletBalance(creditJson.balance);
      }
      if (Array.isArray(creditJson.transactions)) {
        setBuyerWalletTxs(creditJson.transactions);
      }
      setWalletTopupMsg(`+₹${amt} added to Buyer Wallet via Razorpay ✓`);
    } catch (err) {
      setWalletTopupMsg(err instanceof Error ? err.message : "Razorpay top-up cancelled");
    } finally {
      setWalletTopupBusy(false);
    }
  };

  const isSellerView = Boolean(isSeller && appMode === "seller");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const panelParam = sp.get("panel");
    if (panelParam === "seller_wallet" && isSeller) {
      setAppMode("seller");
      setActivePanel("seller_wallet");
    } else if (panelParam === "buyer_wallet") {
      setActivePanel("buyer_wallet");
    }
  }, [isSeller, setAppMode]);

  useEffect(() => {
    if (!accessToken) return;
    fetch("/api/wallet", {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d.balance === "number") {
          setBuyerWalletBalance(d.balance);
          setBuyerWalletTxs(Array.isArray(d.transactions) ? d.transactions : []);
        }
      })
      .catch(() => {});

    if (isSeller) {
      fetch("/api/seller-wallet", {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d && typeof d.availableBalance === "number") {
            setSellerWalletBal(d.availableBalance);
          }
        })
        .catch(() => {});
    }
  }, [accessToken, isSeller, activePanel]);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const handleInstallClick = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const res = await installPrompt.userChoice;
    if (res.outcome === "accepted") {
      setInstalledMsg(true);
      setInstallPrompt(null);
    }
  };

  const referralCode = (() => {
    const baseId = supabaseUser?.id || farmerPhone || farmerName || "MEKI";
    const clean = String(baseId).replace(/[^a-zA-Z0-9]/g, "").slice(0, 6).toUpperCase();
    return `${isSellerView ? "MKSELL" : "MKBUY"}-${clean || "2026"}`;
  })();

  const copyReferralCode = async () => {
    try {
      await navigator.clipboard.writeText(referralCode);
      setCopiedNotice(true);
      setTimeout(() => setCopiedNotice(false), 2500);
    } catch {}
  };

  const shareReferralOnWhatsApp = () => {
    const msg =
      language === "mr"
        ? isSellerView
          ? `MeKisan OS वर तुमचे कृषी दुकान / रोपवाटिका ऑनलाइन लिस्ट करा! माझा रेफरल कोड: ${referralCode}`
          : `MeKisan OS वापरा — पीक स्कॅन, बाजारभाव व जवळच्या कृषी दुकानांतून ऑर्डर करा! रेफरल कोड: ${referralCode}`
        : language === "hi"
        ? isSellerView
          ? `MeKisan OS पर अपनी कृषि दुकान / नर्सरी ऑनलाइन लिस्ट करें! मेरा रेफरल कोड: ${referralCode}`
          : `MeKisan OS उपयोग करें — फसल स्कैन, मंडी भाव व नज़दीकी कृषि केंद्र से ऑर्डर करें! रेफरल कोड: ${referralCode}`
        : isSellerView
        ? `List your Agro Shop or Nursery on MeKisan OS & reach nearby farmers! Referral code: ${referralCode}`
        : `Use MeKisan OS for crop scan, mandi rates & agro orders! Referral code: ${referralCode}`;
    window.open(
      `https://wa.me/?text=${encodeURIComponent(msg)}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  const notifIsActive =
    notificationsEnabled && notificationPermission !== "denied";

  return (
    <div className="bg-transparent text-[#142815] dark:text-[#F1F5F2]">
      <PageHeader title={t.profileTitle} subtitle={t.profileSubtitle} />

      <div className="space-y-4 px-4 pt-4 pb-8 lg:px-0">
        {/* Top User Identity Banner */}
        <div className="flex items-center justify-between gap-3 rounded-[24px] border border-[#DCE8D8] bg-white p-4 shadow-card dark:border-[#26382E] dark:bg-[#16241C]">
          <div className="flex min-w-0 items-center gap-3">
            <SafePhoto
              src={FARMER_PHOTO}
              alt={farmerName}
              className="h-14 w-14 shrink-0 rounded-full border-2 border-[#2E7D32] object-cover dark:border-[#8BC34A]"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="ios-section-heading truncate">{farmerName}</h2>
                {isSeller && (
                  <span className="shrink-0 rounded-full bg-[#E8F5E9] px-2 py-0.5 text-[11px] font-medium leading-[1.2] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                    {isSellerView ? "Seller" : "Buyer"}
                  </span>
                )}
              </div>
              <p className="mt-0.5 flex items-center gap-1 truncate text-xs font-semibold text-[#2E7D32] dark:text-[#8BC34A]">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {location ? location.name : t.selectVillageTitle}
                </span>
              </p>
              {farmerPhone && (
                <p className="mt-0.5 text-xs leading-[1.4] font-bold text-gray-600 dark:text-gray-300">
                  +91 {farmerPhone}
                </p>
              )}
            </div>
          </div>

          {isSeller && (
            <button
              type="button"
              onClick={() => {
                setActivePanel(null);
                setAppMode(isSellerView ? "buyer" : "seller");
              }}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#F1F8E9] px-3 py-1.5 text-xs font-extrabold text-[#1B5E20] border border-[#CBE0C4] dark:bg-[#0B120E] dark:border-[#26382E] dark:text-[#8BC34A]"
            >
              {isSellerView ? (
                <>
                  <ShoppingBag className="h-3.5 w-3.5" />
                  <span>{t.buyerRoleChip}</span>
                </>
              ) : (
                <>
                  <Store className="h-3.5 w-3.5" />
                  <span>{t.sellerRoleChip}</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Sub-view Back Button */}
        {activePanel !== null && (
          <button
            type="button"
            onClick={() => setActivePanel(null)}
            className="inline-flex items-center gap-2 rounded-full border border-[#CBE0C4] bg-white px-4 py-2 text-xs font-extrabold text-[#1B5E20] shadow-sm dark:border-[#26382E] dark:bg-[#16241C] dark:text-[#8BC34A]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{t.backToProfileBtn}</span>
          </button>
        )}

        {/* MAIN MENU LIST (Clean Text + > Arrow Rows — Seller & Buyer cleanly separated) */}
        {activePanel === null && (
          <>
            <div className="overflow-hidden rounded-[24px] border border-[#DCE8D8] bg-white shadow-card divide-y divide-[#EDF3EB] dark:border-[#26382E] dark:bg-[#16241C] dark:divide-[#26382E]">
              {/* 1. Edit Profile, Village & Account */}
              <button
                type="button"
                onClick={() => {
                  setNameDraft(customFarmerName || farmerName);
                  setSavedNotice(false);
                  setActivePanel("edit");
                }}
                className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-[#F5FAF5] dark:hover:bg-[#1D2D23]"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E8F5E9] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                    <UserCog className="h-4 w-4" />
                  </span>
                  <span className="truncate text-[15px] font-semibold leading-[1.4]">
                    {t.editProfileRowTitle}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" />
              </button>

              {/* 2A. SELLER-ONLY ROWS: Seller Wallet & My Shop Listings */}
              {isSellerView ? (
                <>
                  <button
                    type="button"
                    onClick={() => setActivePanel("seller_wallet")}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-[#F5FAF5] dark:hover:bg-[#1D2D23]"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-[#FDD835]">
                        <Wallet className="h-4 w-4" />
                      </span>
                      <span className="truncate text-[15px] font-semibold leading-[1.4]">
                        {t.sellerWalletMenuTitle}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      {sellerWalletBal !== null && (
                        <span className="rounded-full bg-[#E8F5E9] px-2 py-0.5 text-[11px] font-medium leading-[1.2] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                          ₹{sellerWalletBal}
                        </span>
                      )}
                      <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActivePanel("seller_listings")}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-[#F5FAF5] dark:hover:bg-[#1D2D23]"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E8F5E9] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                        <Store className="h-4 w-4" />
                      </span>
                      <span className="truncate text-[15px] font-semibold leading-[1.4]">
                        {t.sellerListingsLabel}
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" />
                  </button>
                </>
              ) : (
                /* 2B. BUYER-ONLY ROWS: My Wallet & Refunds, My Orders, Scans/Certificates */
                <>
                  <button
                    type="button"
                    onClick={() => setActivePanel("buyer_wallet")}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-[#F5FAF5] dark:hover:bg-[#1D2D23]"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-[#FDD835]">
                        <Wallet className="h-4 w-4" />
                      </span>
                      <span className="truncate text-[15px] font-semibold leading-[1.4]">
                        {t.buyerWalletMenuTitle}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="rounded-full bg-[#E8F5E9] px-2 py-0.5 text-[11px] font-medium leading-[1.2] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                        ₹{buyerWalletBalance}
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" />
                    </span>
                  </button>

                  <Link
                    href="/orders"
                    className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-[#F5FAF5] dark:hover:bg-[#1D2D23]"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E8F5E9] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                        <Package className="h-4 w-4" />
                      </span>
                      <span className="truncate text-[15px] font-semibold leading-[1.4]">
                        {t.myOrdersLabel}
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" />
                  </Link>

                  <button
                    type="button"
                    onClick={() => setActivePanel("activity")}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-[#F5FAF5] dark:hover:bg-[#1D2D23]"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E8F5E9] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                        <ScanLine className="h-4 w-4" />
                      </span>
                      <span className="truncate text-[15px] font-semibold leading-[1.4]">
                        {t.buyerActivityRowTitle}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="rounded-full bg-[#E8F5E9] px-2 py-0.5 text-[11px] font-medium leading-[1.2] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                        {scanHistory.length + certificates.length}
                      </span>
                      <ChevronRight className="h-4 w-4 text-gray-400" />
                    </span>
                  </button>
                </>
              )}

              {/* 3. Notifications (Clean Row + ON/OFF Status + > Arrow) */}
              {notificationPermission !== "unsupported" && (
                <button
                  type="button"
                  onClick={() => setActivePanel("notifications")}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-[#F5FAF5] dark:hover:bg-[#1D2D23]"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E8F5E9] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                      {notifIsActive ? (
                        <Bell className="h-4 w-4" />
                      ) : (
                        <BellOff className="h-4 w-4" />
                      )}
                    </span>
                    <span className="truncate text-[15px] font-semibold leading-[1.4]">
                      {t.notificationsLabel}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium leading-[1.2] ${
                        notifIsActive
                          ? "bg-[#1B5E20] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                          : "bg-gray-200 text-gray-600 dark:bg-[#0B120E] dark:text-gray-400"
                      }`}
                    >
                      {notifIsActive ? t.notifOnLabel : t.notifOffLabel}
                    </span>
                    <ChevronRight className="h-4 w-4 text-gray-400" />
                  </span>
                </button>
              )}

              {/* 4. Refer & Earn */}
              <button
                type="button"
                onClick={() => setActivePanel("refer")}
                className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-[#F5FAF5] dark:hover:bg-[#1D2D23]"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-[#FDD835]">
                    <Gift className="h-4 w-4" />
                  </span>
                  <span className="truncate text-[15px] font-semibold leading-[1.4]">
                    {t.referAndEarnTitle}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" />
              </button>

              {/* 5. Help & Support */}
              <button
                type="button"
                onClick={() => setActivePanel("help")}
                className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-[#F5FAF5] dark:hover:bg-[#1D2D23]"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E8F5E9] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                    <HelpCircle className="h-4 w-4" />
                  </span>
                  <span className="truncate text-[15px] font-semibold leading-[1.4]">
                    {t.helpSupportTitle}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" />
              </button>

              {/* 6. Terms, Privacy & Account Controls */}
              <button
                type="button"
                onClick={() => setActivePanel("legal")}
                className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-[#F5FAF5] dark:hover:bg-[#1D2D23]"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E8F5E9] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                    <FileText className="h-4 w-4" />
                  </span>
                  <span className="truncate text-[15px] font-semibold leading-[1.4]">
                    {t.termsTitle}, {t.privacyPolicyTitle}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" />
              </button>
            </div>

            {supabaseUser && (
              <button
                type="button"
                onClick={signOutSupabase}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[12px] border border-rose-200 bg-rose-50 px-4 py-3 text-[15px] font-semibold leading-[1.2] text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300"
              >
                <LogOut className="h-4 w-4" />
                <span>{t.signOutBtn}</span>
              </button>
            )}
          </>
        )}

        {/* PANEL 1: EDIT PROFILE, VILLAGE & ACCOUNT */}
        {activePanel === "edit" && (
          <div className="space-y-4">
            <div className="rounded-[24px] border border-[#DCE8D8] bg-white p-4 shadow-card dark:border-[#26382E] dark:bg-[#16241C] space-y-3">
              <h3 className="ios-card-title text-[#1B5E20] dark:text-[#8BC34A]">
                {t.editProfileRowTitle}
              </h3>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-gray-600 dark:text-gray-300">
                  {t.farmerLabel}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    className="flex-1 rounded-[12px] border border-[#CBE0C4] bg-[#F8FCF6] px-3.5 py-2.5 text-sm font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (nameDraft.trim()) {
                        setFarmerName(nameDraft.trim());
                        setSavedNotice(true);
                        setTimeout(() => setSavedNotice(false), 2500);
                      }
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-[12px] bg-[#1B5E20] px-4 py-2 text-xs font-extrabold text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                  >
                    <Check className="h-4 w-4" />
                    <span>{t.saveBtn || "Save"}</span>
                  </button>
                </div>
                {savedNotice && (
                  <p className="text-xs font-bold text-emerald-700 dark:text-[#8BC34A]">
                    ✓ Saved
                  </p>
                )}
              </div>

              <div className="pt-2 border-t border-[#EDF3EB] dark:border-[#26382E]">
                <button
                  type="button"
                  onClick={() => setLocOpen(true)}
                  className="flex min-h-[48px] w-full items-center justify-between rounded-[12px] border border-[#CBE0C4] bg-[#F8FCF6] px-3.5 py-2.5 text-left text-xs font-bold text-[#1B5E20] dark:border-[#26382E] dark:bg-[#0B120E] dark:text-[#8BC34A]"
                >
                  <span className="flex items-center gap-2 truncate">
                    <MapPin className="h-4 w-4 shrink-0" />
                    <span className="truncate">
                      {location ? location.name : t.selectVillageTitle}
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0" />
                </button>
              </div>
            </div>

            <SupabaseAuthBox />
          </div>
        )}

        {/* PANEL 2A (SELLER ONLY): SELLER WALLET & ENCRYPTED BANK PAYOUT */}
        {activePanel === "seller_wallet" && isSellerView && <SellerWalletPanel />}

        {/* PANEL 2A-2 (SELLER ONLY): MY SHOP & CATALOG LISTINGS */}
        {activePanel === "seller_listings" && isSellerView && (
          <SellerHubPanel listingsOnly />
        )}

        {/* PANEL 2B-1 (BUYER ONLY): NON-WITHDRAWABLE REFUND & ORDER WALLET */}
        {activePanel === "buyer_wallet" && !isSellerView && (
          <div className="space-y-4">
            <div className="rounded-[24px] bg-gradient-to-br from-[#14532D] via-[#226E2F] to-[#4F9A36] p-5 text-white shadow-card">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-[#DCEDC8]">
                    {t.buyerWalletTitle} • {t.availableWalletBalanceLabel}
                  </p>
                  <p className="mt-1 flex items-center text-3xl font-black">
                    <IndianRupee className="mr-0.5 h-6 w-6 text-[#FDD835]" />
                    {buyerWalletBalance}
                  </p>
                </div>
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15">
                  <Wallet className="h-6 w-6 text-[#FDD835]" />
                </div>
              </div>
              <p className="mt-3 rounded-xl bg-black/20 px-3 py-2 text-xs leading-relaxed text-[#E8F5E9]">
                {t.buyerWalletNoWithdrawNote}
              </p>
            </div>

            {/* Add Money to Buyer Wallet via Razorpay */}
            <form
              onSubmit={handleBuyerWalletTopup}
              className="space-y-3 rounded-[24px] border border-[#DCE8D8] bg-white p-4 shadow-card dark:border-[#26382E] dark:bg-[#16241C]"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold flex items-center gap-1.5">
                  <CreditCard className="h-4 w-4 text-[#1B5E20] dark:text-[#8BC34A]" />
                  <span>Add Money via Razorpay (UPI / Card)</span>
                </h3>
                <span className="rounded-full bg-[#E8F5E9] px-2.5 py-0.5 text-[10px] font-extrabold text-[#1B5E20] dark:bg-[#0B120E] dark:text-[#8BC34A]">
                  Razorpay Test ✓
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[100, 500, 1000, 2000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setWalletTopupAmt(String(amt))}
                    className={`rounded-full border px-3 py-1 text-xs font-extrabold ${
                      walletTopupAmt === String(amt)
                        ? "border-[#1B5E20] bg-[#1B5E20] text-white"
                        : "border-[#CBE0C4] bg-[#F1F8E9] text-[#1B5E20] dark:border-[#26382E] dark:bg-[#0B120E] dark:text-[#8BC34A]"
                    }`}
                  >
                    ₹{amt}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="number"
                  min="1"
                  max="50000"
                  step="1"
                  required
                  value={walletTopupAmt}
                  onChange={(e) => setWalletTopupAmt(e.target.value)}
                  className="flex-1 rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2.5 text-sm font-extrabold dark:border-[#26382E] dark:bg-[#0B120E]"
                />
                <button
                  type="submit"
                  disabled={walletTopupBusy || !walletTopupAmt || Number(walletTopupAmt) < 1}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] bg-[#072654] px-4 py-2 text-xs font-extrabold text-white shadow-sm disabled:opacity-50"
                >
                  {walletTopupBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Add ₹{walletTopupAmt || 0}</span>
                </button>
              </div>
              {walletTopupMsg && (
                <p className="text-xs font-bold text-[#1B5E20] dark:text-[#8BC34A]">
                  {walletTopupMsg}
                </p>
              )}
            </form>

            <div className="space-y-2.5 rounded-[24px] border border-[#DCE8D8] bg-white p-4 shadow-card dark:border-[#26382E] dark:bg-[#16241C]">
              <h3 className="text-sm font-extrabold">{t.buyerWalletMenuTitle}</h3>
              {buyerWalletTxs.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[#CBE0C4] bg-[#F8FCF6] p-4 text-center text-xs font-semibold text-gray-500 dark:border-[#26382E] dark:bg-[#0B120E]">
                  {t.noWalletTxMsg}
                </p>
              ) : (
                <div className="space-y-2">
                  {buyerWalletTxs.map((tx) => {
                    const isCredit = tx.tx_type === "refund_credit";
                    return (
                      <div
                        key={tx.id}
                        className="flex items-center justify-between gap-2 rounded-2xl border border-[#DCE8D8] bg-[#F8FCF6] p-3 text-xs dark:border-[#26382E] dark:bg-[#0B120E]"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                              isCredit
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                            }`}
                          >
                            {isCredit ? (
                              <ArrowDownLeft className="h-4 w-4" />
                            ) : (
                              <ArrowUpRight className="h-4 w-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-extrabold">
                              {tx.note || (isCredit ? "Order Refund" : "Order Payment")}
                            </p>
                            <p className="text-[11px] text-gray-400">
                              {new Date(tx.created_at).toLocaleString("en-IN", {
                                day: "2-digit",
                                month: "short",
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 text-sm font-black ${
                            isCredit
                              ? "text-emerald-700 dark:text-emerald-300"
                              : "text-rose-700 dark:text-rose-400"
                          }`}
                        >
                          {isCredit ? `+₹${tx.amount}` : `-₹${tx.amount}`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* PANEL 2B (BUYER ONLY): SCANS & CERTIFICATES */}
        {activePanel === "activity" && !isSellerView && (
          <div className="space-y-3 rounded-[24px] border border-[#DCE8D8] bg-white p-4 shadow-card dark:border-[#26382E] dark:bg-[#16241C]">
            <h3 className="ios-card-title text-[#1B5E20] dark:text-[#8BC34A]">
              {t.buyerActivityRowTitle}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <Link
                href="/scan"
                className="rounded-2xl bg-[#E8F5E9] p-4 text-center transition hover:opacity-90 dark:border dark:border-[#26382E] dark:bg-[#0B120E]"
              >
                <p className="text-2xl font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
                  {scanHistory.length}
                </p>
                <p className="mt-1 text-xs font-bold leading-[1.4] text-[#2E7D32] dark:text-gray-300">
                  {t.scansCount}
                </p>
              </Link>
              <Link
                href="/grade"
                className="rounded-2xl bg-[#E8F5E9] p-4 text-center transition hover:opacity-90 dark:border dark:border-[#26382E] dark:bg-[#0B120E]"
              >
                <p className="text-2xl font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
                  {certificates.length}
                </p>
                <p className="mt-1 text-xs font-bold leading-[1.4] text-[#2E7D32] dark:text-gray-300">
                  {t.certsCount}
                </p>
              </Link>
            </div>
          </div>
        )}

        {/* PANEL 3: NOTIFICATIONS ON / OFF TOGGLE */}
        {activePanel === "notifications" && (
          <div className="space-y-4 rounded-[24px] border border-[#DCE8D8] bg-white p-4 shadow-card dark:border-[#26382E] dark:bg-[#16241C]">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#E8F5E9] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                <Bell className="h-5 w-5" />
              </div>
              <div>
                <h3 className="ios-card-title">{t.notificationsLabel}</h3>
                <p className="text-xs leading-[1.4] text-gray-500">
                  {notificationPermission === "denied"
                    ? t.alertsBlockedLabel
                    : t.alertsAllowDesc}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void toggleNotificationsEnabled()}
              className={`flex min-h-[48px] w-full items-center justify-between rounded-[12px] px-4 py-3 text-[15px] font-semibold leading-[1.2] transition ${
                notifIsActive
                  ? "bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] text-white shadow-sm"
                  : "border border-gray-200 bg-[#F5F7F5] text-gray-800 dark:border-[#26382E] dark:bg-[#0B120E] dark:text-gray-200"
              }`}
            >
              <span className="flex items-center gap-2">
                {notifIsActive ? (
                  <Bell className="h-4 w-4 text-[#FDD835]" />
                ) : (
                  <BellOff className="h-4 w-4" />
                )}
                <span>{t.notificationsLabel}</span>
              </span>
              <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-extrabold">
                {notifIsActive ? t.notifOnLabel : t.notifOffLabel}
              </span>
            </button>
          </div>
        )}

        {/* PANEL 4: REFER & EARN */}
        {activePanel === "refer" && (
          <div className="space-y-4 rounded-[24px] border border-[#A5D6A7] bg-white p-5 shadow-card dark:border-[#26382E] dark:bg-[#16241C]">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#FDD835] text-[#142815]">
                <Gift className="h-5 w-5" />
              </div>
              <div>
                <h3 className="ios-card-title">{t.referAndEarnTitle}</h3>
                <p className="text-xs leading-[1.4] text-gray-500">
                  {t.referAndEarnSubtitle}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border-2 border-dashed border-[#A5D6A7] bg-[#F8FCF6] p-4 text-center dark:border-[#2E7D32] dark:bg-[#0B120E]">
              <p className="text-xs font-bold text-gray-600 dark:text-gray-300">
                {t.referralCodeLabel}
              </p>
              <p className="mt-1 font-mono text-2xl font-black tracking-widest text-[#1B5E20] dark:text-[#8BC34A]">
                {referralCode}
              </p>
              {copiedNotice && (
                <p className="mt-1 text-xs font-bold text-emerald-700 dark:text-[#8BC34A]">
                  {t.copiedToast}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={copyReferralCode}
                className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-[12px] border border-[#2E7D32] bg-[#F8FCF6] px-3 py-3 text-xs font-extrabold text-[#1B5E20] dark:border-[#8BC34A] dark:bg-[#0B120E] dark:text-[#8BC34A]"
              >
                <Copy className="h-4 w-4" />
                <span>{t.copyCodeBtn}</span>
              </button>
              <button
                type="button"
                onClick={shareReferralOnWhatsApp}
                className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-[12px] bg-[#25D366] px-3 py-3 text-xs font-extrabold text-white shadow-sm"
              >
                <Share2 className="h-4 w-4" />
                <span>{t.shareReferralBtn}</span>
              </button>
            </div>
          </div>
        )}

        {/* PANEL 5: HELP & SUPPORT */}
        {activePanel === "help" && (
          <div className="space-y-4 rounded-[24px] border border-[#DCE8D8] bg-white p-5 shadow-card dark:border-[#26382E] dark:bg-[#16241C]">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#E8F5E9] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                <HelpCircle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="ios-card-title">{t.helpSupportTitle}</h3>
                <p className="text-xs leading-[1.4] text-gray-500">
                  {t.helpSupportSubtitle}
                </p>
              </div>
            </div>

            <a
              href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
                `MeKisan OS ${isSellerView ? "Seller" : "Buyer"} Support - ${farmerName}`
              )}`}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[12px] border border-[#2E7D32] bg-[#F8FCF6] px-4 py-3 text-xs font-extrabold text-[#1B5E20] dark:border-[#8BC34A] dark:bg-[#0B120E] dark:text-[#8BC34A]"
            >
              <Mail className="h-4 w-4" />
              <span>
                {t.contactEmailLabel}: {SUPPORT_EMAIL}
              </span>
            </a>

            <div className="space-y-2 rounded-2xl border border-[#DCE8D8] bg-[#F8FCF6] p-3.5 text-xs dark:border-[#26382E] dark:bg-[#0B120E]">
              <p className="font-extrabold text-[#142815] dark:text-[#F1F5F2]">
                {t.faqTitle}
              </p>
              {isSellerView ? (
                <>
                  <p className="leading-relaxed text-gray-600 dark:text-gray-300">
                    • <strong>{t.helpSellerCatalogTitle}</strong> {t.helpSellerCatalogDesc}
                  </p>
                  <p className="leading-relaxed text-gray-600 dark:text-gray-300">
                    • <strong>{t.helpSellerDispatchTitle}</strong> {t.helpSellerDispatchDesc}
                  </p>
                </>
              ) : (
                <>
                  <p className="leading-relaxed text-gray-600 dark:text-gray-300">
                    • <strong>{t.helpBuyerTrackTitle}</strong> {t.helpBuyerTrackDesc}
                  </p>
                  <p className="leading-relaxed text-gray-600 dark:text-gray-300">
                    • <strong>{t.helpBuyerScanTitle}</strong> {t.helpBuyerScanDesc}
                  </p>
                </>
              )}
            </div>
          </div>
        )}

        {/* PANEL 6: TERMS, PRIVACY, PWA & ACCOUNT */}
        {activePanel === "legal" && (
          <div className="space-y-4">
            {installPrompt && (
              <div className="rounded-[24px] bg-gradient-to-br from-[#14532D] via-[#226E2F] to-[#4F9A36] p-4 text-white shadow-card">
                <div className="flex items-start gap-3">
                  <KisanLogo className="h-12 w-12 shrink-0" alt="MeKisan OS" glow={false} />
                  <div className="flex-1">
                    <h3 className="ios-card-title">{t.installPwaTitle}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#DCEDC8]">
                      {t.installPwaDesc}
                    </p>
                    <button
                      onClick={handleInstallClick}
                      className="mt-3 rounded-full bg-[#8BC34A] px-4 py-2 text-xs font-extrabold text-[#0B120E]"
                    >
                      {t.installBtn}
                    </button>
                    {installedMsg && (
                      <p className="mt-2 text-xs font-bold text-[#A5D6A7]">✓ Installed!</p>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-3 rounded-[24px] border border-[#DCE8D8] bg-white p-4 shadow-card dark:border-[#26382E] dark:bg-[#16241C]">
              <h3 className="ios-card-title text-[#1B5E20] dark:text-[#8BC34A]">
                {t.legalSectionTitle}
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/privacy-policy"
                  className="flex items-center gap-2 rounded-xl border border-gray-200 bg-[#F8FCF6] px-3 py-2.5 text-xs leading-[1.4] font-bold dark:border-[#26382E] dark:bg-[#0B120E]"
                >
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#1B5E20] dark:text-[#8BC34A]" />
                  <span className="truncate">{t.privacyPolicyTitle}</span>
                </Link>
                <Link
                  href="/terms"
                  className="flex items-center gap-2 rounded-xl border border-gray-200 bg-[#F8FCF6] px-3 py-2.5 text-xs leading-[1.4] font-bold dark:border-[#26382E] dark:bg-[#0B120E]"
                >
                  <FileText className="h-4 w-4 shrink-0 text-[#1B5E20] dark:text-[#8BC34A]" />
                  <span className="truncate">{t.termsTitle}</span>
                </Link>
              </div>

              <button
                type="button"
                disabled={deleteBusy}
                onClick={async () => {
                  if (!window.confirm(t.deleteAccountConfirm)) return;
                  setDeleteBusy(true);
                  setDeleteMsg(null);
                  try {
                    if (accessToken) {
                      await fetch("/api/account/delete", {
                        method: "POST",
                        headers: { Authorization: `Bearer ${accessToken}` },
                      });
                    }
                    await signOutSupabase();
                    Object.keys(localStorage)
                      .filter((k) => k.startsWith("kisan_"))
                      .forEach((k) => localStorage.removeItem(k));
                    setDeleteMsg(t.accountDeletedMsg);
                  } finally {
                    setDeleteBusy(false);
                  }
                }}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[12px] border border-rose-200 bg-rose-50 py-2.5 text-xs font-extrabold text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"
              >
                <Trash2 className="h-4 w-4" />
                {supabaseUser ? t.deleteAccountBtn : t.clearLocalDataBtn}
              </button>

              {deleteMsg && (
                <p className="text-center text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  {deleteMsg}
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      <LocationModal open={locOpen} onClose={() => setLocOpen(false)} />
    </div>
  );
}

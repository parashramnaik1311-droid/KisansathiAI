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
  Camera,
  Loader2,
  RotateCcw,
  ShieldAlert,
  X,
} from "lucide-react";
import PageHeader from "@/components/PageHeader";
import SafePhoto from "@/components/SafePhoto";
import { useKisan } from "@/context/KisanContext";
import LocationModal from "@/components/LocationModal";
import SupabaseAuthBox from "@/components/SupabaseAuthBox";
import KisanLogo from "@/components/KisanLogo";
import SellerHubPanel from "@/components/SellerHubPanel";
import SellerWalletPanel from "@/components/SellerWalletPanel";
import ImageUploadStatus from "@/components/ImageUploadStatus";
import { useOptimizedImageUpload } from "@/lib/useOptimizedImageUpload";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { getDeviceFingerprintId } from "@/lib/deviceFingerprint";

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
  | "refunds"
  | "activity"
  | "notifications"
  | "refer"
  | "help"
  | "legal";

interface DeliveredOrderItem {
  id: string;
  order_code?: string;
  total_amount: number;
  status: string;
  delivery_status?: string | null;
  order_status?: string | null;
  delivered_at?: string | null;
  updated_at?: string | null;
  created_at: string;
  agro_shops?: { shop_name?: string | null } | null;
  items?: Array<{ name?: string; quantity?: number }>;
}

interface BuyerRefundRequestItem {
  id: string;
  order_id: string;
  reason_code: "DAMAGED_ITEM" | "WRONG_ITEM" | "MISSING_ITEM" | string;
  description?: string | null;
  proof_photo_url?: string | null;
  refund_amount: number;
  status: string;
  created_at: string;
}

interface BuyerWalletTx {
  id: string;
  order_id: string | null;
  tx_type: "refund_credit" | "order_debit" | "referral_credit";
  amount: number;
  note: string | null;
  created_at: string;
}

interface ReferralRoleData {
  ownCode: string;
  claim: {
    id: string;
    referral_code: string;
    status: "pending" | "applied" | "rewarded" | "cancelled";
    reward_amount: number;
    configured_value: number;
    order_id: string | null;
    note: string | null;
    claimed_at: string;
    rewarded_at: string | null;
  } | null;
  referredCount: number;
  totalBonusEarned?: number;
}

interface ReferralApiPayload {
  settings?: {
    referral_enabled: boolean;
    buyer_referral_enabled: boolean;
    buyer_referral_discount_pct: number;
    buyer_referral_max_discount: number;
    buyer_referral_min_order: number;
    seller_referral_enabled: boolean;
    seller_referral_bonus_pct: number;
    seller_referral_max_bonus: number;
    partner_referral_enabled: boolean;
    partner_referral_bonus_amount: number;
  };
  buyer?: ReferralRoleData | null;
  seller?: ReferralRoleData | null;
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
  const [referralData, setReferralData] = useState<ReferralApiPayload | null>(null);
  const [referralCodeInput, setReferralCodeInput] = useState("");
  const [referralApplyBusy, setReferralApplyBusy] = useState(false);
  const [referralApplyMsg, setReferralApplyMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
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
  const [sellerWalletBal, setSellerWalletBal] = useState<number | null>(null);
  const [deliveredOrders, setDeliveredOrders] = useState<DeliveredOrderItem[]>([]);
  const [refundRequests, setRefundRequests] = useState<BuyerRefundRequestItem[]>([]);
  const [refundLoading, setRefundLoading] = useState(false);
  const [refundTarget, setRefundTarget] = useState<DeliveredOrderItem | null>(null);
  const [refundReasonCode, setRefundReasonCode] = useState<
    "DAMAGED_ITEM" | "WRONG_ITEM" | "MISSING_ITEM"
  >("DAMAGED_ITEM");
  const [refundDesc, setRefundDesc] = useState("");
  const [refundPhoto, setRefundPhoto] = useState("");
  const [refundBusy, setRefundBusy] = useState(false);
  const [refundErr, setRefundErr] = useState<string | null>(null);
  const [refundSuccessMsg, setRefundSuccessMsg] = useState<string | null>(null);
  const [customAvatarUrl, setCustomAvatarUrl] = useState<string>("");
  const avatarUpload = useOptimizedImageUpload(accessToken);
  const refundUpload = useOptimizedImageUpload(accessToken);

  useEffect(() => {
    const metaAvatar =
      typeof supabaseUser?.user_metadata?.avatar_url === "string"
        ? supabaseUser.user_metadata.avatar_url.trim()
        : "";
    if (metaAvatar) {
      setCustomAvatarUrl(metaAvatar);
      return;
    }
    try {
      const saved = localStorage.getItem("kisan_user_avatar_url") || "";
      if (saved) setCustomAvatarUrl(saved);
    } catch {}
  }, [supabaseUser]);

  const isSellerView = Boolean(isSeller && appMode === "seller");

  const validPanels: ReadonlyArray<Exclude<ActivePanel, null>> = [
    "edit",
    "seller_listings",
    "seller_wallet",
    "buyer_wallet",
    "refunds",
    "activity",
    "notifications",
    "refer",
    "help",
    "legal",
  ];

  const openPanel = (panel: Exclude<ActivePanel, null>) => {
    setActivePanel(panel);
    if (typeof window !== "undefined") {
      const current = new URLSearchParams(window.location.search).get("panel");
      if (current !== panel) {
        window.history.pushState({ profilePanel: panel }, "", `/profile?panel=${panel}`);
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const closePanel = () => {
    if (
      typeof window !== "undefined" &&
      (window.history.state as { profilePanel?: string } | null)?.profilePanel
    ) {
      window.history.back();
      return;
    }
    setActivePanel(null);
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", "/profile");
    }
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncPanelFromUrl = () => {
      const sp = new URLSearchParams(window.location.search);
      const panelParam = sp.get("panel") as Exclude<ActivePanel, null> | null;
      if (!panelParam || !validPanels.includes(panelParam)) {
        setActivePanel(null);
        return;
      }
      if (panelParam === "seller_wallet" || panelParam === "seller_listings") {
        if (isSeller) {
          setAppMode("seller");
          setActivePanel(panelParam);
        } else {
          setActivePanel(null);
        }
        return;
      }
      if (panelParam === "edit") {
        setNameDraft(customFarmerName || farmerName);
        setSavedNotice(false);
      }
      setActivePanel(panelParam);
    };

    syncPanelFromUrl();
    window.addEventListener("popstate", syncPanelFromUrl);
    return () => window.removeEventListener("popstate", syncPanelFromUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSeller, setAppMode]);

  useEffect(() => {
    if (!accessToken || isSellerView) return;
    let alive = true;
    const loadRefundData = async () => {
      if (activePanel === "refunds") setRefundLoading(true);
      try {
        const headers = { Authorization: `Bearer ${accessToken}` };
        const [ordRes, refRes] = await Promise.all([
          fetch("/api/orders", { headers, cache: "no-store" }),
          fetch("/api/refunds", { headers, cache: "no-store" }),
        ]);
        const [ordJson, refJson] = await Promise.all([
          ordRes.json().catch(() => ({})),
          refRes.json().catch(() => ({})),
        ]);
        if (!alive) return;
        if (ordRes.ok && Array.isArray(ordJson?.orders)) {
          setDeliveredOrders(
            (ordJson.orders as DeliveredOrderItem[]).filter(
              (o) =>
                o.status === "delivered" ||
                o.delivery_status === "delivered" ||
                o.order_status === "delivered"
            )
          );
        }
        if (refRes.ok && Array.isArray(refJson?.refunds)) {
          setRefundRequests(refJson.refunds as BuyerRefundRequestItem[]);
        }
      } catch {
      } finally {
        if (alive) setRefundLoading(false);
      }
    };
    void loadRefundData();
    return () => {
      alive = false;
    };
  }, [accessToken, isSellerView, activePanel]);

  const handleConfirmProfileRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundTarget || !accessToken) return;
    if (!refundPhoto) {
      setRefundErr("Clear photo proof of the damaged, wrong, or missing item is mandatory.");
      return;
    }
    setRefundBusy(true);
    setRefundErr(null);
    setRefundSuccessMsg(null);
    try {
      const res = await fetch("/api/refunds", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          order_id: refundTarget.id,
          reason_code: refundReasonCode,
          description: refundDesc.trim(),
          proof_photo_url: refundPhoto,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || "Failed to submit refund request");
      }
      if (json?.refund) {
        setRefundRequests((prev) => [json.refund as BuyerRefundRequestItem, ...prev]);
      }
      setRefundTarget(null);
      setRefundPhoto("");
      setRefundDesc("");
      setRefundSuccessMsg(
        language === "mr"
          ? "रिफंड / परतावा विनंती यशस्वीरीत्या नोंदवली गेली ✓"
          : "Return / Refund request submitted successfully ✓"
      );
    } catch (err) {
      setRefundErr(err instanceof Error ? err.message : "Failed to submit refund request");
    } finally {
      setRefundBusy(false);
    }
  };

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

    fetch("/api/referrals?role=all", {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setReferralData(d as ReferralApiPayload);
      })
      .catch(() => {});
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

  const activeRoleKey: "seller" | "buyer" = isSellerView ? "seller" : "buyer";
  const activeRoleReferral = isSellerView ? referralData?.seller : referralData?.buyer;
  const referralSettings = referralData?.settings;

  const referralCode =
    activeRoleReferral?.ownCode ||
    (() => {
      const baseId = supabaseUser?.id || farmerPhone || farmerName || "MEKI";
      const clean = String(baseId).replace(/[^a-zA-Z0-9]/g, "").slice(0, 6).toUpperCase();
      return `${isSellerView ? "MKSELL" : "MKBUY"}-${clean || "2026"}`;
    })();

  const handleApplyReferralCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) {
      setReferralApplyMsg({
        type: "err",
        text: language === "mr" ? "कृपया आधी लॉगिन करा." : "Please sign in first.",
      });
      return;
    }
    const clean = referralCodeInput.trim().toUpperCase();
    if (!clean || clean.length < 4) {
      setReferralApplyMsg({
        type: "err",
        text: language === "mr" ? "कृपया वैध रेफरल कोड टाका." : "Please enter a valid referral code.",
      });
      return;
    }
    setReferralApplyBusy(true);
    setReferralApplyMsg(null);
    try {
      const deviceId = getDeviceFingerprintId();
      const res = await fetch("/api/referrals", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
          "x-device-id": deviceId,
        },
        body: JSON.stringify({
          role: activeRoleKey,
          referral_code: clean,
          phone: farmerPhone || undefined,
          device_fingerprint_id: deviceId,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setReferralApplyMsg({
          type: "err",
          text: json?.error || "Failed to apply referral code.",
        });
        return;
      }
      setReferralCodeInput("");
      setReferralApplyMsg({
        type: "ok",
        text:
          activeRoleKey === "seller"
            ? language === "mr"
              ? `कोड ${clean} लागू झाला ✓ — पुढील पूर्ण ऑर्डरवर ${json?.settings?.seller_referral_bonus_pct ?? 10}% बोनस मिळेल!`
              : `Code ${clean} applied ✓ — Earn ${json?.settings?.seller_referral_bonus_pct ?? 10}% bonus on your next completed order!`
            : language === "mr"
            ? `कोड ${clean} लागू झाला ✓ — पुढील ऑर्डरवर ${json?.settings?.buyer_referral_discount_pct ?? 10}% सूट मिळेल!`
            : `Code ${clean} applied ✓ — Get ${json?.settings?.buyer_referral_discount_pct ?? 10}% OFF on your next order!`,
      });
      const refRes = await fetch("/api/referrals?role=all", {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
      });
      if (refRes.ok) {
        setReferralData((await refRes.json()) as ReferralApiPayload);
      }
    } catch {
      setReferralApplyMsg({
        type: "err",
        text: "Network error while applying referral code.",
      });
    } finally {
      setReferralApplyBusy(false);
    }
  };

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
      <PageHeader
        title={t.profileTitle}
        subtitle={t.profileSubtitle}
        onBack={activePanel !== null ? closePanel : undefined}
      />

      <div className="space-y-4 px-4 pt-4 pb-8 lg:px-0">
        {/* Top User Identity Banner */}
        <div className="rounded-[24px] border border-[#DCE8D8] bg-white p-4 shadow-card dark:border-[#26382E] dark:bg-[#16241C]">
          <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <label className="group relative shrink-0 cursor-pointer" title="Update Profile Photo">
              <SafePhoto
                src={customAvatarUrl || FARMER_PHOTO}
                alt={farmerName}
                className="h-14 w-14 shrink-0 rounded-full border-2 border-[#2E7D32] object-cover dark:border-[#8BC34A]"
              />
              <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-[#1B5E20] text-white shadow-sm transition group-hover:scale-105 dark:border-[#16241C] dark:bg-[#8BC34A] dark:text-[#0B120E]">
                {avatarUpload.state.busy ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Camera className="h-3 w-3" />
                )}
              </span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={avatarUpload.state.busy}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  await avatarUpload.runUpload({
                    file,
                    folderPath: `avatars/${supabaseUser?.id || "farmer"}`,
                    category: "avatar",
                    oldImageUrl: customAvatarUrl || null,
                    onSuccess: async (res) => {
                      setCustomAvatarUrl(res.publicUrl);
                      try {
                        localStorage.setItem("kisan_user_avatar_url", res.publicUrl);
                      } catch {}
                      const sb = getSupabaseBrowserClient();
                      if (sb && supabaseUser) {
                        await sb.auth.updateUser({
                          data: { avatar_url: res.publicUrl },
                        }).catch(() => {});
                      }
                    },
                  });
                }}
              />
            </label>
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
                closePanel();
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
          <ImageUploadStatus
            busy={avatarUpload.state.busy}
            progressText={avatarUpload.state.progressText}
            progressPct={avatarUpload.state.progressPct}
            errorText={avatarUpload.state.errorText}
            onRetry={() => void avatarUpload.retryLast()}
          />
        </div>

        {/* Sub-view Back Button */}
        {activePanel !== null && (
          <button
            type="button"
            onClick={closePanel}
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
                  openPanel("edit");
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
                    onClick={() => openPanel("seller_wallet")}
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
                    onClick={() => openPanel("seller_listings")}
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
                    onClick={() => openPanel("buyer_wallet")}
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
                    onClick={() => {
                      setRefundSuccessMsg(null);
                      openPanel("refunds");
                    }}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-[#F5FAF5] dark:hover:bg-[#1D2D23]"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-[#FDD835]">
                        <RotateCcw className="h-4 w-4" />
                      </span>
                      <span className="truncate text-[15px] font-semibold leading-[1.4]">
                        Return / Refund
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold leading-[1.2] text-amber-900 dark:bg-amber-950/50 dark:text-[#FDD835]">
                        7 Days
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openPanel("activity")}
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
                  onClick={() => openPanel("notifications")}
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
                onClick={() => openPanel("refer")}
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
                onClick={() => openPanel("help")}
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
                onClick={() => openPanel("legal")}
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

        {/* PANEL 2B-1B (BUYER ONLY): 7-DAY RETURN & REFUND POLICY PANEL */}
        {activePanel === "refunds" && !isSellerView && (
          <div className="space-y-4">
            <div className="rounded-[24px] border border-amber-300 bg-amber-50 p-4 shadow-card dark:border-amber-900/60 dark:bg-amber-950/30">
              <div className="flex items-start gap-2.5">
                <RotateCcw className="mt-0.5 h-5 w-5 shrink-0 text-amber-800 dark:text-[#FDD835]" />
                <div className="space-y-1">
                  <h3 className="text-sm font-black text-amber-950 dark:text-amber-100">
                    {language === "mr"
                      ? "७ दिवसांचे परतावा व रिफंड धोरण (7-Day Return & Refund Policy)"
                      : "7-Day Return & Refund Policy"}
                  </h3>
                  <p className="text-xs font-medium leading-relaxed text-amber-900 dark:text-amber-200">
                    {language === "mr"
                      ? "पोहोचलेल्या (Delivered) ऑर्डरवर डिलिव्हरीपासून ७ दिवसांच्या आत खराब वस्तू (Damaged), चुकीची वस्तू (Wrong) किंवा कमी वस्तू (Missing) असल्यास फोटो पुराव्यासह Return / Refund विनंती करता येते."
                      : "Delivered orders are eligible for Return / Refund strictly within 7 days of delivery for Damaged, Wrong, or Missing items with mandatory photo proof."}
                  </p>
                </div>
              </div>
            </div>

            {refundSuccessMsg && (
              <div className="rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-extrabold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                {refundSuccessMsg}
              </div>
            )}

            <div className="space-y-3 rounded-[24px] border border-[#DCE8D8] bg-white p-4 shadow-card dark:border-[#26382E] dark:bg-[#16241C]">
              <div className="flex items-center justify-between">
                <h3 className="ios-card-title text-[#1B5E20] dark:text-[#8BC34A]">
                  {language === "mr" ? "पोहोचलेल्या ऑर्डर्स (Delivered Orders)" : "Delivered Orders (7-Day Window)"}
                </h3>
                <span className="text-xs font-bold text-gray-500">
                  {deliveredOrders.length} orders
                </span>
              </div>

              {refundLoading ? (
                <div className="flex items-center justify-center py-6 text-xs font-semibold text-gray-500">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Loading orders...
                </div>
              ) : deliveredOrders.length === 0 ? (
                <p className="rounded-2xl bg-[#F5F7F5] p-4 text-center text-xs font-semibold text-gray-500 dark:bg-[#0B120E] dark:text-gray-400">
                  {language === "mr"
                    ? "सध्या कोणतीही पोहोचलेली (Delivered) ऑर्डर उपलब्ध नाही."
                    : "No delivered orders available for return or refund yet."}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {deliveredOrders.map((ord) => {
                    const existingRef = refundRequests.find((r) => r.order_id === ord.id);
                    const refDateStr = ord.delivered_at || ord.updated_at || ord.created_at;
                    const deliveredMs = refDateStr ? new Date(refDateStr).getTime() : 0;
                    const daysElapsed =
                      deliveredMs > 0
                        ? Math.floor((Date.now() - deliveredMs) / (24 * 60 * 60 * 1000))
                        : 0;
                    const within7Days = daysElapsed <= 7;
                    const daysLeft = Math.max(0, 7 - daysElapsed);

                    return (
                      <div
                        key={ord.id}
                        className="rounded-2xl border border-[#DCE8D8] bg-[#F8FCF6] p-3.5 text-xs dark:border-[#26382E] dark:bg-[#0B120E] space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-mono font-black text-[#1B5E20] dark:text-[#8BC34A]">
                              #{ord.order_code || ord.id.slice(0, 8)}
                            </p>
                            <p className="truncate font-bold text-gray-800 dark:text-gray-100">
                              {ord.agro_shops?.shop_name || "MeKisan Agro Shop"}
                            </p>
                            <p className="text-[11px] text-gray-500">
                              ₹{Number(ord.total_amount || 0).toFixed(2)} •{" "}
                              {new Date(refDateStr).toLocaleDateString("en-IN", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              })}
                            </p>
                          </div>

                          {existingRef ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-900 dark:bg-amber-950/50 dark:text-amber-200 shrink-0">
                              <ShieldAlert className="h-3.5 w-3.5" />
                              {existingRef.status}
                            </span>
                          ) : within7Days ? (
                            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[10.5px] font-extrabold text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 shrink-0">
                              {daysLeft === 0 ? "Last day (7d)" : `${daysLeft}d left`}
                            </span>
                          ) : (
                            <span className="rounded-full bg-gray-200 px-2.5 py-1 text-[10.5px] font-bold text-gray-600 dark:bg-gray-800 dark:text-gray-400 shrink-0">
                              7-day expired
                            </span>
                          )}
                        </div>

                        {existingRef ? (
                          <div className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 border border-amber-200 dark:bg-[#16241C] dark:border-amber-900/40">
                            <span className="font-semibold text-gray-700 dark:text-gray-200">
                              Reason: {existingRef.reason_code.replace(/_/g, " ")}
                            </span>
                            {existingRef.proof_photo_url && (
                              <img
                                src={existingRef.proof_photo_url}
                                alt="Refund proof"
                                className="h-9 w-11 rounded-md object-cover border"
                              />
                            )}
                          </div>
                        ) : within7Days ? (
                          <button
                            type="button"
                            onClick={() => {
                              setRefundTarget(ord);
                              setRefundReasonCode("DAMAGED_ITEM");
                              setRefundDesc("");
                              setRefundPhoto("");
                              setRefundErr(null);
                            }}
                            className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-[12px] border border-amber-400 bg-amber-50 px-3 py-2 text-xs font-extrabold text-amber-950 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/30 dark:text-[#FDD835]"
                          >
                            <Camera className="h-3.5 w-3.5" />
                            <span>Return / Refund</span>
                          </button>
                        ) : null}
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
            <div className="flex items-center justify-between gap-3">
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
              {typeof activeRoleReferral?.referredCount === "number" && (
                <span className="rounded-full bg-[#E8F5E9] px-2.5 py-1 text-[11px] font-extrabold text-[#1B5E20] dark:bg-[#0B120E] dark:text-[#8BC34A]">
                  {activeRoleReferral.referredCount} Referred
                </span>
              )}
            </div>

            {/* Live Admin-Configured Offer Banner */}
            {(() => {
              const masterOn = referralSettings?.referral_enabled ?? true;
              const roleOn = isSellerView
                ? referralSettings?.seller_referral_enabled ?? true
                : referralSettings?.buyer_referral_enabled ?? true;
              const pctVal = isSellerView
                ? referralSettings?.seller_referral_bonus_pct ?? 10
                : referralSettings?.buyer_referral_discount_pct ?? 10;
              if (!masterOn || !roleOn) {
                return (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                    {language === "mr"
                      ? "सध्या रेफरल प्रोग्राम Admin कडून तात्पुरता बंद (Paused) आहे."
                      : "Referral rewards are currently paused by Admin."}
                  </div>
                );
              }
              return (
                <div className="rounded-2xl border border-emerald-200 bg-[#E8F5E9] px-3.5 py-2.5 text-xs font-extrabold text-[#14532D] dark:border-[#2E7D32] dark:bg-[#0B120E] dark:text-[#A5D6A7]">
                  {isSellerView
                    ? language === "mr"
                      ? `🎁 सेलर ऑफर: रेफरल कोड जोडा आणि पुढील पूर्ण ऑर्डरवर ${pctVal}% एक्स्ट्रा बोनस थेट वॉलेटमध्ये मिळवा!`
                      : `🎁 Seller Offer: Enter a referral code & earn ${pctVal}% Extra Bonus on your next completed order!`
                    : language === "mr"
                    ? `🎁 शेतकरी ऑफर: रेफरल कोड जोडा आणि तुमच्या पुढील ऑर्डरवर ${pctVal}% सवलत (OFF) मिळवा!`
                    : `🎁 Buyer Offer: Enter a referral code & get ${pctVal}% OFF on your next order!`}
                </div>
              );
            })()}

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

            {/* Enter / Add Referral Code Section */}
            <div className="space-y-2.5 border-t border-[#DCE8D8] pt-4 dark:border-[#26382E]">
              <p className="text-xs font-extrabold text-[#142815] dark:text-[#F1F5F2]">
                {language === "mr"
                  ? "मित्र किंवा पार्टनरचा रेफरल कोड जोडा (Add Referral Code)"
                  : language === "hi"
                  ? "रेफरल कोड दर्ज करें (Add Referral Code)"
                  : "Have a Referral Code? (Add & Claim Reward)"}
              </p>

              {activeRoleReferral?.claim ? (
                <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs dark:border-emerald-800 dark:bg-emerald-950/40 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-black text-[#14532D] dark:text-[#8BC34A]">
                      {activeRoleReferral.claim.referral_code}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
                        activeRoleReferral.claim.status === "rewarded"
                          ? "bg-emerald-600 text-white"
                          : activeRoleReferral.claim.status === "cancelled"
                          ? "bg-rose-600 text-white"
                          : "bg-amber-400 text-[#142815]"
                      }`}
                    >
                      {activeRoleReferral.claim.status === "rewarded"
                        ? isSellerView
                          ? `Bonus Earned: ₹${activeRoleReferral.claim.reward_amount}`
                          : `Saved ₹${activeRoleReferral.claim.reward_amount}`
                        : activeRoleReferral.claim.status === "cancelled"
                        ? "Cancelled"
                        : isSellerView
                        ? `Ready (${referralSettings?.seller_referral_bonus_pct ?? 10}% Bonus)`
                        : `Ready (${referralSettings?.buyer_referral_discount_pct ?? 10}% OFF Next Order)`}
                    </span>
                  </div>
                  {activeRoleReferral.claim.note && (
                    <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-200">
                      {activeRoleReferral.claim.note}
                    </p>
                  )}
                </div>
              ) : (
                <form onSubmit={handleApplyReferralCode} className="flex gap-2">
                  <input
                    type="text"
                    value={referralCodeInput}
                    onChange={(e) =>
                      setReferralCodeInput(e.target.value.toUpperCase().replace(/\s+/g, ""))
                    }
                    placeholder="MKBUY-XXXXXX / MKSELL-..."
                    className="min-w-0 flex-1 rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2.5 font-mono text-xs font-extrabold uppercase focus:border-[#2E7D32] focus:outline-none dark:border-[#26382E] dark:bg-[#0B120E]"
                  />
                  <button
                    type="submit"
                    disabled={
                      referralApplyBusy ||
                      !(referralSettings?.referral_enabled ?? true) ||
                      !(isSellerView
                        ? referralSettings?.seller_referral_enabled ?? true
                        : referralSettings?.buyer_referral_enabled ?? true)
                    }
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl bg-[#1B5E20] px-4 text-xs font-extrabold text-white transition hover:bg-[#14532D] disabled:opacity-50 dark:bg-[#8BC34A] dark:text-[#0B120E]"
                  >
                    {referralApplyBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : language === "mr" ? (
                      "लागू करा"
                    ) : (
                      "Apply"
                    )}
                  </button>
                </form>
              )}

              {referralApplyMsg && (
                <p
                  className={`rounded-xl px-3 py-2 text-xs font-bold ${
                    referralApplyMsg.type === "ok"
                      ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                      : "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
                  }`}
                >
                  {referralApplyMsg.text}
                </p>
              )}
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

      {/* Buyer Photo-Proof 7-Day Return / Refund Modal */}
      {refundTarget && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center">
          <form
            onSubmit={handleConfirmProfileRefund}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-5 text-[#142815] shadow-2xl dark:border dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#F1F5F2] sm:rounded-[28px]"
          >
            <div className="flex items-center justify-between">
              <h3 className="ios-card-title">
                Return / Refund ({refundTarget.order_code || refundTarget.id.slice(0, 8)})
              </h3>
              <button
                type="button"
                onClick={() => setRefundTarget(null)}
                className="rounded-full bg-gray-100 p-1.5 text-gray-600 dark:bg-[#0B120E]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs font-medium text-gray-500 dark:text-gray-400">
              7-Day Return Policy: strictly for Damaged Item, Wrong Item, or Missing Item with mandatory photo proof.
            </p>

            <div className="mt-3 space-y-2 text-xs">
              {(
                [
                  { id: "DAMAGED_ITEM", label: "DAMAGED_ITEM — Broken / Leaking / Expired product" },
                  { id: "WRONG_ITEM", label: "WRONG_ITEM — Received different product/brand" },
                  { id: "MISSING_ITEM", label: "MISSING_ITEM — Item missing from delivered parcel" },
                ] as const
              ).map((opt) => (
                <label
                  key={opt.id}
                  className={`flex cursor-pointer items-center gap-2 rounded-xl border p-3 font-bold ${
                    refundReasonCode === opt.id
                      ? "border-[#1B5E20] bg-[#E8F5E9] text-[#1B5E20] dark:border-[#8BC34A] dark:bg-[#0B120E] dark:text-[#8BC34A]"
                      : "border-[#DCE8D8] bg-[#F8FCF6] dark:border-[#26382E] dark:bg-[#0B120E]"
                  }`}
                >
                  <input
                    type="radio"
                    name="refund_reason_code"
                    checked={refundReasonCode === opt.id}
                    onChange={() => setRefundReasonCode(opt.id)}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}

              <textarea
                rows={2}
                value={refundDesc}
                onChange={(e) => setRefundDesc(e.target.value)}
                placeholder="Describe the issue clearly (optional)"
                className="w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2 font-medium dark:border-[#26382E] dark:bg-[#0B120E]"
              />

              <div className="rounded-xl border border-dashed border-[#8BC34A] bg-[#F8FCF6] p-3 dark:border-[#26382E] dark:bg-[#0B120E]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
                    Mandatory Photo Proof *
                  </span>
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#1B5E20] px-3 py-1 text-xs font-bold text-white dark:bg-[#8BC34A] dark:text-[#0B120E]">
                    <Camera className="h-3.5 w-3.5" />
                    <span>{refundPhoto ? "Change Photo" : "Upload Photo"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      disabled={refundUpload.state.busy}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (!file) return;
                        await refundUpload.runUpload({
                          file,
                          folderPath: `refund-proofs/${supabaseUser?.id || "buyer"}`,
                          category: "delivery_proof",
                          oldImageUrl: refundPhoto || null,
                          onSuccess: (res) => {
                            setRefundPhoto(res.publicUrl);
                            setRefundErr(null);
                          },
                        });
                      }}
                    />
                  </label>
                </div>
                <ImageUploadStatus
                  busy={refundUpload.state.busy}
                  progressText={refundUpload.state.progressText}
                  progressPct={refundUpload.state.progressPct}
                  errorText={refundUpload.state.errorText}
                  onRetry={() => void refundUpload.retryLast()}
                />
                {refundPhoto && (
                  <div className="mt-2 flex items-center gap-2">
                    <img src={refundPhoto} alt="Proof" className="h-16 w-20 rounded-lg object-cover border" />
                    <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                      Photo attached ✓
                    </span>
                  </div>
                )}
              </div>
            </div>

            {refundErr && (
              <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                {refundErr}
              </p>
            )}

            <button
              type="submit"
              disabled={refundBusy || refundUpload.state.busy || !refundPhoto}
              className="ios-btn-primary mt-4 w-full bg-[#1B5E20] px-4 text-white shadow disabled:opacity-50"
            >
              {refundBusy ? "Submitting..." : "Submit Photo-Proof Refund Request"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

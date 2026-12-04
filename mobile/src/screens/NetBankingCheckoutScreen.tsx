import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  FlatList,
  Modal,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import RazorpayCheckout from "react-native-razorpay";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ALL_INDIAN_BANKS, POPULAR_INDIAN_BANKS } from "../constants/indianBanks";
import type {
  BankOption,
  BuyerProfileInput,
  CartCheckoutItem,
  CreateNetBankingOrderResponse,
  NetBankingFlowStage,
  VerifyNetBankingPaymentResponse,
} from "../types/netbanking";

export interface NetBankingCheckoutScreenProps {
  supabase: SupabaseClient;
  shopId: string;
  shopName: string;
  cartItems: CartCheckoutItem[];
  payableAmountInr: number;
  deliveryMode: "delivery" | "pickup" | "SELLER_SELF_DELIVERY";
  buyerProfile: BuyerProfileInput;
  language?: "en" | "mr";
  deviceFingerprintId?: string;
  onOrderConfirmed: (result: {
    orderId: string;
    orderCode: string;
    razorpayPaymentId: string;
    amountInr: number;
    bankCode: string;
  }) => void;
  onPendingReceipt: (result: {
    orderId: string;
    orderCode: string;
    razorpayOrderId: string;
    amountInr: number;
    bankCode: string;
  }) => void;
  onSwitchToUpi: () => void;
  onBack: () => void;
}

const POLL_INTERVAL_MS = 5000;
const POLL_MAX_SECONDS = 60;

function formatRupees(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

export const NetBankingCheckoutScreen: React.FC<NetBankingCheckoutScreenProps> = ({
  supabase,
  shopId,
  shopName,
  cartItems,
  payableAmountInr,
  deliveryMode,
  buyerProfile,
  language = "en",
  deviceFingerprintId,
  onOrderConfirmed,
  onPendingReceipt,
  onSwitchToUpi,
  onBack,
}) => {
  const isMr = language === "mr";
  const [selectedBank, setSelectedBank] = useState<BankOption>(POPULAR_INDIAN_BANKS[1]); // HDFC default or user picks
  const [searchQuery, setSearchQuery] = useState("");
  const [stage, setStage] = useState<NetBankingFlowStage>("select_bank");
  const [errorTitle, setErrorTitle] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [activeOrderInfo, setActiveOrderInfo] = useState<{
    orderId: string;
    orderCode: string;
    razorpayOrderId: string;
    amountInr: number;
  } | null>(null);
  const [pollSecondsLeft, setPollSecondsLeft] = useState<number>(POLL_MAX_SECONDS);

  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pollElapsedRef = useRef<number>(0);

  const filteredBanks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return ALL_INDIAN_BANKS;
    return ALL_INDIAN_BANKS.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.shortName.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q) ||
        b.marathiName.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  // Prevent hardware back navigation while connecting to the bank or verifying
  useEffect(() => {
    const isLocked =
      stage === "connecting_bank" ||
      stage === "verifying_payment" ||
      stage === "delayed_polling";
    const sub = BackHandler.addEventListener("hardwareBackPress", () => isLocked);
    return () => sub.remove();
  }, [stage]);

  // Cleanup polling interval on unmount
  useEffect(() => {
    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, []);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  // Poll Supabase `orders` table every 5 seconds (up to 60 seconds) for delayed bank webhook
  const startDelayedBankPolling = useCallback(
    (orderMeta: {
      orderId: string;
      orderCode: string;
      razorpayOrderId: string;
      amountInr: number;
      bankCode: string;
    }) => {
      stopPolling();
      setStage("delayed_polling");
      pollElapsedRef.current = 0;
      setPollSecondsLeft(POLL_MAX_SECONDS);

      const checkOrderStatus = async () => {
        pollElapsedRef.current += POLL_INTERVAL_MS / 1000;
        const remaining = Math.max(0, POLL_MAX_SECONDS - pollElapsedRef.current);
        setPollSecondsLeft(remaining);

        try {
          const { data } = await supabase
            .from("orders")
            .select("id, order_code, payment_status, razorpay_payment_id, total_amount")
            .eq("id", orderMeta.orderId)
            .maybeSingle();

          const status = String(data?.payment_status || "").toLowerCase();
          if (status === "paid") {
            stopPolling();
            onOrderConfirmed({
              orderId: orderMeta.orderId,
              orderCode: data?.order_code || orderMeta.orderCode,
              razorpayPaymentId: data?.razorpay_payment_id || orderMeta.razorpayOrderId,
              amountInr: Number(data?.total_amount ?? orderMeta.amountInr),
              bankCode: orderMeta.bankCode,
            });
            return;
          }

          if (status === "failed") {
            stopPolling();
            setErrorTitle(isMr ? "बँक पेमेंट अयशस्वी झाले" : "Bank Payment Failed");
            setErrorMessage(
              isMr
                ? "तुमच्या बँकेने व्यवहार नाकारला आहे. कार्ट सुरक्षित आहे — UPI किंवा दुसरी बँक वापरून पुन्हा प्रयत्न करा."
                : "Your bank declined the transaction. Your cart is safe — retry with UPI or another bank."
            );
            setStage("failed_sheet");
            return;
          }
        } catch {
          // Continue polling until timeout window expires
        }

        if (pollElapsedRef.current >= POLL_MAX_SECONDS) {
          stopPolling();
          setStage("pending_receipt");
          onPendingReceipt(orderMeta);
        }
      };

      void checkOrderStatus();
      pollTimerRef.current = setInterval(() => {
        void checkOrderStatus();
      }, POLL_INTERVAL_MS);
    },
    [isMr, onOrderConfirmed, onPendingReceipt, stopPolling, supabase]
  );

  const handlePayViaNetBanking = async () => {
    setErrorTitle("");
    setErrorMessage("");
    setStage("connecting_bank");

    try {
      // 1. Call Supabase Edge Function to validate server cart total & create Razorpay Order
      const { data: orderData, error: fnErr } =
        await supabase.functions.invoke<CreateNetBankingOrderResponse>(
          "create-netbanking-order",
          {
            body: {
              shop_id: shopId,
              selected_bank_code: selectedBank.code,
              cart_items: cartItems.map((item) => ({
                product_id: item.product_id,
                name: item.name,
                quantity: item.quantity,
              })),
              delivery_mode: deliveryMode,
              farmer_name: buyerProfile.name,
              mobile: buyerProfile.contact,
              village: buyerProfile.village,
              buyer_lat: buyerProfile.lat ?? null,
              buyer_lng: buyerProfile.lng ?? null,
              device_fingerprint_id: deviceFingerprintId,
            },
          }
        );

      if (fnErr || !orderData?.ok || !orderData?.razorpay_order_id) {
        throw new Error(
          orderData?.error || fnErr?.message || "Unable to initiate Net Banking order on server."
        );
      }

      const orderMeta = {
        orderId: orderData.order_id,
        orderCode: orderData.order_code,
        razorpayOrderId: orderData.razorpay_order_id,
        amountInr: orderData.amount_inr || payableAmountInr,
        bankCode: selectedBank.code,
      };
      setActiveOrderInfo(orderMeta);

      // 2. Open Razorpay Checkout SDK locked to chosen Net Banking bank code
      const cleanPhone = buyerProfile.contact.replace(/\D/g, "").slice(-10);
      const rzpResponse = await RazorpayCheckout.open({
        description: `Me-Kisan OS • ${shopName} (#${orderData.order_code})`,
        currency: orderData.currency || "INR",
        key: orderData.key_id,
        amount: orderData.amount,
        name: "Me-Kisan OS",
        order_id: orderData.razorpay_order_id,
        prefill: {
          name: buyerProfile.name,
          contact: cleanPhone,
          email: buyerProfile.email || "",
          method: "netbanking",
          bank: selectedBank.code,
        },
        theme: { color: "#1B5E20" },
      });

      // 3. Verify HMAC SHA256 signature via `verify-netbanking-payment` Edge Function
      setStage("verifying_payment");
      try {
        const { data: verifyData, error: verifyErr } =
          await supabase.functions.invoke<VerifyNetBankingPaymentResponse>(
            "verify-netbanking-payment",
            {
              body: {
                order_id: orderMeta.orderId,
                razorpay_order_id: rzpResponse.razorpay_order_id,
                razorpay_payment_id: rzpResponse.razorpay_payment_id,
                razorpay_signature: rzpResponse.razorpay_signature,
              },
            }
          );

        if (verifyErr || !verifyData?.verified) {
          // Network timeout or pending webhook confirmation -> switch to 60s bank confirmation poller
          startDelayedBankPolling(orderMeta);
          return;
        }

        onOrderConfirmed({
          orderId: orderMeta.orderId,
          orderCode: verifyData.order?.order_code || orderMeta.orderCode,
          razorpayPaymentId: rzpResponse.razorpay_payment_id,
          amountInr: Number(verifyData.order?.total_amount ?? orderMeta.amountInr),
          bankCode: selectedBank.code,
        });
      } catch {
        startDelayedBankPolling(orderMeta);
      }
    } catch (err: unknown) {
      const rzpErr = err as { code?: number; description?: string; message?: string };
      const isCancelled = rzpErr?.code === 0 || String(rzpErr?.description || "").toLowerCase().includes("cancel");

      setErrorTitle(
        isCancelled
          ? isMr
            ? "पेमेंट रद्द केले"
            : "Payment Cancelled"
          : isMr
          ? "नेट बँकिंग पेमेंट अयशस्वी"
          : "Net Banking Payment Failed"
      );
      setErrorMessage(
        rzpErr?.description ||
          rzpErr?.message ||
          (isMr
            ? "बँक व्यवहार पूर्ण होऊ शकला नाही. तुमचे कार्ट सुरक्षित आहे."
            : "Could not complete bank payment. Your cart items remain safe.")
      );
      setStage("failed_sheet");
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Top Bar */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={onBack}
          disabled={stage === "connecting_bank" || stage === "verifying_payment"}
          style={styles.backBtn}
        >
          <Text style={styles.backBtnText}>←</Text>
        </TouchableOpacity>
        <View style={styles.headerTitleBox}>
          <Text style={styles.headerTitle}>
            {isMr ? "नेट बँकिंग (Net Banking)" : "Pay via Net Banking"}
          </Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            Me-Kisan OS • {shopName}
          </Text>
        </View>
        <View style={styles.amountBadge}>
          <Text style={styles.amountBadgeText}>{formatRupees(payableAmountInr)}</Text>
        </View>
      </View>

      {/* Delayed Bank Confirmation State (Polls Supabase every 5s up to 60s) */}
      {stage === "delayed_polling" ? (
        <View style={styles.pollingCard}>
          <ActivityIndicator size="large" color="#1B5E20" />
          <Text style={styles.pollingTitle}>
            {isMr
              ? "पेमेंट प्रक्रिया सुरू आहे – बँकेच्या पुष्टीची प्रतीक्षा"
              : "Payment Processing – Waiting for bank confirmation"}
          </Text>
          <Text style={styles.pollingSubtitle}>
            {isMr
              ? `${selectedBank.marathiName} कडून कन्फर्मेशन तपासत आहोत... (${pollSecondsLeft}s)`
              : `Checking bank confirmation from ${selectedBank.shortName} automatically (${pollSecondsLeft}s left)`}
          </Text>
          {activeOrderInfo && (
            <Text style={styles.pollingRef}>Order #{activeOrderInfo.orderCode}</Text>
          )}
        </View>
      ) : (
        <FlatList
          data={filteredBanks}
          keyExtractor={(item) => item.code}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={
            <View style={styles.listHeader}>
              {/* Popular Indian Banks Quick-Select Grid */}
              <Text style={styles.sectionLabel}>
                {isMr ? "लोकप्रिय भारतीय बँका" : "Popular Indian Banks"}
              </Text>
              <View style={styles.popularGrid}>
                {POPULAR_INDIAN_BANKS.map((bank) => {
                  const selected = selectedBank.code === bank.code;
                  return (
                    <TouchableOpacity
                      key={bank.code}
                      activeOpacity={0.8}
                      onPress={() => setSelectedBank(bank)}
                      style={[styles.popularCard, selected && styles.popularCardSelected]}
                    >
                      <View
                        style={[
                          styles.bankBadgeCircle,
                          { backgroundColor: bank.accentBg },
                        ]}
                      >
                        <Text style={[styles.bankBadgeCode, { color: bank.accentText }]}>
                          {bank.shortName}
                        </Text>
                      </View>
                      <Text style={styles.popularBankName} numberOfLines={2}>
                        {isMr ? bank.marathiName : bank.name}
                      </Text>
                      <Text style={styles.popularBankCode}>{bank.code}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Real-time Search Bar above Full Bank List */}
              <Text style={[styles.sectionLabel, { marginTop: 18 }]}>
                {isMr ? "इतर सर्व बँका शोधा (ग्रामीण व राष्ट्रीयीकृत)" : "All Indian & Regional Banks"}
              </Text>
              <View style={styles.searchWrap}>
                <Text style={styles.searchIcon}>🔍</Text>
                <TextInput
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder={
                    isMr
                      ? "बँकेचे नाव किंवा कोड शोधा (उदा. SBI, महाराष्ट्र, सारस्वत)"
                      : "Search bank name or code (e.g. SBI, Saraswat, BOB)"
                  }
                  placeholderTextColor="#6B7280"
                  style={styles.searchInput}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                {searchQuery.length > 0 && (
                  <TouchableOpacity onPress={() => setSearchQuery("")}>
                    <Text style={styles.clearSearch}>✕</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          }
          renderItem={({ item }) => {
            const isSelected = selectedBank.code === item.code;
            return (
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => setSelectedBank(item)}
                style={[styles.bankRow, isSelected && styles.bankRowSelected]}
              >
                <View style={[styles.rowIcon, { backgroundColor: item.accentBg }]}>
                  <Text style={[styles.rowIconText, { color: item.accentText }]}>
                    {item.shortName.slice(0, 4)}
                  </Text>
                </View>
                <View style={styles.rowTextWrap}>
                  <Text style={styles.rowBankTitle}>{item.name}</Text>
                  <Text style={styles.rowBankSub}>
                    {item.marathiName} • {item.code}
                  </Text>
                </View>
                <View style={[styles.radioOuter, isSelected && styles.radioOuterActive]}>
                  {isSelected && <View style={styles.radioInner} />}
                </View>
              </TouchableOpacity>
            );
          }}
          ListEmptyComponent={
            <View style={styles.emptySearch}>
              <Text style={styles.emptySearchText}>
                {isMr
                  ? "जुळणारी बँक सापडली नाही. कृपया दुसरे नाव शोधा."
                  : "No matching bank found. Try another bank name or code."}
              </Text>
            </View>
          }
        />
      )}

      {/* Payment Failure / Cancellation Error Sheet (Preserves Cart) */}
      <Modal
        visible={stage === "failed_sheet"}
        transparent
        animationType="slide"
        onRequestClose={() => setStage("select_bank")}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.errorSheet}>
            <Text style={styles.errorSheetTitle}>{errorTitle}</Text>
            <Text style={styles.errorSheetBody}>{errorMessage}</Text>

            <TouchableOpacity
              style={styles.retryUpiBtn}
              onPress={() => {
                setStage("select_bank");
                onSwitchToUpi();
              }}
            >
              <Text style={styles.retryUpiBtnText}>
                {isMr ? "UPI वापरून पुन्हा प्रयत्न करा" : "Retry with UPI or Another Bank"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.chooseBankBtn}
              onPress={() => setStage("select_bank")}
            >
              <Text style={styles.chooseBankBtnText}>
                {isMr ? "दुसरी बँक निवडा" : "Select Another Bank"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Non-Dismissible Bank Redirection / Verification Overlay */}
      <Modal
        visible={stage === "connecting_bank" || stage === "verifying_payment"}
        transparent
        animationType="fade"
      >
        <View style={styles.overlayBackdrop}>
          <View style={styles.overlayCard}>
            <ActivityIndicator size="large" color="#1B5E20" />
            <Text style={styles.overlayTitle}>
              {stage === "verifying_payment"
                ? isMr
                  ? "पेमेंटची पडताळणी होत आहे..."
                  : "Verifying Payment Signature..."
                : isMr
                ? `${selectedBank.shortName} बँकेशी जोडत आहोत...`
                : `Connecting to ${selectedBank.shortName} NetBanking...`}
            </Text>
            <Text style={styles.overlayWarning}>
              Do not press back or close the app while connecting to your bank.
            </Text>
            <Text style={styles.overlayWarningMr}>
              बँकेशी जोडताना कृपया Back दाबू नका किंवा अ‍ॅप बंद करू नका.
            </Text>
          </View>
        </View>
      </Modal>

      {/* Sticky Bottom CTA Button */}
      {stage === "select_bank" && (
        <View style={styles.stickyFooter}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => void handlePayViaNetBanking()}
            style={styles.payCtaBtn}
          >
            <Text style={styles.payCtaText}>
              {`Pay ${formatRupees(payableAmountInr)} via ${selectedBank.shortName} NetBanking`}
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F5F7F5" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: "#14532D",
    gap: 12,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  backBtnText: { color: "#FFFFFF", fontSize: 18, fontWeight: "800" },
  headerTitleBox: { flex: 1 },
  headerTitle: { color: "#FFFFFF", fontSize: 16, fontWeight: "800", lineHeight: 24 },
  headerSubtitle: { color: "#DCEDC8", fontSize: 12, fontWeight: "600", lineHeight: 18 },
  amountBadge: {
    backgroundColor: "#FDD835",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  amountBadgeText: { color: "#0B2915", fontSize: 13, fontWeight: "900", lineHeight: 18 },
  listContent: { padding: 16, paddingBottom: 110 },
  listHeader: { marginBottom: 10 },
  sectionLabel: {
    fontSize: 13,
    fontWeight: "800",
    color: "#1B5E20",
    marginBottom: 10,
    lineHeight: 20,
  },
  popularGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 10,
  },
  popularCard: {
    width: "31%",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: "#DCE8D8",
    padding: 10,
    alignItems: "center",
  },
  popularCardSelected: {
    borderColor: "#1B5E20",
    backgroundColor: "#E8F5E9",
  },
  bankBadgeCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  bankBadgeCode: { fontSize: 12, fontWeight: "900", lineHeight: 16 },
  popularBankName: {
    fontSize: 12,
    fontWeight: "700",
    color: "#142815",
    textAlign: "center",
    lineHeight: 18,
  },
  popularBankCode: {
    fontSize: 10,
    fontWeight: "700",
    color: "#6B7280",
    marginTop: 2,
    lineHeight: 14,
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#CBE0C4",
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  searchIcon: { fontSize: 15, marginRight: 8 },
  searchInput: {
    flex: 1,
    paddingVertical: 11,
    fontSize: 14,
    fontWeight: "600",
    color: "#142815",
    lineHeight: 20,
  },
  clearSearch: { fontSize: 15, color: "#6B7280", paddingHorizontal: 6 },
  bankRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5ECE2",
    padding: 12,
    marginBottom: 8,
    gap: 12,
  },
  bankRowSelected: {
    borderColor: "#1B5E20",
    backgroundColor: "#F1F8E9",
  },
  rowIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  rowIconText: { fontSize: 11, fontWeight: "900" },
  rowTextWrap: { flex: 1 },
  rowBankTitle: { fontSize: 14, fontWeight: "700", color: "#142815", lineHeight: 21 },
  rowBankSub: { fontSize: 12, fontWeight: "500", color: "#4B5563", lineHeight: 18 },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: "#9CA3AF",
    alignItems: "center",
    justifyContent: "center",
  },
  radioOuterActive: { borderColor: "#1B5E20" },
  radioInner: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#1B5E20" },
  emptySearch: { padding: 24, alignItems: "center" },
  emptySearchText: { fontSize: 13, color: "#6B7280", textAlign: "center", lineHeight: 20 },
  stickyFooter: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "#FFFFFF",
    borderTopWidth: 1,
    borderTopColor: "#DCE8D8",
    padding: 14,
  },
  payCtaBtn: {
    backgroundColor: "#1B5E20",
    borderRadius: 14,
    paddingVertical: 15,
    paddingHorizontal: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  payCtaText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800", lineHeight: 22 },
  overlayBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.68)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  overlayCard: {
    width: "100%",
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 24,
    alignItems: "center",
    gap: 10,
  },
  overlayTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#14532D",
    textAlign: "center",
    lineHeight: 24,
  },
  overlayWarning: {
    fontSize: 13,
    fontWeight: "700",
    color: "#B45309",
    textAlign: "center",
    lineHeight: 20,
  },
  overlayWarningMr: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#92400E",
    textAlign: "center",
    lineHeight: 19,
  },
  pollingCard: {
    flex: 1,
    margin: 20,
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 24,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    borderWidth: 1,
    borderColor: "#DCE8D8",
  },
  pollingTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#14532D",
    textAlign: "center",
    lineHeight: 24,
  },
  pollingSubtitle: {
    fontSize: 13,
    fontWeight: "600",
    color: "#4B5563",
    textAlign: "center",
    lineHeight: 20,
  },
  pollingRef: { fontSize: 12, fontWeight: "700", color: "#1B5E20", lineHeight: 18 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "flex-end",
  },
  errorSheet: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 22,
    gap: 12,
  },
  errorSheetTitle: { fontSize: 17, fontWeight: "900", color: "#B91C1C", lineHeight: 24 },
  errorSheetBody: { fontSize: 13.5, fontWeight: "600", color: "#374151", lineHeight: 20 },
  retryUpiBtn: {
    backgroundColor: "#1B5E20",
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
  },
  retryUpiBtnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800", lineHeight: 20 },
  chooseBankBtn: {
    borderWidth: 1.5,
    borderColor: "#1B5E20",
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: "center",
  },
  chooseBankBtnText: { color: "#1B5E20", fontSize: 14, fontWeight: "800", lineHeight: 20 },
});

export default NetBankingCheckoutScreen;

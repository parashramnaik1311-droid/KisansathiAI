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
  itemTotalInr?: number;
  deliveryFeeInr?: number;
  platformFeeInr?: number;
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
  itemTotalInr,
  deliveryFeeInr = 0,
  platformFeeInr = 5,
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
  // No bank pre-selected initially — user explicitly selects a bank before Pay CTA unlocks
  const [selectedBank, setSelectedBank] = useState<BankOption | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [receiptName, setReceiptName] = useState(buyerProfile.name || "");
  const [receiptMobile, setReceiptMobile] = useState(
    (buyerProfile.contact || "").replace(/\D/g, "").slice(-10)
  );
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

  const computedItemTotal = useMemo(() => {
    if (typeof itemTotalInr === "number") return itemTotalInr;
    return Math.max(0, payableAmountInr - deliveryFeeInr - platformFeeInr);
  }, [itemTotalInr, payableAmountInr, deliveryFeeInr, platformFeeInr]);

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
    if (!selectedBank) return;
    const cleanPhone = receiptMobile.replace(/\D/g, "").slice(-10);
    if (receiptName.trim().length < 2 || cleanPhone.length < 10) {
      setErrorTitle(isMr ? "तपशील तपासा" : "Check Receipt Details");
      setErrorMessage(
        isMr
          ? "कृपया खातेधारकाचे नाव आणि १० अंकी मोबाईल नंबर प्रविष्ट करा."
          : "Please enter Account Holder Name and a valid 10-digit Mobile Number for your receipt."
      );
      setStage("failed_sheet");
      return;
    }

    setErrorTitle("");
    setErrorMessage("");
    setStage("connecting_bank");

    try {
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
              farmer_name: receiptName.trim(),
              mobile: cleanPhone,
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

      // Step 3: Open RazorpayCheckout directly on selected bank's Net Banking page
      const rzpResponse = await RazorpayCheckout.open({
        description: `Me-Kisan OS • ${shopName} (#${orderData.order_code})`,
        currency: orderData.currency || "INR",
        key: orderData.key_id,
        amount: orderData.amount,
        name: "Me-Kisan OS",
        order_id: orderData.razorpay_order_id,
        prefill: {
          name: receiptName.trim(),
          contact: cleanPhone,
          email: buyerProfile.email || "",
          method: "netbanking",
          bank: selectedBank.code,
        },
        theme: { color: "#1B5E20" },
      });

      // Step 4: Server-side HMAC SHA256 verification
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
      const isCancelled =
        rzpErr?.code === 0 ||
        String(rzpErr?.description || "").toLowerCase().includes("cancel");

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
            {isMr ? "नेट बँकिंग चेकआउट" : "Net Banking Checkout"}
          </Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            Me-Kisan OS • {shopName}
          </Text>
        </View>
        <View style={styles.amountBadge}>
          <Text style={styles.amountBadgeText}>{formatRupees(payableAmountInr)}</Text>
        </View>
      </View>

      {stage === "delayed_polling" ? (
        <View style={styles.pollingCard}>
          <ActivityIndicator size="large" color="#1B5E20" />
          <Text style={styles.pollingTitle}>
            Payment Processing – बँकेकडून कन्फर्मेशनची प्रतीक्षा आहे (Waiting for bank confirmation)
          </Text>
          <Text style={styles.pollingSubtitle}>
            {selectedBank
              ? `${selectedBank.shortName} (${selectedBank.code}) status check in progress... (${pollSecondsLeft}s left)`
              : `Checking confirmation automatically... (${pollSecondsLeft}s left)`}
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
              {/* 1. Popular Banks Quick-Select Grid */}
              <Text style={styles.sectionLabel}>
                {isMr ? "लोकप्रिय भारतीय बँका" : "Popular Indian Banks"}
              </Text>
              <View style={styles.popularGrid}>
                {POPULAR_INDIAN_BANKS.map((bank) => {
                  const selected = selectedBank?.code === bank.code;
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

              {/* 2. Search Bar above Full Commercial / Gramin / Co-op Bank List */}
              <Text style={[styles.sectionLabel, { marginTop: 18 }]}>
                {isMr ? "तुमची बँक शोधा (राष्ट्रीयीकृत / ग्रामीण / सहकारी)" : "All Commercial, Gramin & Co-op Banks"}
              </Text>
              <View style={styles.searchWrap}>
                <Text style={styles.searchIcon}>🔍</Text>
                <TextInput
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder="Search your bank / तुमची बँक शोधा"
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
            const isSelected = selectedBank?.code === item.code;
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
          ListFooterComponent={
            selectedBank ? (
              <View style={styles.confirmFormCard}>
                <View style={styles.confirmFormHeader}>
                  <View style={styles.confirmBankRow}>
                    <View
                      style={[
                        styles.rowIcon,
                        { backgroundColor: selectedBank.accentBg },
                      ]}
                    >
                      <Text style={[styles.rowIconText, { color: selectedBank.accentText }]}>
                        {selectedBank.shortName}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.confirmBankTitle}>
                        {selectedBank.name} ({selectedBank.code})
                      </Text>
                      <Text style={styles.confirmBankSub}>
                        {selectedBank.marathiName}
                      </Text>
                    </View>
                  </View>
                  <TouchableOpacity
                    onPress={() => setSelectedBank(null)}
                    style={styles.changeBankBtn}
                  >
                    <Text style={styles.changeBankText}>
                      {isMr ? "बँक बदला" : "Change Bank"}
                    </Text>
                  </TouchableOpacity>
                </View>

                <Text style={styles.formFieldLabel}>
                  {isMr ? "खातेधारक / ग्राहकाचे नाव (पावतीसाठी)" : "Account Holder / Customer Name (for Receipt)"}
                </Text>
                <TextInput
                  value={receiptName}
                  onChangeText={setReceiptName}
                  placeholder={isMr ? "पूर्ण नाव" : "Customer full name"}
                  style={styles.formInput}
                />

                <Text style={styles.formFieldLabel}>
                  {isMr ? "मोबाईल नंबर (OTP व पावतीसाठी)" : "Mobile Number"}
                </Text>
                <TextInput
                  value={receiptMobile}
                  onChangeText={setReceiptMobile}
                  keyboardType="phone-pad"
                  maxLength={10}
                  placeholder="10-digit mobile number"
                  style={styles.formInput}
                />

                <View style={styles.breakdownBox}>
                  <View style={styles.breakdownRow}>
                    <Text style={styles.breakdownLabel}>
                      {isMr ? "वस्तूंची रक्कम (Item Total)" : "Item Total"}
                    </Text>
                    <Text style={styles.breakdownValue}>{formatRupees(computedItemTotal)}</Text>
                  </View>
                  <View style={styles.breakdownRow}>
                    <Text style={styles.breakdownLabel}>
                      {isMr ? "डिलिव्हरी शुल्क" : "Delivery Fee"}
                    </Text>
                    <Text style={styles.breakdownValue}>
                      {deliveryFeeInr > 0 ? formatRupees(deliveryFeeInr) : "FREE"}
                    </Text>
                  </View>
                  <View style={styles.breakdownRow}>
                    <Text style={styles.breakdownLabel}>
                      {isMr ? "प्लॅटफॉर्म शुल्क" : "Platform / Handling Fee"}
                    </Text>
                    <Text style={styles.breakdownValue}>{formatRupees(platformFeeInr)}</Text>
                  </View>
                  <View style={[styles.breakdownRow, styles.breakdownTotalRow]}>
                    <Text style={styles.breakdownTotalLabel}>
                      {isMr ? "एकूण देय रक्कम" : "Final Payable Amount"}
                    </Text>
                    <Text style={styles.breakdownTotalValue}>{formatRupees(payableAmountInr)}</Text>
                  </View>
                </View>

                <View style={styles.securityNoteBox}>
                  <Text style={styles.securityNoteText}>
                    {`🔒 You will be securely redirected to ${selectedBank.name}'s official login page to complete payment via Customer ID/Password & OTP.`}
                  </Text>
                </View>
              </View>
            ) : null
          }
        />
      )}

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
                {isMr ? "UPI किंवा दुसरी बँक वापरा" : "Retry with UPI or Another Bank"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.chooseBankBtn}
              onPress={() => setStage("select_bank")}
            >
              <Text style={styles.chooseBankBtnText}>
                {isMr ? "बँक बदला" : "Select Another Bank"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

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
                : `Connecting to ${selectedBank?.name || "Bank"}...`}
            </Text>
            <Text style={styles.overlayWarning}>
              {`Connecting to ${selectedBank?.name || "your bank"}... Do not press back or close the app.`}
            </Text>
            <Text style={styles.overlayWarningMr}>
              बँकेशी जोडताना कृपया Back दाबू नका किंवा अ‍ॅप बंद करू नका.
            </Text>
          </View>
        </View>
      </Modal>

      {stage === "select_bank" && (
        <View style={styles.stickyFooter}>
          <TouchableOpacity
            activeOpacity={0.85}
            disabled={!selectedBank}
            onPress={() => void handlePayViaNetBanking()}
            style={[styles.payCtaBtn, !selectedBank && styles.payCtaBtnDisabled]}
          >
            <Text style={styles.payCtaText}>
              {selectedBank
                ? `Pay ${formatRupees(payableAmountInr)} via ${selectedBank.shortName} NetBanking`
                : isMr
                ? "पुढे जाण्यासाठी बँक निवडा"
                : "Select a Bank to Pay"}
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
  listContent: { padding: 16, paddingBottom: 120 },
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
  confirmFormCard: {
    marginTop: 14,
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: "#1B5E20",
    padding: 16,
    gap: 10,
  },
  confirmFormHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  confirmBankRow: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  confirmBankTitle: { fontSize: 14, fontWeight: "800", color: "#142815", lineHeight: 20 },
  confirmBankSub: { fontSize: 12, fontWeight: "600", color: "#4B5563", lineHeight: 18 },
  changeBankBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: "#E8F5E9",
  },
  changeBankText: { fontSize: 12, fontWeight: "800", color: "#1B5E20", lineHeight: 16 },
  formFieldLabel: { fontSize: 12, fontWeight: "700", color: "#374151", lineHeight: 18 },
  formInput: {
    borderWidth: 1,
    borderColor: "#CBE0C4",
    backgroundColor: "#F8FCF6",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontWeight: "600",
    color: "#142815",
    lineHeight: 20,
  },
  breakdownBox: {
    backgroundColor: "#F8FCF6",
    borderRadius: 14,
    padding: 12,
    gap: 6,
    borderWidth: 1,
    borderColor: "#DCE8D8",
  },
  breakdownRow: { flexDirection: "row", justifyContent: "space-between" },
  breakdownLabel: { fontSize: 12.5, fontWeight: "600", color: "#4B5563", lineHeight: 18 },
  breakdownValue: { fontSize: 12.5, fontWeight: "700", color: "#142815", lineHeight: 18 },
  breakdownTotalRow: {
    borderTopWidth: 1,
    borderTopColor: "#CBE0C4",
    paddingTop: 6,
    marginTop: 2,
  },
  breakdownTotalLabel: { fontSize: 13.5, fontWeight: "800", color: "#14532D", lineHeight: 20 },
  breakdownTotalValue: { fontSize: 14, fontWeight: "900", color: "#14532D", lineHeight: 20 },
  securityNoteBox: {
    backgroundColor: "#FFFBEB",
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: "#FDE68A",
  },
  securityNoteText: { fontSize: 12, fontWeight: "600", color: "#92400E", lineHeight: 18 },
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
  payCtaBtnDisabled: { opacity: 0.45 },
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

import React, { useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Modal,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import RazorpayCheckout from "react-native-razorpay";
import type { SupabaseClient } from "@supabase/supabase-js";

interface UpiAppChoice {
  id: "gpay" | "phonepe" | "paytm" | "bhim" | "other";
  name: string;
  shortName: string;
  schemePrefix: string;
  vpaHint: string;
}

const RN_UPI_APPS: UpiAppChoice[] = [
  { id: "gpay", name: "Google Pay", shortName: "GPay", schemePrefix: "tez://upi/pay", vpaHint: "name@oksbi" },
  { id: "phonepe", name: "PhonePe", shortName: "PhonePe", schemePrefix: "phonepe://pay", vpaHint: "mobile@ybl" },
  { id: "paytm", name: "Paytm", shortName: "Paytm", schemePrefix: "paytmmp://pay", vpaHint: "mobile@paytm" },
  { id: "bhim", name: "BHIM UPI", shortName: "BHIM", schemePrefix: "bhim://upi/pay", vpaHint: "mobile@upi" },
  { id: "other", name: "Other UPI App", shortName: "UPI", schemePrefix: "upi://pay", vpaHint: "id@bank" },
];

export interface UpiCheckoutScreenProps {
  supabase: SupabaseClient;
  shopId: string;
  shopName: string;
  payableAmountInr: number;
  razorpayKeyId: string;
  razorpayOrderId: string;
  buyerName: string;
  buyerContact: string;
  buyerEmail?: string;
  payeeVpa?: string;
  onPaymentSuccess: (res: {
    appName: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
    amountInr: number;
  }) => void;
  onBack: () => void;
}

export const UpiCheckoutScreen: React.FC<UpiCheckoutScreenProps> = ({
  shopName,
  payableAmountInr,
  razorpayKeyId,
  razorpayOrderId,
  buyerName,
  buyerContact,
  buyerEmail = "",
  payeeVpa = "mekisan.pay@okaxis",
  onPaymentSuccess,
  onBack,
}) => {
  const [selectedApp, setSelectedApp] = useState<UpiAppChoice | null>(null);
  const [vpaInput, setVpaInput] = useState("");
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRedirectUpi = async () => {
    if (!selectedApp) return;
    setProcessing(true);
    setErrorMsg(null);
    try {
      const resp = await RazorpayCheckout.open({
        name: "Me-Kisan OS",
        description: `Me-Kisan OS • ${shopName} (${selectedApp.shortName})`,
        currency: "INR",
        key: razorpayKeyId,
        amount: Math.round(payableAmountInr * 100),
        order_id: razorpayOrderId,
        prefill: {
          name: buyerName,
          contact: buyerContact.replace(/\D/g, "").slice(-10),
          email: buyerEmail,
          method: "upi",
          ...(vpaInput.trim() ? { vpa: vpaInput.trim() } : {}),
        },
        theme: { color: "#1B5E20" },
      });

      onPaymentSuccess({
        appName: selectedApp.name,
        razorpayOrderId: resp.razorpay_order_id,
        razorpayPaymentId: resp.razorpay_payment_id,
        razorpaySignature: resp.razorpay_signature,
        amountInr: payableAmountInr,
      });
    } catch (err: unknown) {
      const rzpErr = err as { description?: string; message?: string };
      setErrorMsg(rzpErr?.description || rzpErr?.message || "UPI payment failed or was cancelled.");
    } finally {
      setProcessing(false);
    }
  };

  const handleOpenNativeUpiApp = async () => {
    if (!selectedApp) return;
    const url = `${selectedApp.schemePrefix}?pa=${encodeURIComponent(
      payeeVpa
    )}&pn=${encodeURIComponent("Me-Kisan OS")}&am=${payableAmountInr.toFixed(2)}&cu=INR`;
    const supported = await Linking.canOpenURL(url).catch(() => false);
    if (supported) {
      await Linking.openURL(url);
    } else {
      setErrorMsg(`${selectedApp.name} app is not installed on this device.`);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn}>
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Me-Kisan OS • UPI</Text>
          <Text style={styles.headerSub}>Choose GPay, PhonePe, Paytm or BHIM</Text>
        </View>
        <View style={styles.amountPill}>
          <Text style={styles.amountText}>{`₹${Math.round(payableAmountInr)}`}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollBody}>
        <Text style={styles.sectionTitle}>Select UPI App</Text>
        <View style={styles.appGrid}>
          {RN_UPI_APPS.map((app) => {
            const active = selectedApp?.id === app.id;
            return (
              <TouchableOpacity
                key={app.id}
                onPress={() => {
                  setSelectedApp(app);
                  setErrorMsg(null);
                }}
                style={[styles.appCard, active && styles.appCardActive]}
              >
                <Text style={styles.appShort}>{app.shortName}</Text>
                <Text style={styles.appName}>{app.name}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {selectedApp && (
          <View style={styles.confirmCard}>
            <Text style={styles.confirmHeading}>{`Me-Kisan OS • ${selectedApp.name}`}</Text>
            <TextInput
              value={vpaInput}
              onChangeText={setVpaInput}
              placeholder={`Optional UPI ID (${selectedApp.vpaHint})`}
              style={styles.vpaInput}
              autoCapitalize="none"
            />
            <TouchableOpacity onPress={() => void handleOpenNativeUpiApp()} style={styles.intentBtn}>
              <Text style={styles.intentBtnText}>{`Open ${selectedApp.name} App Directly →`}</Text>
            </TouchableOpacity>
          </View>
        )}

        {errorMsg && (
          <View style={styles.errorBox}>
            <Text style={styles.errorTitle}>Me-Kisan OS • Payment Failed</Text>
            <Text style={styles.errorBody}>{errorMsg}</Text>
          </View>
        )}
      </ScrollView>

      <Modal visible={processing} transparent animationType="fade">
        <View style={styles.overlay}>
          <View style={styles.overlayCard}>
            <ActivityIndicator size="large" color="#1B5E20" />
            <Text style={styles.overlayTitle}>{`Me-Kisan OS • Connecting to ${selectedApp?.name || "UPI"}...`}</Text>
            <Text style={styles.overlayWarn}>Do not press back or close the app while completing payment.</Text>
          </View>
        </View>
      </Modal>

      <View style={styles.footer}>
        <TouchableOpacity
          disabled={!selectedApp || processing}
          onPress={() => void handleRedirectUpi()}
          style={[styles.payBtn, (!selectedApp || processing) && styles.payBtnDisabled]}
        >
          <Text style={styles.payBtnText}>
            {selectedApp ? `Pay ₹${Math.round(payableAmountInr)} via ${selectedApp.shortName}` : "Select a UPI App"}
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F5F7F5" },
  header: { flexDirection: "row", alignItems: "center", padding: 16, backgroundColor: "#14532D", gap: 12 },
  backBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.2)", alignItems: "center", justifyContent: "center" },
  backText: { color: "#FFF", fontSize: 18, fontWeight: "800" },
  headerTitle: { color: "#FFF", fontSize: 16, fontWeight: "800", lineHeight: 22 },
  headerSub: { color: "#DCEDC8", fontSize: 12, lineHeight: 18 },
  amountPill: { backgroundColor: "#FDD835", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  amountText: { color: "#0B2915", fontWeight: "900", fontSize: 13 },
  scrollBody: { padding: 16, paddingBottom: 100, gap: 12 },
  sectionTitle: { fontSize: 13, fontWeight: "800", color: "#1B5E20" },
  appGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  appCard: { width: "48%", backgroundColor: "#FFF", borderRadius: 14, borderWidth: 1.5, borderColor: "#DCE8D8", padding: 12 },
  appCardActive: { borderColor: "#1B5E20", backgroundColor: "#E8F5E9" },
  appShort: { fontSize: 13, fontWeight: "900", color: "#1B5E20" },
  appName: { fontSize: 12, fontWeight: "600", color: "#374151", marginTop: 2 },
  confirmCard: { backgroundColor: "#FFF", borderRadius: 16, borderWidth: 1.5, borderColor: "#1B5E20", padding: 14, gap: 10 },
  confirmHeading: { fontSize: 14, fontWeight: "800", color: "#14532D" },
  vpaInput: { borderWidth: 1, borderColor: "#CBE0C4", borderRadius: 10, padding: 10, backgroundColor: "#F8FCF6", fontSize: 13 },
  intentBtn: { borderWidth: 1, borderColor: "#1B5E20", borderRadius: 10, padding: 10, alignItems: "center", backgroundColor: "#E8F5E9" },
  intentBtnText: { fontSize: 12.5, fontWeight: "800", color: "#1B5E20" },
  errorBox: { backgroundColor: "#FEF2F2", borderRadius: 14, borderWidth: 1, borderColor: "#FCA5A5", padding: 12, gap: 4 },
  errorTitle: { fontSize: 13, fontWeight: "900", color: "#B91C1C" },
  errorBody: { fontSize: 12, fontWeight: "600", color: "#7F1D1D" },
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.65)", justifyContent: "center", padding: 24 },
  overlayCard: { backgroundColor: "#FFF", borderRadius: 20, padding: 24, alignItems: "center", gap: 10 },
  overlayTitle: { fontSize: 15, fontWeight: "800", color: "#14532D", textAlign: "center" },
  overlayWarn: { fontSize: 12, fontWeight: "600", color: "#92400E", textAlign: "center" },
  footer: { padding: 14, backgroundColor: "#FFF", borderTopWidth: 1, borderTopColor: "#DCE8D8" },
  payBtn: { backgroundColor: "#1B5E20", borderRadius: 12, paddingVertical: 14, alignItems: "center" },
  payBtnDisabled: { opacity: 0.45 },
  payBtnText: { color: "#FFF", fontSize: 15, fontWeight: "800" },
});

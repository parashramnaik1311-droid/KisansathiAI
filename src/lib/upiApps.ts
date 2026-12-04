export interface UpiAppOption {
  id: "gpay" | "phonepe" | "paytm" | "bhim" | "other";
  name: string;
  shortName: string;
  marathiName: string;
  schemePrefix: string;
  vpaHint: string;
  badgeBg: string;
  badgeText: string;
}

export const POPULAR_UPI_APPS: UpiAppOption[] = [
  {
    id: "gpay",
    name: "Google Pay",
    shortName: "GPay",
    marathiName: "गूगल पे (GPay)",
    schemePrefix: "tez://upi/pay",
    vpaHint: "name@oksbi",
    badgeBg: "bg-blue-50 dark:bg-blue-950/50",
    badgeText: "text-blue-700 dark:text-blue-200",
  },
  {
    id: "phonepe",
    name: "PhonePe",
    shortName: "PhonePe",
    marathiName: "फोनपे (PhonePe)",
    schemePrefix: "phonepe://pay",
    vpaHint: "mobile@ybl",
    badgeBg: "bg-purple-50 dark:bg-purple-950/50",
    badgeText: "text-purple-700 dark:text-purple-200",
  },
  {
    id: "paytm",
    name: "Paytm",
    shortName: "Paytm",
    marathiName: "पेटीएम (Paytm)",
    schemePrefix: "paytmmp://pay",
    vpaHint: "mobile@paytm",
    badgeBg: "bg-sky-50 dark:bg-sky-950/50",
    badgeText: "text-sky-700 dark:text-sky-200",
  },
  {
    id: "bhim",
    name: "BHIM UPI",
    shortName: "BHIM",
    marathiName: "भीम (BHIM)",
    schemePrefix: "bhim://upi/pay",
    vpaHint: "mobile@upi",
    badgeBg: "bg-orange-50 dark:bg-orange-950/50",
    badgeText: "text-orange-700 dark:text-orange-200",
  },
  {
    id: "other",
    name: "Other UPI App",
    shortName: "Other UPI",
    marathiName: "इतर UPI अ‍ॅप",
    schemePrefix: "upi://pay",
    vpaHint: "id@bank",
    badgeBg: "bg-emerald-50 dark:bg-emerald-950/50",
    badgeText: "text-emerald-800 dark:text-emerald-200",
  },
];

export function buildUpiAppDeepLink(params: {
  app: UpiAppOption;
  payeeVpa: string;
  payeeName: string;
  amountInr: number;
  note: string;
}): string {
  const query = `pa=${encodeURIComponent(params.payeeVpa)}&pn=${encodeURIComponent(
    params.payeeName
  )}&am=${Number(params.amountInr).toFixed(2)}&cu=INR&tn=${encodeURIComponent(params.note)}`;
  return `${params.app.schemePrefix}?${query}`;
}

import type { Metadata, Viewport } from "next";
import "./globals.css";
import { KisanProvider } from "@/context/KisanContext";
import MobileShell from "@/components/MobileShell";

export const metadata: Metadata = {
  title: "किसान OS | स्मार्ट शेतकरी सहाय्यक PWA",
  description:
    "मराठी शेतकऱ्यांसाठी ऑफलाइन AI पीक रोग निदान, हवामान व पाणी सल्ला, AI प्रतवारी, अवजारे बुकिंग आणि बाजारभाव अंदाज.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "किसान OS",
  },
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/icon-192.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#1B5E20",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="mr" suppressHydrationWarning>
      <body className="font-sans antialiased">
        <KisanProvider>
          <MobileShell>{children}</MobileShell>
        </KisanProvider>
      </body>
    </html>
  );
}

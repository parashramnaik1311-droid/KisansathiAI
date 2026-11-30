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
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/logo.png",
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
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(localStorage.getItem('kisan_theme')==='dark'){document.documentElement.classList.add('dark');}}catch(e){}",
          }}
        />
      </head>
      <body className="bg-[#F5FAF3] font-sans text-[#142815] antialiased dark:bg-[#060D09] dark:text-[#F1F5F2]">
        <KisanProvider>
          <MobileShell>{children}</MobileShell>
        </KisanProvider>
      </body>
    </html>
  );
}

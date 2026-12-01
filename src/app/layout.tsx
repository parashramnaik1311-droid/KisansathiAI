import type { Metadata, Viewport } from "next";
import "./globals.css";
import { KisanProvider } from "@/context/KisanContext";
import MobileShell from "@/components/MobileShell";

export const metadata: Metadata = {
  metadataBase: new URL("https://kisansathiai-ten.vercel.app"),
  title: "MeKisan OS | स्मार्ट शेतकरी सहाय्यक PWA",
  description:
    "मराठी शेतकऱ्यांसाठी ऑफलाइन AI पीक रोग निदान, हवामान व पाणी सल्ला, AI प्रतवारी, अवजारे बुकिंग आणि बाजारभाव अंदाज.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "MeKisan OS",
  },
  icons: {
    icon: [
      { url: "/brand/icon-192-v3.png", sizes: "192x192", type: "image/png" },
      { url: "/brand/icon-512-v3.png", sizes: "512x512", type: "image/png" },
      { url: "/favicon.ico", sizes: "48x48", type: "image/x-icon" },
    ],
    shortcut: "/favicon.ico",
    apple: "/brand/apple-touch-icon-v3.png",
  },
  openGraph: {
    title: "MeKisan OS | स्मार्ट शेतकरी सहाय्यक AI",
    description:
      "AI पीक रोग निदान, हवामान सल्ला, मंडी भाव, AI प्रतवारी आणि शेती सेवा बुकिंग.",
    url: "https://kisansathiai-ten.vercel.app",
    siteName: "MeKisan OS",
    type: "website",
    images: [
      {
        url: "/brand/og-mekisan-os-v4.png",
        width: 1200,
        height: 630,
        alt: "MeKisan OS Logo",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "MeKisan OS | स्मार्ट शेतकरी सहाय्यक AI",
    description:
      "AI पीक रोग निदान, हवामान सल्ला, मंडी भाव आणि शेती सेवा बुकिंग.",
    images: ["/brand/og-mekisan-os-v4.png"],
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

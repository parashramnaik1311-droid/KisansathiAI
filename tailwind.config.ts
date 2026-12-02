import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        kisan: {
          dark: "#1B5E20",
          primary: "#2E7D32",
          lime: "#8BC34A",
          soft: "#A5D6A7",
          bg: "#FFFFFF",
          card: "#F5F7F5",
          nightBg: "#0B120E",
          nightCard: "#16221B",
          nightBorder: "#26382E",
          nightText: "#F1F5F2",
        },
      },
      fontFamily: {
        sans: [
          "-apple-system",
          "BlinkMacSystemFont",
          '"SF Pro Text"',
          '"SF Pro Display"',
          '"Kohinoor Devanagari"',
          '"Noto Sans Devanagari"',
          '"Devanagari Sangam MN"',
          "Mangal",
          "system-ui",
          "sans-serif",
        ],
      },
      fontSize: {
        // Strict iOS + Devanagari Typography Hierarchy (scalable rem / clamp)
        "ios-h1": [
          "clamp(1.5rem, 1.38rem + 0.65vw, 1.75rem)",
          { lineHeight: "1.3", fontWeight: "700" },
        ],
        "ios-h2": [
          "clamp(1.125rem, 1.08rem + 0.3vw, 1.25rem)",
          { lineHeight: "1.35", fontWeight: "600" },
        ],
        "ios-h3": ["1rem", { lineHeight: "1.4", fontWeight: "600" }],
        "ios-body": [
          "clamp(0.9375rem, 0.92rem + 0.12vw, 1rem)",
          { lineHeight: "1.55", fontWeight: "400" },
        ],
        "ios-btn": [
          "clamp(0.9375rem, 0.92rem + 0.12vw, 1rem)",
          { lineHeight: "1.2", fontWeight: "600" },
        ],
        "ios-caption": ["0.75rem", { lineHeight: "1.4", fontWeight: "400" }],
        "ios-badge": ["0.6875rem", { lineHeight: "1.2", fontWeight: "500" }],
      },
      boxShadow: {
        nav: "0 -4px 20px rgba(27, 94, 32, 0.28)",
        card: "0 4px 16px rgba(27, 94, 32, 0.08)",
      },
    },
  },
  plugins: [],
};

export default config;

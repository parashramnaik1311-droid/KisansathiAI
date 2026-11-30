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
          "Kohinoor Devanagari",
          "Noto Sans Devanagari",
          "Devanagari Sangam MN",
          "Mangal",
          "system-ui",
          "-apple-system",
          "sans-serif",
        ],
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

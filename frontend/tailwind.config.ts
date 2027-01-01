import type { Config } from "tailwindcss";

// Değerlerin kaynağı kökteki DESIGN.md; burada yalnız Tailwind adlarına bağlanır.
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  future: { hoverOnlyWhenSupported: true },
  theme: {
    colors: {
      transparent: "transparent",
      current: "currentColor",
      white: "#FFFFFF",
      ink: "#F1F3EE",
      muted: "#AAB4B3",
      surface: "#12171A",
      tint: "#1C2327",
      rule: "#2A3338",
      ground: "#0C1012",
      sea: "#FFB547",
      deep: "#D5DAD3",
      night: "#06090B",
      mark: { DEFAULT: "#FF8F7A", bright: "#F0532C" },
      sand: "#FFD257",
      error: "#FF9A85",
    },
    borderRadius: { none: "0", leaf: "4px", sm: "10px", md: "14px", lg: "18px", xl: "26px", full: "999px" },
    screens: { sm: "640px", md: "768px", lg: "1024px", xl: "1280px", "2xl": "1536px" },
    boxShadow: {
      float: "0 1px 2px rgb(0 0 0 / 0.4), 0 16px 40px -12px rgb(0 0 0 / 0.6)",
      pill: "0 2px 8px rgb(0 0 0 / 0.45)",
      none: "none",
    },
    extend: {
      fontFamily: {
        sans: ["var(--font-text)", "system-ui", "sans-serif"],
        display: ["var(--font-text)", "system-ui", "sans-serif"],
      },
      fontSize: {
        xs: ["0.8125rem", { lineHeight: "1.4" }],
        sm: ["0.875rem", { lineHeight: "1.45" }],
        base: ["1rem", { lineHeight: "1.55" }],
        lg: ["1.125rem", { lineHeight: "1.5" }],
      },
      zIndex: { sticky: "20", dock: "30", popover: "40" },
      transitionTimingFunction: { out: "cubic-bezier(0.23, 1, 0.32, 1)", drawer: "cubic-bezier(0.32, 0.72, 0, 1)" },
      transitionDuration: { DEFAULT: "160ms" },
      maxWidth: { page: "88rem" },
    },
  },
  plugins: [],
};

export default config;

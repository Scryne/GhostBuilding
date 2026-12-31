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
      ink: "#0B3440",
      muted: "#45656E",
      surface: "#F5FBFA",
      tint: "#E3F1EF",
      rule: "#C5DCDA",
      ground: "#DCEBE7",
      sea: "#0F6F83",
      deep: "#0A3F4E",
      mark: { DEFAULT: "#C8320E", bright: "#F0532C" },
      sand: "#E9B54A",
      error: "#8F2A12",
    },
    borderRadius: { none: "0", leaf: "4px", sm: "10px", md: "14px", lg: "18px", xl: "26px", full: "999px" },
    screens: { sm: "640px", md: "768px", lg: "1024px", xl: "1280px", "2xl": "1536px" },
    boxShadow: {
      float: "0 1px 2px rgb(11 52 64 / 0.08), 0 16px 40px -12px rgb(11 52 64 / 0.32)",
      pill: "0 2px 8px rgb(11 52 64 / 0.28)",
      none: "none",
    },
    extend: {
      fontFamily: {
        sans: ["var(--font-text)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "var(--font-text)", "system-ui", "sans-serif"],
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

import type { Config } from "tailwindcss";

// Değerlerin kaynağı kökteki DESIGN.md; burada yalnız Tailwind adlarına bağlanır.
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    colors: {
      transparent: "transparent",
      current: "currentColor",
      white: "#FFFFFF",
      background: "#E9ECEE",
      surface: "#F6F7F8",
      raised: "#FFFFFF",
      ink: { DEFAULT: "#12171A", soft: "#2C353B" },
      muted: "#4F5A62",
      rule: { DEFAULT: "#C6CDD2", strong: "#6E7A83" },
      mark: { DEFAULT: "#B0105F", light: "#FF5CAB" },
      error: { DEFAULT: "#9A2A12", soft: "#F7E6E1" },
    },
    borderRadius: { none: "0", DEFAULT: "2px" },
    screens: { sm: "640px", md: "768px", lg: "1024px", xl: "1280px", "2xl": "1536px" },
    extend: {
      fontFamily: {
        sans: ["var(--font-archivo)", "system-ui", "sans-serif"],
        mono: ["var(--font-plex-mono)", "ui-monospace", "monospace"],
      },
      fontSize: {
        xs: ["0.8125rem", { lineHeight: "1.45" }],
        sm: ["0.875rem", { lineHeight: "1.5" }],
        base: ["0.9375rem", { lineHeight: "1.55" }],
        lg: ["1.125rem", { lineHeight: "1.4" }],
        title: ["1.375rem", { lineHeight: "1.2", letterSpacing: "-0.012em" }],
      },
      zIndex: { sticky: "20", dock: "30", popover: "40" },
      transitionDuration: { DEFAULT: "140ms" },
    },
  },
  plugins: [],
};

export default config;

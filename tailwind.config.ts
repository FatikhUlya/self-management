import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";

/** A color token as rgb(var(--name) / alpha). */
const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "Roboto", "sans-serif"],
        /* Outfit: page titles and large numbers only. */
        display: ["var(--font-display)", "var(--font-sans)", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      fontSize: {
        caption: ["12px", { lineHeight: "16px" }],
        "title-sm": ["16px", { lineHeight: "24px", fontWeight: "500" }],
        title: ["20px", { lineHeight: "28px", fontWeight: "500", letterSpacing: "-0.01em" }],
        h1: ["28px", { lineHeight: "34px", fontWeight: "400", letterSpacing: "-0.02em" }],
        "h1-lg": ["36px", { lineHeight: "42px", fontWeight: "400", letterSpacing: "-0.025em" }],
        figure: ["36px", { lineHeight: "40px", fontWeight: "300", letterSpacing: "-0.02em" }],
        display: ["44px", { lineHeight: "48px", fontWeight: "400", letterSpacing: "-0.03em" }],
        /* The one big number of a hero card (font-display). */
        hero: ["64px", { lineHeight: "1", fontWeight: "300", letterSpacing: "-0.04em" }],
      },
      maxWidth: {
        prose: "65ch",
        content: "var(--content-max)",
      },
      colors: {
        /* ── Design tokens (src/styles/tokens.css) ── */
        canvas: token("bg"),
        surface: { DEFAULT: token("surface"), 2: token("surface-2") },
        border: { DEFAULT: token("border"), strong: token("border-strong") },
        fg: { DEFAULT: token("fg"), muted: token("fg-muted"), subtle: token("fg-subtle") },
        primary: {
          DEFAULT: token("primary"),
          fg: token("primary-fg"),
          soft: token("primary-soft"),
          text: token("primary-text"),
        },
        accent: { DEFAULT: token("accent"), fg: token("accent-fg"), light: token("accent-light"), edge: token("accent-edge") },
        ink: { DEFAULT: token("ink"), fg: token("ink-fg"), muted: token("ink-muted") },
        success: { DEFAULT: token("success"), soft: token("success-soft") },
        warning: { DEFAULT: token("warning"), soft: token("warning-soft") },
        danger: { DEFAULT: token("danger"), soft: token("danger-soft"), fg: token("primary-fg") },
        chart: { 1: token("chart-1"), 2: token("chart-2"), 3: token("chart-3"), 4: token("chart-4"), 5: token("chart-5") },
      },
      borderRadius: {
        sm: "8px",
        md: "12px",
        lg: "18px",
        xl: "24px",
      },
      boxShadow: {
        sm: "var(--shadow-sm)",
        md: "var(--shadow-md)",
        lg: "var(--shadow-lg)",
      },
      transitionDuration: {
        fast: "120ms",
        base: "200ms",
        slow: "300ms",
      },
      transitionTimingFunction: {
        standard: "cubic-bezier(0.2, 0, 0, 1)",
      },
      zIndex: {
        sticky: "20",
        nav: "30",
        fab: "40",
        overlay: "50",
        toast: "60",
      },
      keyframes: {
        "fade-in": {
          from: { opacity: "0", transform: "translateY(4px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        "fade-in": "fade-in 0.3s ease-out",
      },
    },
  },
  plugins: [
    require("@tailwindcss/typography"),
    require("tailwindcss-animate"),
    // coarse: touch screens, where targets must be at least 44px
    plugin(({ addVariant }) => {
      addVariant("coarse", "@media (pointer: coarse)");
      // short, tiny: low laptop windows, where the sidebar packs closer (never on touch)
      addVariant("short", "@media (max-height: 800px) and (pointer: fine)");
      addVariant("tiny", "@media (max-height: 680px) and (pointer: fine)");
    }),
  ],
};
export default config;

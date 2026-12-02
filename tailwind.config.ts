import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";

type Ramp = Record<string, string>;

// LEGACY ramps: old pages still use raw Tailwind color classes (text-teal-600 …).
// They are aliased onto these until each page is rebuilt on the tokens below.
const GRAY: Ramp = {
  50: "#f8f9fb", 100: "#f1f3f6", 200: "#e4e7ec", 300: "#d0d5dd", 400: "#98a2b3",
  500: "#667085", 600: "#475467", 700: "#344054", 800: "#1d2939", 900: "#101828", 950: "#0c111d",
};
const BLUE: Ramp = {
  50: "#eef5ff", 100: "#dcebff", 200: "#b8d6ff", 300: "#8cbeff", 400: "#5ca0ff",
  500: "#2f83ff", 600: "#0a66e8", 700: "#0852bd", 800: "#0b4396", 900: "#0f3874", 950: "#0b2349",
};
const GREEN: Ramp = {
  50: "#ecfdf3", 100: "#d1fadf", 200: "#a6f4c5", 300: "#6ce9a6", 400: "#32d583",
  500: "#12b76a", 600: "#039855", 700: "#027a48", 800: "#05603a", 900: "#054f31", 950: "#022c1b",
};
const RED: Ramp = {
  50: "#fef3f2", 100: "#fee4e2", 200: "#fecdca", 300: "#fda29b", 400: "#f97066",
  500: "#f04438", 600: "#d92d20", 700: "#b42318", 800: "#912018", 900: "#7a271a", 950: "#451510",
};
const AMBER: Ramp = {
  50: "#fffaeb", 100: "#fef0c7", 200: "#fedf89", 300: "#fec84b", 400: "#fdb022",
  500: "#f79009", 600: "#dc6803", 700: "#b54708", 800: "#93370d", 900: "#7a2e0e", 950: "#431a06",
};

/** A color token as rgb(var(--name) / alpha). */
const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const alias = (ramp: Ramp, names: string[]) =>
  Object.fromEntries(names.map(n => [n, ramp]));
const grayFamilies = () => alias(GRAY, ["zinc", "slate", "gray", "neutral", "stone"]);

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
        sans: ["var(--font-sans)", "Inter", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "Roboto", "sans-serif"],
        /* legacy names, same family; removed with the old pages */
        display: ["var(--font-sans)", "Inter", "system-ui", "sans-serif"],
        heading: ["var(--font-sans)", "Inter", "system-ui", "sans-serif"],
        mono: ["var(--font-sans)", "Inter", "ui-monospace", "monospace"],
      },
      fontSize: {
        caption: ["12px", { lineHeight: "16px" }],
        "title-sm": ["16px", { lineHeight: "24px", fontWeight: "600" }],
        title: ["20px", { lineHeight: "28px", fontWeight: "600" }],
        h1: ["24px", { lineHeight: "32px", fontWeight: "600" }],
        "h1-lg": ["28px", { lineHeight: "36px", fontWeight: "600" }],
        figure: ["32px", { lineHeight: "40px", fontWeight: "600" }],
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
        fg: { DEFAULT: token("fg"), muted: token("fg-muted") },
        primary: {
          DEFAULT: token("primary"),
          fg: token("primary-fg"),
          soft: token("primary-soft"),
          text: token("primary-text"),
          foreground: token("primary-fg"),
        },
        success: { DEFAULT: token("success"), soft: token("success-soft"), foreground: token("primary-fg") },
        warning: { DEFAULT: token("warning"), soft: token("warning-soft"), foreground: token("primary-fg") },
        danger: { DEFAULT: token("danger"), soft: token("danger-soft"), fg: token("primary-fg") },
        chart: { 1: token("chart-1"), 2: token("chart-2"), 3: token("chart-3"), 4: token("chart-4"), 5: token("chart-5") },

        /* ── LEGACY: old names used by pages not yet rebuilt. Removed in the cleanup step. ── */
        ...grayFamilies(),
        ...alias(BLUE, ["indigo", "violet", "purple", "fuchsia", "blue", "sky", "cyan"]),
        ...alias(GREEN, ["emerald", "green", "teal", "lime"]),
        ...alias(RED, ["rose", "red", "pink"]),
        ...alias(AMBER, ["amber", "yellow", "orange"]),
        ink: { ...BLUE, DEFAULT: token("ink"), foreground: token("ink-foreground") },
        moss: GREEN,
        brick: RED,
        ochre: AMBER,
        input: token("input"),
        ring: token("ring"),
        background: token("background"),
        foreground: token("foreground"),
        secondary: { DEFAULT: token("secondary"), foreground: token("secondary-foreground") },
        destructive: { DEFAULT: token("destructive"), foreground: token("destructive-foreground") },
        muted: { DEFAULT: token("muted"), foreground: token("muted-foreground") },
        accent: { DEFAULT: token("accent"), foreground: token("accent-foreground") },
        popover: { DEFAULT: token("popover"), foreground: token("popover-foreground") },
        card: { DEFAULT: token("card"), foreground: token("card-foreground") },
        info: { DEFAULT: token("info"), foreground: token("info-foreground") },
        brand: { DEFAULT: token("primary"), deep: token("primary"), soft: token("primary-soft") },
        duo: {
          white: token("surface"), snow: token("surface-2"), eel: token("fg"), "eel-light": token("fg"),
          slug: token("fg-muted"), swan: token("border"), green: token("primary"), "green-hover": token("primary"),
          "green-dark": token("primary"), bee: token("warning"), fox: token("warning"), cardinal: token("danger"),
          macaw: token("primary"), regalia: token("primary"), basil: token("primary"),
        },
        life: {
          bg: token("bg"), panel: token("surface"), "panel-hover": token("surface-2"), "panel-active": token("surface-2"),
          line: token("border"), "line-strong": token("border-strong"), text: token("fg"), muted: token("fg-muted"),
          teal: { DEFAULT: token("success"), soft: token("success-soft"), glow: token("success-soft") },
          indigo: { DEFAULT: token("primary"), soft: token("primary-soft"), glow: token("primary-soft") },
          amber: { DEFAULT: token("warning"), soft: token("warning-soft"), glow: token("warning-soft") },
          rose: { DEFAULT: token("danger"), soft: token("danger-soft"), glow: token("danger-soft") },
          green: { DEFAULT: token("success"), soft: token("success-soft"), glow: token("success-soft") },
        },
      },
      borderRadius: {
        sm: "6px",
        md: "10px",
        lg: "14px",
        xl: "20px",
        /* legacy */
        "2xl": "20px",
        "3xl": "20px",
      },
      boxShadow: {
        sm: "var(--shadow-sm)",
        md: "var(--shadow-md)",
        lg: "var(--shadow-lg)",
        /* legacy */
        card: "var(--shadow-sm)",
        float: "var(--shadow-md)",
        sheet: "var(--shadow-lg)",
        glass: "var(--shadow-sm)",
        "glass-hover": "var(--shadow-md)",
        subtle: "var(--shadow-sm)",
        xs: "var(--shadow-sm)",
        "2xs": "var(--shadow-sm)",
        xl: "var(--shadow-md)",
        "2xl": "var(--shadow-lg)",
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
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        "fade-in": {
          from: { opacity: "0", transform: "translateY(4px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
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
    }),
  ],
};
export default config;

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: [
    "./index.html",
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: "var(--bg)",
        surface: "var(--surface)",
        headerBg: "var(--header-bg)",
        heroBg: "var(--hero-bg)",
        bgSecondary: "var(--bg-secondary)",
        footerBg: "var(--footer-bg)",
        border: "var(--border)",

        // Layered Surfaces
        sidebar: "var(--bg-sidebar)",
        card: "var(--bg-card)",
        elevated: "var(--bg-elevated)",
        hover: "var(--bg-hover)",
        modal: "var(--bg-modal)",
        tableHeader: "var(--bg-table-header)",
        input: "var(--bg-input)",

        primary: "var(--primary)",
        primaryHover: "var(--primary-hover)",
        ctaText: "var(--cta-text)",
        gold: "var(--gold)",
        goldSoft: "var(--gold-soft)",
        success: "var(--success)",
        danger: "var(--danger)",
        warning: "var(--warning)",
        info: "var(--info)",
        textPrimary: "var(--text-primary)",
        textSecondary: "var(--text-secondary)",
      },
      fontFamily: {
        sans: ["Plus Jakarta Sans", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["Cormorant Garamond", "Georgia", "serif"],
      },
      borderRadius: {
        xl: "12px",
      },
      boxShadow: {
        sm: "0 1px 3px rgba(16, 36, 58, 0.05)",
        DEFAULT: "0 6px 20px rgba(16, 36, 58, 0.07)",
        md: "0 12px 32px -8px rgba(16, 36, 58, 0.10)",
        lg: "0 20px 48px -12px rgba(16, 36, 58, 0.14)",
      },
      keyframes: {
        wave: {
          "0%": { transform: "rotate(0.0deg)" },
          "10%": { transform: "rotate(14.0deg)" },
          "20%": { transform: "rotate(-8.0deg)" },
          "30%": { transform: "rotate(14.0deg)" },
          "40%": { transform: "rotate(-4.0deg)" },
          "50%": { transform: "rotate(10.0deg)" },
          "60%": { transform: "rotate(0.0deg)" },
          "100%": { transform: "rotate(0.0deg)" },
        },
      },
      animation: {
        wave: "wave 2s infinite",
      },
    },
  },
  plugins: [],
};

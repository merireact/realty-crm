/** @type {import('tailwindcss').Config} */
export default {
  content: ["./src/renderer/index.html", "./src/renderer/src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "var(--bg)",
        sidebar: "var(--sidebar)",
        card: "var(--card)",
        ink: "var(--ink)",
        muted: "var(--muted)",
        line: "var(--line)",
        accent: "var(--accent)",
        "accent-strong": "var(--accent-strong)",
        soft: "var(--soft)",
        danger: "var(--danger)",
        ok: "var(--ok)",
        warn: "var(--warn)",
      },
      boxShadow: {
        card: "0 1px 2px rgba(60, 40, 50, 0.04), 0 8px 24px rgba(60, 40, 50, 0.04)",
      },
      fontFamily: {
        sans: ['"Avenir Next"', "Manrope", "Segoe UI", "sans-serif"],
      },
    },
  },
  plugins: [],
};

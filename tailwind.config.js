/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      keyframes: {
        progress: {
          "0%": { transform: "translateX(-100%)" },
          "100%": { transform: "translateX(250%)" },
        },
        fadeIn: {
          "0%": { opacity: "0", transform: "translateY(6px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        progress: "progress 1.6s ease-in-out infinite",
        fadeIn: "fadeIn 0.25s ease-out",
      },
      colors: {
        forge: {
          bg: "#111318",
          surface: "#111318",
          low: "#1a1c20",
          container: "#1e2024",
          high: "#282a2e",
          highest: "#333539",
          outline: "#849495",
          outlineVariant: "#3a494b",
          primary: "#e1fdff",
          primaryFixed: "#74f5ff",
          primaryFixedDim: "#00dbe7",
          primaryContainer: "#00f2ff",
          onPrimaryContainer: "#006a71",
          secondary: "#98d0db",
          secondaryContainer: "#10505b",
          error: "#ffb4ab",
          errorContainer: "#93000a",
          onSurface: "#e2e2e8",
          onSurfaceVariant: "#b9cacb",
        },
        frost: {
          50: "#eaf6ff",
          100: "#cbe6ff",
          200: "#9ccdff",
          300: "#6bb1ff",
          400: "#3a92ff",
          500: "#1f74e6",
          600: "#155bb8",
          700: "#0f438a",
          800: "#0a2f63",
          900: "#061d40",
        },
      },
      fontFamily: {
        display: ["AnyBody", "system-ui", "sans-serif"],
        body: ["'Space Mono'", "system-ui", "sans-serif"],
        label: ["'JetBrains Mono'", "monospace"],
      },
    },
  },
  plugins: [],
};

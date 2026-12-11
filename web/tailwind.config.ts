import type { Config } from "tailwindcss";

// Colours come from the wu.lens logo: two olives on warm paper.
export default {
  content: ["./app/**/*.tsx", "./components/**/*.tsx", "./lib/format.ts"],
  theme: {
    extend: {
      colors: {
        ink: "#23271a", brand: "#4e5833", deep: "#2f361f", sage: "#989c89", mint: "#e6e8d8", paper: "#f4f2ea",
        surface: "#fffdf8", amber: "#f7e4b3", amberInk: "#6b4704", danger: "#a2392b",
      },
      fontFamily: {
        sans: ["var(--font-body)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "Georgia", "serif"],
      },
    },
  },
  plugins: [],
} satisfies Config;

import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        surface: "#FBF8F5",
        border: "#E6E1DA",
        "text-primary": "#211C17",
        "text-secondary": "#6B6259",
        accent: "#E07A3F",
        "accent-dark": "#B85E2A",
        balance: {
          good: "#2E7D32",
          warn: "#F9A825",
          over: "#C62828",
        },
      },
      fontFamily: {
        sans: [
          "Noto Sans JP",
          "Hiragino Sans",
          "-apple-system",
          "BlinkMacSystemFont",
          "sans-serif",
        ],
      },
    },
  },
  plugins: [],
};

export default config;

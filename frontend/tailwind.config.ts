import type { Config } from "tailwindcss";

export default {
  darkMode: ["class"],
  content: ["./pages/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        success: {
          DEFAULT: "hsl(var(--success))",
          foreground: "hsl(var(--success-foreground))",
        },
        warning: {
          DEFAULT: "var(--warning)",
          foreground: "hsl(var(--warning-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        // --- iOS design system (styles/tokens.css) ---
        bg: "var(--bg)",
        "bg-grouped": "var(--bg-grouped)",
        surface: { DEFAULT: "var(--surface)", 2: "var(--surface-2)", 3: "var(--surface-3)" },
        label: { DEFAULT: "var(--label)", 2: "var(--label-2)", 3: "var(--label-3)", 4: "var(--label-4)" },
        separator: "var(--separator)",
        fill: { DEFAULT: "var(--fill)", 2: "var(--fill-2)", 3: "var(--fill-3)" },
        accent: { DEFAULT: "var(--accent)", soft: "var(--accent-soft)" },
        positive: "var(--positive)",
        negative: "var(--negative)",
        glass: "var(--glass-bg)",
        cat: {
          red: "var(--c-red)", orange: "var(--c-orange)", yellow: "var(--c-yellow)", green: "var(--c-green)", mint: "var(--c-mint)",
          teal: "var(--c-teal)", cyan: "var(--c-cyan)", blue: "var(--c-blue)", indigo: "var(--c-indigo)", purple: "var(--c-purple)",
          pink: "var(--c-pink)", brown: "var(--c-brown)", gray: "var(--c-gray)",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        chart: {
          "1": "hsl(var(--chart-1))",
          "2": "hsl(var(--chart-2))",
          "3": "hsl(var(--chart-3))",
          "4": "hsl(var(--chart-4))",
          "5": "hsl(var(--chart-5))",
        },
      },
      transitionTimingFunction: { spring: "var(--ease-spring)", out: "var(--ease-out)" },
      backdropBlur: {
        xs: '2px',
      },
      borderRadius: {
        xs: "var(--r-xs)", ios: "var(--r-md)", card: "var(--r-lg)", sheet: "var(--r-sheet)",
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      keyframes: {
        "accordion-down": {
          from: {
            height: "0",
          },
          to: {
            height: "var(--radix-accordion-content-height)",
          },
        },
        "accordion-up": {
          from: {
            height: "var(--radix-accordion-content-height)",
          },
          to: {
            height: "0",
          },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
} satisfies Config;

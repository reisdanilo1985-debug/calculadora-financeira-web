/** @type {import('tailwindcss').Config} */

/** Paleta restrita (instrumento de precisão): os matizes do Tailwind usados no código apontam para os
 *  tokens do tema — âmbar = sinal; verde/vermelho = semântica (alta/queda, erro); azul-frio = referência. */
const todosOsTons = (cor) =>
  Object.fromEntries([50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((n) => [n, cor]));
const AMBAR = "hsl(var(--primary) / <alpha-value>)";
const VERDE = "hsl(var(--up) / <alpha-value>)";
const VERMELHO = "hsl(var(--erro) / <alpha-value>)";
const FRIO = "hsl(var(--ref) / <alpha-value>)";

export default {
  darkMode: ["class"],
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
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
        amber: todosOsTons(AMBAR), yellow: todosOsTons(AMBAR), orange: todosOsTons(AMBAR),
        emerald: todosOsTons(VERDE), green: todosOsTons(VERDE), teal: todosOsTons(VERDE),
        red: todosOsTons(VERMELHO), rose: todosOsTons(VERMELHO), pink: todosOsTons(VERMELHO),
        blue: todosOsTons(FRIO), cyan: todosOsTons(FRIO), sky: todosOsTons(FRIO),
        violet: todosOsTons(FRIO), purple: todosOsTons(FRIO), indigo: todosOsTons(FRIO),
        up: "hsl(var(--up) / <alpha-value>)",
        ref: "hsl(var(--ref) / <alpha-value>)",
        "border-strong": "hsl(var(--border-strong) / <alpha-value>)",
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
        erro: {
          DEFAULT: "hsl(var(--erro))",
          borda: "hsl(var(--erro-borda))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        projected: {
          DEFAULT: "hsl(var(--projected))",
          foreground: "hsl(var(--projected-foreground))",
        },
      },
      // raio ~2 px em tudo (rounded-full segue circular: pontos, spinners)
      borderRadius: {
        sm: "var(--radius)", DEFAULT: "var(--radius)", md: "var(--radius)", lg: "var(--radius)",
        xl: "var(--radius)", "2xl": "var(--radius)", "3xl": "var(--radius)",
      },
      boxShadow: {
        // sem sombras difusas: tudo vira linha de 1 px
        sm: "none", DEFAULT: "none", md: "none", lg: "none", xl: "none", "2xl": "none",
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
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "fade-in": "fade-in 0.3s ease-out",
      },
      fontFamily: {
        display: ["Inter", "system-ui", "sans-serif"],
        sans: ["Inter", "system-ui", "sans-serif"],
        mono: ["IBM Plex Mono", "ui-monospace", "SF Mono", "Menlo", "Consolas", "monospace"],
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
}

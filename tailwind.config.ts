import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      // Calibração única de peso (leveza R2): títulos firmes, texto em peso regular/médio.
      fontWeight: { semibold: '500', bold: '500', extrabold: '600', black: '600' },
      // Bordas discretas; a profundidade vem da superfície.
      borderColor: { zinc: { 700: '#2e2e33', 800: '#1f1f23' } },
      fontFamily: {
        heading: ['var(--font-poppins)', 'sans-serif'],
        body: ['var(--font-inter)', 'sans-serif'],
      },
      colors: {
        // Identidade comercial do Keeta (mesmo amarelo do Site). Plataforma não se confunde com modalidade ou estado.
        keeta: { DEFAULT: '#ffd100', soft: '#ffe566' },
        // Contraste AA (>= 4,5:1) para texto secundário sobre as superfícies escuras do ONE (#0C1012/#191E20/#242B2E).
        // O app é somente escuro; 500 e 600 não podem ficar abaixo disso quando usados como texto.
        zinc: {
          500: '#8b8b95',
          600: '#85858f',
        },
        emerald: {
          DEFAULT: '#10b981',
          50: '#ecfdf5',
          100: '#d1fae5',
          400: '#34d399',
          500: '#10b981',
          600: '#059669',
          700: '#047857',
        },
        amber: {
          DEFAULT: '#f59e0b',
          400: '#fbbf24',
          500: '#f59e0b',
          600: '#d97706',
        },
      },
      keyframes: {
        'pulse-sync': {
          '0%, 100%': { opacity: '1', transform: 'scale(1)' },
          '50%': { opacity: '0.6', transform: 'scale(1.15)' },
        },
      },
      animation: {
        'pulse-sync': 'pulse-sync 2s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};

export default config;

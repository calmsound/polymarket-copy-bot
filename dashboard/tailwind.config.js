/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        polymarket: {
          bg: '#0a0a0a',
          card: '#141414',
          border: '#1f1f1f',
          green: '#00c853',
          gold: '#ffd700',
          red: '#ff1744',
          text: '#e0e0e0',
          muted: '#6b7280',
        },
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}

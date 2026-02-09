/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./**/*.{ts,tsx}",
    "!./node_modules/**",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['DM Sans', 'sans-serif'],
        heading: ['Archivo', 'sans-serif'],
      },
      colors: {
        studio: {
          bg: '#111111',
          surface: '#1a1a1a',
          charcoal: '#ffffff',
          gray: '#9ca3af',
          accent: '#554fce',
          'accent-hover': '#195cc9',
          purple: '#873cbd',
          blue: '#195cc9',
        }
      }
    }
  },
  plugins: [],
}

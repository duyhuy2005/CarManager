/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: { sans: ['"Work Sans"', 'system-ui', 'sans-serif'] },
      colors: {
        brand: Object.fromEntries([50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((k) => [k, `rgb(var(--brand-${k}) / <alpha-value>)`])),
        mioto: {
          green: '#00a550',
          greenHover: '#008c44',
          greenLight: '#e8f7ee',
          dark: '#141414',
          gray: '#767676',
          bg: '#f6f6f6',
          border: '#e0e0e0',
        }
      }
    },
  },
  plugins: [],
}

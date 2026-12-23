/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: { ink: '#050505', panel: '#111111', accent: '#FF7900', muted: '#BDBDBD' },
      boxShadow: { orange: '0 0 30px rgba(255,121,0,.18)' },
    },
  },
  plugins: [],
}

/** @type {import('tailwindcss').Config} */
export default {
  // Class-based dark mode so an explicit toggle (a `.dark` class on <html>) drives
  // theming instead of only following the OS `prefers-color-scheme`.
  darkMode: 'class',
  content: ['./src/renderer/index.html', './src/renderer/src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {}
  },
  plugins: []
}

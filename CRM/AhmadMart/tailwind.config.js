/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        panel: '#111827',
        accent: '#f59e0b',
        success: '#22c55e',
        danger: '#ef4444',
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(245, 158, 11, 0.35), 0 12px 32px rgba(15, 23, 42, 0.4)',
      },
      fontFamily: {
        sans: ['Segoe UI', 'Tahoma', 'Geneva', 'Verdana', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
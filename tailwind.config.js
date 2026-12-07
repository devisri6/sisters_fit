/** @type {import('tailwindcss').Config} */
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      colors: {
        bg: v('bg'),
        card: v('card'),
        ink: v('ink'),
        muted: v('muted'),
        line: v('line'),
        soft: v('soft'),
        brand: v('brand'),
        'brand-soft': v('brand-soft'),
        water: v('water'),
        'water-soft': v('water-soft'),
        move: v('move'),
        'move-soft': v('move-soft'),
        leaf: v('leaf'),
        'leaf-soft': v('leaf-soft'),
        sun: v('sun'),
        'sun-soft': v('sun-soft'),
      },
      boxShadow: {
        card: '0 1px 2px rgb(0 0 0 / 0.04), 0 4px 16px rgb(0 0 0 / 0.04)',
      },
    },
  },
  plugins: [],
}

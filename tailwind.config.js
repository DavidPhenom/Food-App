/** Design tokens from the FoodVerse prototype, exposed to Tailwind.
 *  Colours point at the CSS variables set on `.phone`, so utilities like
 *  `bg-surface text-ink` follow light and dark mode automatically.
 *  Preflight is off because app.css carries its own reset. */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  corePlugins: { preflight: false },
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)', surface: 'var(--surface)', surface2: 'var(--surface2)',
        ink: 'var(--ink)', ink2: 'var(--ink2)', ink3: 'var(--ink3)',
        brand: 'var(--brand)', brand2: 'var(--brand2)', leaf: 'var(--leaf)',
        spice: 'var(--spice)', gold: 'var(--gold)', ok: 'var(--ok)', danger: 'var(--danger)',
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'system-ui', 'sans-serif'],
        sans: ['Figtree', 'system-ui', 'sans-serif'],
      },
      borderRadius: { card: '20px', btn: '17px', sheet: '30px' },
      boxShadow: { e1: 'var(--e1)', e2: 'var(--e2)', e3: 'var(--e3)' },
    },
  },
};

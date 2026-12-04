import type { Config } from 'tailwindcss';

// Design tokens live as CSS variables in globals.css (light + dark); Tailwind maps them to names.
const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  darkMode: 'class',
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // Ultrawide and 1440p monitors. globals.css also enlarges the text from this width on.
      screens: { uw: '2200px' },
      fontFamily: {
        sans: ['var(--font-sans)'],
        display: ['var(--font-display)'],
      },
      colors: {
        canvas: token('canvas'), // page background
        surface: token('surface'), // cards
        raised: token('raised'), // inputs, chips, hover fills
        line: token('line'), // borders and dividers
        ink: token('ink'), // primary text
        subtle: token('subtle'), // secondary text
        positive: token('positive'),
        caution: token('caution'),
        negative: token('negative'),
        info: token('info'),
        accent: token('accent'),
        'control-edge': token('control-edge'), // at least 3:1 against the surface
        hero: token('hero'), // the dashboard's opening block
        'on-hero': token('on-hero'),
        'bar-positive': token('bar-positive'),
        'bar-caution': token('bar-caution'),
        'bar-negative': token('bar-negative'),
        brand: {
          50: token('brand-50'),
          100: token('brand-100'),
          300: token('brand-300'),
          400: token('brand-400'),
          500: token('brand-500'),
          600: token('brand-600'),
          700: token('brand-700'),
        },
      },
      borderRadius: {
        card: 'var(--radius-card)',
        control: 'var(--radius-control)',
        chip: 'var(--radius-chip)',
      },
      boxShadow: {
        card: 'var(--shadow-card)',
        pop: '0 12px 32px -12px rgb(27 38 33 / 0.35)',
      },
      fontSize: {
        display: ['2.5rem', { lineHeight: '1.1', letterSpacing: '-0.02em', fontWeight: '600' }],
      },
    },
  },
  plugins: [],
};

export default config;

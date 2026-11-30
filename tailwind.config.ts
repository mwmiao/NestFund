import type { Config } from 'tailwindcss';

// Design tokens live as CSS variables in globals.css (light + dark); Tailwind maps them to names.
const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  darkMode: 'class',
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        serif: ['"Source Serif 4 Variable"', '"Source Serif 4"', 'Georgia', 'Cambria', 'serif'],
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
        brass: token('brass'),
        'bar-positive': token('bar-positive'),
        'bar-caution': token('bar-caution'),
        'bar-negative': token('bar-negative'),
        brand: {
          50: '#eef5f0',
          100: '#d9e9de',
          300: '#94c4a8',
          400: '#6fbf94',
          500: '#3a8a62',
          600: '#2a7050',
          700: '#1d5a40',
        },
      },
      borderRadius: {
        card: '0.75rem',
        control: '0.5rem',
      },
      boxShadow: {
        card: '0 1px 0 rgb(27 38 33 / 0.05), 0 2px 8px -3px rgb(27 38 33 / 0.12)',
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

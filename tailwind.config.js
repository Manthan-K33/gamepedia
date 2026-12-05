/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          950: '#08080b',
          900: '#0b0b0f',
          850: '#0e0e12',
          800: '#121218',
          700: '#17171f',
          600: '#1a1a22',
          500: '#23232e',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        display: ['Archivo', 'Inter', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        'display-xl': ['3.5rem', { lineHeight: '1.02', letterSpacing: '-0.03em' }],
        'display-lg': ['3rem', { lineHeight: '1.05', letterSpacing: '-0.025em' }],
        'display-md': ['2.5rem', { lineHeight: '1.08', letterSpacing: '-0.02em' }],
        'display-sm': ['2rem', { lineHeight: '1.15', letterSpacing: '-0.02em' }],
        section: ['1.75rem', { lineHeight: '1.2', letterSpacing: '-0.015em' }],
      },
      letterSpacing: {
        display: '-0.02em',
      },
    },
  },
  plugins: [],
};

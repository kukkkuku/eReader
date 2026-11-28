/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#1e2b34',
        forest: { DEFAULT: '#2d4a5b', dark: '#213a49', soft: '#dde7ee' },
        paper: '#fffcf4',
        sky: '#e8eef7',
        tab: '#a9bccb',
      },
      fontFamily: {
        sans: ['system-ui', '-apple-system', 'Apple SD Gothic Neo', 'Noto Sans KR', 'sans-serif'],
        serif: ['Georgia', 'Iowan Old Style', 'Times New Roman', 'serif'],
      },
    },
  },
  plugins: [],
}

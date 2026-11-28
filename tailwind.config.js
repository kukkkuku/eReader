/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#1f2a24',
        forest: { DEFAULT: '#2f4a3a', dark: '#243a2d', soft: '#e6eee9' },
        paper: '#f7f7f4',
      },
      fontFamily: {
        sans: ['system-ui', '-apple-system', 'Apple SD Gothic Neo', 'Noto Sans KR', 'sans-serif'],
        serif: ['Georgia', 'Iowan Old Style', 'Times New Roman', 'serif'],
      },
    },
  },
  plugins: [],
}

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // 색은 테마(심플 · 귀여운)에 따라 index.css의 변수 값이 바뀐다. 투명도(bg-forest/20)도 되도록 rgb 3값으로 둔다
      colors: {
        ink: 'rgb(var(--c-ink) / <alpha-value>)',
        forest: { DEFAULT: 'rgb(var(--c-forest) / <alpha-value>)', dark: 'rgb(var(--c-forest-dark) / <alpha-value>)', soft: 'rgb(var(--c-forest-soft) / <alpha-value>)' },
        paper: 'rgb(var(--c-paper) / <alpha-value>)',
        neutral: Object.fromEntries([50, 100, 200, 300, 400, 500, 600, 700, 800, 900].map((n) => [n, `rgb(var(--n-${n}) / <alpha-value>)`])),
      },
      fontFamily: {
        sans: ['system-ui', '-apple-system', 'Apple SD Gothic Neo', 'Noto Sans KR', 'sans-serif'],
        serif: ['Georgia', 'Iowan Old Style', 'Times New Roman', 'serif'],
      },
    },
  },
  plugins: [],
}

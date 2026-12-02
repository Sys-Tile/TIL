/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  // タッチ端末でタップ後に hover 色が残らないようにする
  future: { hoverOnlyWhenSupported: true },
  theme: {
    extend: {
      colors: {
        // Light: Microsoft Learn / Azure Portal 風
        azure: {
          50: '#EFF6FC',
          100: '#DEECF9',
          200: '#C7E0F4',
          300: '#71AFE5',
          400: '#2B88D8',
          500: '#0078D4',
          600: '#106EBE',
          700: '#005A9E',
          800: '#004578',
          900: '#002D4F',
        },
        // Dark: 指定カラー
        night: {
          bg: '#0F172A',
          surface: '#1E293B',
          border: '#334155',
          accent: '#38BDF8',
        },
      },
      fontFamily: {
        sans: [
          '"Segoe UI"',
          '"Hiragino Sans"',
          '"Hiragino Kaku Gothic ProN"',
          '"Noto Sans JP"',
          'Meiryo',
          'system-ui',
          'sans-serif',
        ],
        mono: ['"Cascadia Code"', 'Consolas', '"SFMono-Regular"', 'Menlo', 'monospace'],
      },
      boxShadow: {
        card: '0 1.6px 3.6px 0 rgb(0 0 0 / 0.08), 0 0.3px 0.9px 0 rgb(0 0 0 / 0.06)',
      },
    },
  },
  plugins: [],
};

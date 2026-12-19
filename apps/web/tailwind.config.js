export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: '#176B50', dark: '#11523D', light: '#DCEFE6', subtle: '#F1F8F4' },
        surface: { DEFAULT: '#FFFFFF', secondary: '#FAFAF8' },
        ink: { DEFAULT: '#171717', muted: '#666666' },
        line: '#E5E7EB',
      },
      fontFamily: {
        sans: ['Inter', '"Noto Sans Devanagari"', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

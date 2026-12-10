/** Drapely d visual style idk (SDS 7.4):::warm off-white w, near-black, one orange accent. siuu */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#FAF7F2',
        surface: '#FFFFFF',
        ink: '#17150F',
        muted: '#6B655C',
        line: '#E6DFD4',
        sand: '#F1ECE4',
        accent: { DEFAULT: '#C2410C', soft: '#FCEBDD', dark: '#9A3412' },
        success: { DEFAULT: '#2F6B4F', soft: '#E3F1E9' },
        danger: { DEFAULT: '#B42318', soft: '#FDECEA' },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(23, 21, 15, 0.04), 0 4px 16px rgba(23, 21, 15, 0.05)',
      },
    },
  },
  plugins: [],
};

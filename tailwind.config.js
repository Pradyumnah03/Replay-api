/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx,html}'],
  theme: {
    extend: {
      fontFamily: {
        mono: ['JetBrains Mono', 'Fira Code', 'Consolas', 'monospace'],
      },
      colors: {
        panel: {
          bg:      '#1a1b26',
          surface: '#16161e',
          border:  '#2a2b3d',
          hover:   '#1e1f2e',
        },
      },
    },
  },
  plugins: [],
};

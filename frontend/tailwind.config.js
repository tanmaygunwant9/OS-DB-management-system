/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        sky: {50:'#ebfaf7',100:'#cff5ed',200:'#a2ecdf',300:'#75e1cf',400:'#42d4bd',500:'#149b88',600:'#087969',700:'#076557',800:'#125349',900:'#123f3b',950:'#082f2d'},
        slate: {50:'#f3f6f7',100:'#ebf0f2',200:'#dce5e8',300:'#c7d3da',400:'#9cabb7',500:'#586b79',600:'#465965',700:'#344752',800:'#25353f',900:'#16252e',950:'#0e1921'},
        navy: {
          50: '#eff6ff',
          100: '#dbeafe',
          200: '#bfdbfe',
          600: '#1d4ed8',
          700: '#075e55',
          800: '#087568',
          900: '#122d34',
          950: '#091022'
        }
      }
    }
  },
  plugins: []
};


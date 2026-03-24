/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        primary: "#2F2F2F",    // Dark Grey
        secondary: "#F5F5F0",  // Creamish White
        accent: "#FF6B00",     // Industrial Orange
        status: {
          missing: "#FEF08A",  // Yellow
          drastic: "#FECACA",  // Red
          superior: "#BBF7D0"  // Green
        }
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
      }
    },
  },
  plugins: [],
}
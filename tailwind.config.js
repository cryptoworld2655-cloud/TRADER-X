/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: { extend: { colors: { navy: "#060b1f", panel: "#0a1534", cyan: "#22e3ff", electric: "#2b6bff", up: "#19d36a", down: "#ff3b4e" } } },
  plugins: []
};
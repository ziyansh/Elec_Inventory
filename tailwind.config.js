/** @type {import('tailwindcss').Config} */
module.exports = {
  // 浅色/深色由 data-theme 属性或 class 驱动（Task 5 接入主题切换）
  darkMode: ['class', '[data-theme="dark"]'],
  content: ['./src/renderer/index.html', './src/renderer/src/**/*.{ts,tsx}'],
  theme: {
    extend: {}
  },
  plugins: []
}

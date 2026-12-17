import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          DEFAULT: '#1A7B8B',
          light: '#EAF5F5',
          dark: '#146573',
          darker: '#0F515C',
          accent: '#0A9CAE',
          50: '#F2FAFA',
          100: '#EAF5F5',
          200: '#CFE9EB',
          300: '#9FD6DA',
          400: '#5FB6BE',
          500: '#1A7B8B',
          600: '#166A78',
          700: '#146573',
          800: '#12505C',
          900: '#0F3F49',
        },
        status: {
          hadir: '#16a34a',
          terlambat: '#ca8a04',
          alpha: '#dc2626',
          pulang_awal: '#ea580c',
          absen: '#6b7280',
        },
      },
      boxShadow: {
        card: '0 1px 2px 0 rgb(16 24 40 / 0.04), 0 1px 3px 0 rgb(16 24 40 / 0.06)',
      },
      keyframes: {
        fadeIn: {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        fadeIn: 'fadeIn 0.35s cubic-bezier(0.4, 0, 0.2, 1)',
      },
    },
  },
  plugins: [],
}

export default config

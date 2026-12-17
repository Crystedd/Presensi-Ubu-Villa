import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'drive.google.com' },
      { protocol: 'https', hostname: 'lh3.googleusercontent.com' },
    ],
  },
  // Font watermark harus ikut terbawa ke server, kalau tidak teksnya keluar
  // sebagai kotak-kotak kosong di lingkungan tanpa font sistem.
  outputFileTracingIncludes: {
    '/*': ['./assets/fonts/**/*'],
  },
}

export default nextConfig

// Skrip sekali pakai: terapkan palet brand teal + logo ke halaman staff/auth.
import { readFileSync, writeFileSync } from 'node:fs'

const root = 'd:/UBU VILLA/presensi-sheets/src'

const edits = [
  {
    file: `${root}/app/(app)/riwayat/page.tsx`,
    subs: [
      [
        'border-2 border-green-500 border-t-transparent',
        'border-2 border-brand border-t-transparent',
      ],
      [
        `import Link from 'next/link'`,
        `import Link from 'next/link'\nimport Image from 'next/image'`,
      ],
      [
        `<div className="max-w-lg mx-auto flex items-center gap-3">
          <Link href="/dashboard" className="p-2 hover:bg-gray-100 rounded-xl transition">`,
        `<div className="max-w-lg mx-auto flex items-center gap-3">
          <Link href="/dashboard" className="p-2 hover:bg-gray-100 rounded-xl transition">
            <Image src="/logo.png" alt="Logo Ubu Villa" width={32} height={32} className="w-8 h-8 object-contain" />
          </Link>
          <span className="text-brand font-semibold">`,
      ],
      [
        `<span className="text-brand font-semibold">
            <svg className="w-5 h-5 text-gray-600"`,
        `<span className="text-brand font-semibold">
            <svg className="w-5 h-5 text-gray-600"`,
      ],
    ],
  },
  {
    file: `${root}/app/(app)/presensi/masuk/page.tsx`,
    subs: [
      [
        `import Link from 'next/link'`,
        `import Link from 'next/link'\nimport Image from 'next/image'`,
      ],
      [
        `<div className="max-w-lg mx-auto flex items-center gap-3">
          <Link href="/dashboard" className="p-2 hover:bg-gray-100 rounded-xl transition">`,
        `<div className="max-w-lg mx-auto flex items-center gap-3">
          <Link href="/dashboard" className="p-2 hover:bg-gray-100 rounded-xl transition">
            <Image src="/logo.png" alt="Logo Ubu Villa" width={32} height={32} className="w-8 h-8 object-contain" />
          </Link>
          <span className="text-brand font-semibold">`,
      ],
      [
        `className="inline-block py-3 px-8 bg-green-600 text-white font-semibold rounded-2xl"`,
        `className="inline-block py-3 px-8 bg-brand hover:bg-brand-dark text-white font-semibold rounded-2xl shadow-lg shadow-brand/20"`,
      ],
      [
        `className="py-3 px-6 bg-green-600 text-white font-semibold rounded-2xl"`,
        `className="py-3 px-6 bg-brand hover:bg-brand-dark text-white font-semibold rounded-2xl"`,
      ],
      [
        `className="inline-flex items-center justify-center w-20 h-20 bg-green-100 rounded-full"`,
        `className="inline-flex items-center justify-center w-20 h-20 bg-brand-light rounded-full"`,
      ],
      [
        `className="w-10 h-10 text-green-600"`,
        `className="w-10 h-10 text-brand"`,
      ],
    ],
  },
  {
    file: `${root}/app/(app)/presensi/pulang/page.tsx`,
    subs: [
      [
        `import Link from 'next/link'`,
        `import Link from 'next/link'\nimport Image from 'next/image'`,
      ],
      [
        `<div className="max-w-lg mx-auto flex items-center gap-3">
          <Link href="/dashboard" className="p-2 hover:bg-gray-100 rounded-xl transition">`,
        `<div className="max-w-lg mx-auto flex items-center gap-3">
          <Link href="/dashboard" className="p-2 hover:bg-gray-100 rounded-xl transition">
            <Image src="/logo.png" alt="Logo Ubu Villa" width={32} height={32} className="w-8 h-8 object-contain" />
          </Link>
          <span className="text-brand font-semibold">`,
      ],
      [
        `className="inline-block py-3 px-8 bg-green-600 text-white font-semibold rounded-2xl"`,
        `className="inline-block py-3 px-8 bg-brand hover:bg-brand-dark text-white font-semibold rounded-2xl shadow-lg shadow-brand/20"`,
      ],
      [
        `className="py-3 px-6 bg-green-600 text-white font-semibold rounded-2xl"`,
        `className="py-3 px-6 bg-brand hover:bg-brand-dark text-white font-semibold rounded-2xl"`,
      ],
      [
        `className="inline-flex items-center justify-center w-20 h-20 bg-green-100 rounded-full"`,
        `className="inline-flex items-center justify-center w-20 h-20 bg-brand-light rounded-full"`,
      ],
      [
        `className="w-10 h-10 text-green-600"`,
        `className="w-10 h-10 text-brand"`,
      ],
    ],
  },
  {
    file: `${root}/app/(admin)/admin/staff/page.tsx`,
    subs: [
      [
        `import Link from 'next/link'`,
        `import Link from 'next/link'\nimport Image from 'next/image'`,
      ],
      [
        `<div className="max-w-2xl mx-auto flex items-center gap-3">
          <Link href="/admin" className="p-2 hover:bg-gray-100 rounded-xl transition">`,
        `<div className="max-w-2xl mx-auto flex items-center gap-3">
          <Link href="/admin" className="p-2 hover:bg-gray-100 rounded-xl transition">
            <Image src="/logo.png" alt="Logo Ubu Villa" width={32} height={32} className="w-8 h-8 object-contain" />
          </Link>
          <span className="text-brand font-semibold">`,
      ],
      [
        `className="w-full py-3 bg-green-600 hover:bg-green-700 text-white font-semibold rounded-2xl transition"`,
        `className="w-full py-3 bg-brand hover:bg-brand-dark text-white font-semibold rounded-2xl shadow-sm transition"`,
      ],
      [
        `className="w-full px-3 py-2.5 rounded-xl border border-gray-200 focus:border-green-500 outline-none text-sm"`,
        `className="w-full px-3 py-2.5 rounded-xl border border-gray-200 focus:border-brand focus:ring-2 focus:ring-brand/20 outline-none text-sm"`,
      ],
      [
        `className="w-full px-3 py-2.5 rounded-xl border border-gray-200 focus:border-green-500 outline-none text-sm bg-white"`,
        `className="w-full px-3 py-2.5 rounded-xl border border-gray-200 focus:border-brand focus:ring-2 focus:ring-brand/20 outline-none text-sm bg-white"`,
      ],
      [
        `className="flex-1 py-2.5 bg-green-600 hover:bg-green-700 disabled:bg-gray-300 text-white rounded-xl text-sm font-semibold"`,
        `className="flex-1 py-2.5 bg-brand hover:bg-brand-dark disabled:bg-gray-300 text-white rounded-xl text-sm font-semibold"`,
      ],
    ],
  },
  {
    file: `${root}/components/LogoutButton.tsx`,
    subs: [
      [
        `className="text-xs text-gray-400 hover:text-red-500 transition px-2 py-1"`,
        `className="text-xs font-medium text-gray-500 hover:text-brand border border-gray-200 hover:border-brand/40 transition-colors px-3 py-1.5 rounded-xl"`,
      ],
    ],
  },
]

let gagal = 0
for (const { file, subs } of edits) {
  let src = readFileSync(file, 'utf8')
  for (const [dari, ke] of subs) {
    if (!src.includes(dari)) {
      console.log('LEWAT (tidak cocok):', file.split('/').pop(), '->', dari.slice(0, 60))
      gagal++
      continue
    }
    src = src.split(dari).join(ke)
  }
  writeFileSync(file, src, 'utf8')
  console.log('OK:', file.split('/').slice(-2).join('/'))
}
console.log(gagal === 0 ? 'Semua substitusi diterapkan.' : `${gagal} substitusi tidak cocok.`)
